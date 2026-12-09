"""Build an offline, read-only report acquisition queue from the DCS register."""

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote

DEFAULT = Path("data/chamber/publication-review")
INDEXED = {
    "indexed_pdf_text_live_verification_pending",
    "indexed_pdf_text_recovered_live_render_pending",
    "indexed_pdf_text_recovered_pdf_verification_pending",
    "verified_publisher_article_pages",
    "publisher_html_verified_pdf_unverified",
}
VERIFIED = {
    "verified_publisher_pdf",
    "verified_publisher_pdf_and_supplement",
    "metadata_and_pdf_identity_verified_rights_hold",
}
LOCAL = {
    "verified_original_local_reuse_unverified",
    "verified_original_local_publisher_copyright",
    "verified_original_local_third_party_volume",
}
ACTIONS = (
    "locate_original",
    "verify_original_or_local_custody",
    "recheck_local_custody_before_fetch",
    "check_redistribution_separately",
    "reuse_verified_original",
)
LEVELS = (
    "lead", "indexed_or_publisher_text", "historical_custody", "verified_original",
    "local_hash_match",
)
STATUSES = ("access_status", "retrieval_status", "pdf_archive_status", "pdf_status", "access")


def identity(value):
    """Only normalize explicit, globally recognizable report identifiers."""
    item = unquote(str(value or "").strip()).casefold()
    doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", item)
    if re.fullmatch(r"10\.\d{4,9}/\S+", doi):
        return "doi:" + doi
    if re.fullmatch(r"(?:ntrs:\s*)?\d{11}", item):
        return "ntrs:" + item.split(":")[-1].strip()
    if re.fullmatch(r"(?:dtic:\s*|dtic_)?ad[aprl]?[- ]?\d{6}", item):
        return "dtic:" + re.sub(r"[- ]", "", re.split(r"[:_]", item)[-1].strip())
    if re.fullmatch(r"(?:faa-am-\d{2}-\d+|dot/faa/am-\d{2}/\d+|nasa/(?:tm|tp)-[\w-]+)", item):
        return "report:" + item
    return None


def collect(directory):
    """Return report occurrences; search hit totals never become report counts."""
    occurrences = {}
    for path in sorted(directory.glob("retrievals-*.json")):
        for run in json.loads(path.read_bytes()):
            for raw in run["records"]:
                key = f'{run["id"]}#{raw["id"]}'
                tokens = sorted({
                    k for field in ("doi", "accession", "dtic_id", "ntrs_id", "ntrs_catalog_accession")
                    if (k := identity(raw.get(field)))
                })
                statuses = {f: raw[f] for f in STATUSES if isinstance(raw.get(f), str)}
                access = statuses.get("access_status")
                archive = statuses.get("pdf_archive_status")
                has_hash = any(
                    re.fullmatch(r"[0-9a-f]{64}", str(raw.get(f, "")), flags=re.IGNORECASE)
                    for f in ("pdf_sha256", "source_sha256")
                )
                level = 0
                if access in INDEXED:
                    level = 1
                if archive in LOCAL or access == "verified_existing_pdf":
                    level = 2 if has_hash else level
                if access in VERIFIED:
                    level = 3
                rights = "unverified"
                if access == "metadata_and_pdf_identity_verified_rights_hold" or archive in LOCAL:
                    rights = "hold"
                occurrence = {
                    "tokens": tokens,
                    "title": raw["title"],
                    "run_id": run["id"],
                    "date": run["date"],
                    "provider": run["provider"],
                    "run_status": run["status"],
                    "report_statuses": statuses,
                    "formally_identified": run.get("params", {}).get(
                        "counts_toward_formal_identification"
                    ) is True,
                    "evidence": LEVELS[level],
                    "redistribution": rights,
                }
                if key in occurrences and occurrences[key] != occurrence:
                    raise ValueError(f"Conflicting repeated occurrence: {key}")
                occurrences[key] = occurrence
    return occurrences


def index_entry(row, directory):
    """A matching local PDF digest establishes custody, not PDF content validity."""
    base = (directory / "full-text").resolve()
    path = (base / row["path"]).resolve()
    if path == base or not path.is_relative_to(base) or path.suffix.casefold() != ".pdf":
        raise ValueError("Invalid full-text index path")
    digest = row["sha256"].lower()
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("Invalid full-text index digest")
    try:
        actual = hashlib.sha256()
        with path.open("rb") as stream:
            prefix = stream.read(5)
            actual.update(prefix)
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                actual.update(block)
        matches = prefix == b"%PDF-" and actual.hexdigest() == digest
        custody = "hash_match" if matches else "mismatch"
    except OSError:
        custody = "unavailable"
    return {
        "identifier": row["identifier"],
        "path": row["path"],
        "sha256": digest,
        "custody": custody,
        "redistribution_basis": row["redistribution_basis"],
        "rights_locator": row["rights_locator"],
    }


