"""Read-only comparison of exported DCS artifact hashes and parse receipts."""

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

STATUSES = (
    "pdf_and_parse_reusable",
    "pdf_reusable_parse_unverified",
    "parse_stale",
    "conflict",
    "not_verified",
)
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._+:/#()%;&@=-]{0,299}")
SLASH_ID_PREFIX = re.compile(r"(?:doi:10\.[0-9]{4,9}|(?:hdl|utmb):[A-Za-z0-9.]+)/")
TOKEN = re.compile(r"[A-Za-z0-9][A-Za-z0-9._+@/-]{0,119}")
SHA256 = re.compile(r"[A-Fa-f0-9]{64}")


class InputError(ValueError):
    """Public-safe validation failure; never echo caller-supplied values."""


def _object(value, label):
    if not isinstance(value, dict):
        raise InputError(f"{label}: expected an object")
    return value


def _list(value, label):
    if not isinstance(value, list):
        raise InputError(f"{label}: expected a list")
    return value


def _public_id(report):
    """Do not emit opaque record IDs containing raw URLs or source paths."""
    if report is None:
        return None
    if (
        ID.fullmatch(report)
        and not report.startswith("record:")
        and not any(token in report for token in (":/", "#"))
        and ("/" not in report or SLASH_ID_PREFIX.match(report))
    ):
        return report
    return "redacted:" + hashlib.sha256(report.encode("utf-8")).hexdigest()


def _digest(value, label):
    if value in (None, ""):
        return None
    if not isinstance(value, str) or not SHA256.fullmatch(value):
        raise InputError(f"{label}: invalid SHA-256")
    return value.lower()


def _parser(value, label, *, required=False):
    value = _object(value, label)
    f = []
    for key in ("name", "version"):
        v = value.get(key)
        if v not in (None, "") and (not isinstance(v, str) or not TOKEN.fullmatch(v)):
            raise InputError(f"{label}: invalid parser token")
        f.append(v or None)
    f.append(_digest(value.get("config_sha256"), label))
    if required and not all(f):
        raise InputError(f"{label}: parser name, version, and config SHA-256 required")
    return tuple(f)


def _curation_index(raw):
    raw = _object(raw, "curation")
    known = set()
    aliases = {}

    def add(value):
        known.add(_reference(value, "curation report"))

    for report in _object(raw.get("report_titles", {}), "curation report titles"):
        add(report)
    for item in _list(raw.get("study_reports", []), "curation study reports"):
        add(_object(item, "curation study report").get("report_id"))
    for item in _list(raw.get("relations", []), "curation relations"):
        item = _object(item, "curation relation")
        add(item.get("left_report"))
        add(item.get("right_report"))
    for item in _list(raw.get("aliases", []), "curation aliases"):
        item = _object(item, "curation alias")
        alias = item.get("record_key")
        # Canonical curation can contain Unicode, spaces, and provider URLs in
        # historical keys. Keys are exact-match inputs and never returned.
        if not isinstance(alias, str) or not alias.strip():
            raise InputError("curation alias: invalid record key")
        report = item.get("report_id")
        add(report)
        if alias in aliases and aliases[alias] != report:
            raise InputError("conflicting curated alias")
        aliases[alias] = report

    for report in known:
        if aliases.get(report, report) != report:
            raise InputError("curated alias shadows a canonical report ID")
        aliases[report] = report
    return aliases


def _reference(value, label):
    if not isinstance(value, str) or not value.strip():
        raise InputError(f"{label}: invalid report reference")
    return value


def _inventory(raw, source, index):
    if raw is None:
        return "not_supplied", []
    raw = _object(raw, source)
    access = raw.get("access")
    if access not in ("available", "restricted", "unavailable"):
        raise InputError(f"{source}: invalid inventory access")
    rows = _list(raw.get("artifacts", []), source)
    if access != "available" and rows:
        raise InputError(f"{source}: unavailable inventory must not include artifacts")
    result = []
    for i, row in enumerate(rows, start=1):
        label = f"{source} row {i}"
        row = _object(row, label)
        ref = _reference(row.get("report_ref"), label)
        kind = row.get("kind")
        if kind not in ("pdf", "parse"):
            raise InputError(f"{label}: invalid artifact kind")
        sha = _digest(row.get("sha256"), label)
        parser = source_pdf = receipt_output = None
        if kind == "parse":
            parser = _parser(row.get("parser", {}), label)
            source_pdf = _digest(row.get("source_pdf_sha256"), label)
            receipt_output = _digest(row.get("receipt_output_sha256"), label)
        result.append((index.get(ref), kind, sha, source_pdf, parser, receipt_output))
    return access, result


def _status(report, expected, parser, drive_pdfs, owners, parses):
    if report is None or expected is None:
        return "not_verified", "unmapped_report_or_unknown_expected_pdf"
    if owners[expected] - {report}:
        return "conflict", "expected_pdf_claimed_by_another_curated_report"
    if expected not in drive_pdfs[report]:
        if report in owners[expected]:
            return "not_verified", "expected_pdf_observed_only_in_zotero"
        if drive_pdfs[report]:
            return "not_verified", "only_different_pdf_renditions_observed"
        return "not_verified", "no_matching_verified_pdf_in_supplied_inventory"

    stale = False
    incomplete_candidate = False
    matching = set()
    for observed, source_pdf, parse_parser, receipt_output in parses[report]:
        compatible = (source_pdf is None or source_pdf == expected) and all(
            have is None or have == want for have, want in zip(parse_parser, parser)
        )
        if not all((observed, source_pdf, receipt_output, *parse_parser)):
            incomplete_candidate |= compatible
            continue
        if not compatible:
            stale = True
        elif observed != receipt_output:
            return "conflict", "parse_output_receipt_checksum_mismatch"
        else:
            matching.add(observed)
    if len(matching) > 1:
        return "conflict", "multiple_current_parse_output_checksums"
    if matching:
        return "pdf_and_parse_reusable", "matching_pdf_source_parser_and_output"
    if stale and not incomplete_candidate:
        return "parse_stale", "parse_source_or_parser_differs"
    return "pdf_reusable_parse_unverified", "no_verifiable_parse_receipt"


def audit(curation, targets, parser, drive=None, zotero=None):
    """Return a deterministic fixity report; do not access any artifact bytes."""
    index = _curation_index(curation)
    parser = _parser(parser, "target parser", required=True)
    sources = {}
    drive_pdfs, owners, parses = defaultdict(set), defaultdict(set), defaultdict(list)
    for source, raw in (("drive", drive), ("zotero", zotero)):
        access, items = _inventory(raw, source, index)
        sources[source] = access
        for report, kind, sha, source_pdf, observed_parser, receipt_output in items:
            if report is None:
                continue
            if kind == "pdf" and sha is not None:
                if source == "drive":
                    drive_pdfs[report].add(sha)
                owners[sha].add(report)
            elif kind == "parse":
                parses[report].append((sha, source_pdf, observed_parser, receipt_output))

    rows = []
    for n, row in enumerate(_list(targets, "targets"), start=1):
        label = f"target row {n}"
        row = _object(row, label)
        ref = _reference(row.get("report_ref"), label)
        report = index.get(ref)
        expected = _digest(row.get("pdf_sha256"), label)
        status, reason = _status(report, expected, parser, drive_pdfs, owners, parses)
        rows.append(
            {"target_row": n, "report_id": _public_id(report), "status": status, "reason": reason}
        )
    rows.sort(
        key=lambda item: (item["report_id"] is None, item["report_id"] or "", item["target_row"])
    )
    counts = Counter(row["status"] for row in rows)
    return {
        "schema_version": 1,
        "inventory_access": sources,
        "total": len(rows),
        "counts": {status: counts[status] for status in STATUSES},
        "rows": rows,
    }


def _unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise InputError("duplicate JSON property")
        result[key] = value
    return result


def _load(path, label):
    if path is None:
        return None
    try:
        value = json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=_unique_keys)
    except (OSError, UnicodeError, ValueError, RecursionError):
        raise InputError(f"cannot read {label} as unambiguous UTF-8 JSON") from None
    return _object(value, label)


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--curation", required=True, help="Repository curation.json")
    cli.add_argument("--targets", required=True, help="Local JSON with parser spec and target rows")
    cli.add_argument("--drive", help="Exported Drive inventory JSON")
    cli.add_argument("--zotero", help="Exported Zotero inventory JSON")
    cli.add_argument("--format", choices=("json", "csv"), default="json")
    args = cli.parse_args(argv)
    try:
        targets = _load(args.targets, "targets")
        result = audit(
            _load(args.curation, "curation"),
            targets.get("targets"),
            targets.get("parser"),
            _load(args.drive, "Drive inventory"),
            _load(args.zotero, "Zotero inventory"),
        )
    except InputError as error:
        cli.exit(2, f"artifact preflight: {error}\n")
    if args.format == "json":
        print(json.dumps(result, ensure_ascii=True, indent=2))
    else:
        writer = csv.DictWriter(
            sys.stdout,
            fieldnames=("target_row", "report_id", "status", "reason"),
            lineterminator="\n",
        )
        writer.writeheader()
        writer.writerows(result["rows"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