def audit(directory):
    occurrences = collect(directory)
    curated = json.loads((directory / "curation.json").read_bytes())
    aliases = {}
    for item in curated["aliases"]:
        key, report_id = item["record_key"], item["report_id"]
        if key in aliases and aliases[key] != report_id:
            raise ValueError(f"Conflicting curated aliases: {key}")
        aliases[key] = report_id

    # Build lookup from verified aliases and strict DOI. An accession pointing
    # to several DOIs/curated IDs cannot act as a join or inherit custody.
    targets = defaultdict(set)
    for key, row in occurrences.items():
        preferred = aliases.get(key) or next(
            (x for x in row["tokens"] if x.startswith("doi:")), None
        )
        if preferred:
            for token in row["tokens"]:
                targets[token].add(preferred)
    # Prefer explicit curated identity over an uncurated DOI spelling.
    doi_aliases = defaultdict(set)
    for key, row in occurrences.items():
        if key in aliases:
            for token in row["tokens"]:
                if token.startswith("doi:"):
                    doi_aliases[token].add(aliases[key])
    for token, values in targets.items():
        targets[token] = {replacement for value in values for replacement in (
            doi_aliases.get(value) or {value}
        )}

    grouped = defaultdict(dict)
    for key, row in occurrences.items():
        candidates = {candidate for token in row["tokens"] for candidate in targets[token]}
        doi = next((x for x in row["tokens"] if x.startswith("doi:")), None)
        if key in aliases:
            report = aliases[key]
        elif doi and len(targets[doi]) == 1:
            report = next(iter(targets[doi]))
        elif len(candidates) == 1:
            report = next(iter(candidates))
        elif not candidates and len(row["tokens"]) == 1:
            report = row["tokens"][0]
        else:
            report = "occurrence:" + key
        grouped[report][key] = row

    originals = defaultdict(list)
    with (directory / "full-text" / "index.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            token = identity(row["identifier"])
            candidates = targets.get(token, set())
            entry = index_entry(row, directory)
            if len(candidates) == 1:
                report = next(iter(candidates))
            elif token and not candidates:
                report = token
            else:
                report = "index:" + entry["path"]
            originals[report].append((row["citation"], entry))

    reports = []
    for report in sorted(grouped.keys() | originals.keys()):
        history = [{"occurrence_id": key, **value} for key, value in grouped[report].items()]
        history.sort(key=lambda x: (x["date"], x["occurrence_id"]))
        files = sorted(originals[report], key=lambda x: x[1]["path"])
        matching = [entry for _, entry in files if entry["custody"] == "hash_match"]
        level = max((LEVELS.index(attempt["evidence"]) for attempt in history), default=0)
        if files:
            level = max(level, 4 if matching else 2)
        rights = "indexed_basis" if any(
            e["redistribution_basis"].strip() and e["rights_locator"].strip() for e in matching
        ) else "hold" if any(a["redistribution"] == "hold" for a in history) else "unverified"
        action = ACTIONS[level]
        if level == 4 and rights != "indexed_basis":
            action = "check_redistribution_separately"
        reports.append({
            "report_id": report,
            "title": history[-1]["title"] if history else files[0][0],
            "best_evidence": LEVELS[level],
            "redistribution": rights,
            "next_action": action,
            "latest_attempt": (
                {
                    k: history[-1][k]
                    for k in ("date", "occurrence_id", "run_status", "report_statuses")
                }
                if history else None
            ),
            "observed_in_formal_search": any(a["formally_identified"] for a in history),
            "attempts": history,
            "indexed_originals": [entry for _, entry in files],
        })
    flow = json.loads((directory / "prisma-flow.json").read_bytes())
    return {
        "schema_version": 1,
        "scope": "acquisition queue only; access does not establish eligibility or clinical counts",
        "formal_flow_as_recorded": flow,
        "summary": {
            "resolved_identifiers_or_curated_reports": sum(
                not r["report_id"].startswith(("occurrence:", "index:")) for r in reports
            ),
            "unresolved_occurrences_or_index_entries": sum(
                r["report_id"].startswith(("occurrence:", "index:")) for r in reports
            ),
            "reports_or_unresolved_occurrences": len(reports),
            "by_best_evidence": dict(sorted(Counter(r["best_evidence"] for r in reports).items())),
        },
        "reports": reports,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=DEFAULT)
    parser.add_argument("--format", choices=("json", "csv"), default="json")
    args = parser.parse_args(argv)
    result = audit(args.directory)
    if args.format == "json":
        json.dump(result, sys.stdout, ensure_ascii=False, indent=2)
        print()
    else:
        fields = ("report_id", "title", "best_evidence", "redistribution", "next_action",
                  "observed_in_formal_search", "latest_attempt", "attempt_count")
        writer = csv.DictWriter(sys.stdout, fields, lineterminator="\n")
        writer.writeheader()
        for report in result["reports"]:
            row = {k: report[k] for k in fields if k in report}
            row["latest_attempt"] = json.dumps(row["latest_attempt"], ensure_ascii=False)
            row["attempt_count"] = len(report["attempts"])
            if row["title"].lstrip().startswith(("=", "+", "-", "@")) or row["title"].startswith(
                ("\t", "\r", "\n")
            ):
                row["title"] = "'" + row["title"]
            writer.writerow(row)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
