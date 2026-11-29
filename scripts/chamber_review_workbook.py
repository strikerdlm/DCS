"""Exchange independent human votes on the chamber title/abstract inventory."""

import argparse
import hashlib
import json
import math
import os
import re
import sqlite3
import unicodedata
from contextlib import closing, contextmanager
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill, Protection
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from scripts.chamber_human_screening import SCHEMA, SOURCE_FIELDS
from scripts.chamber_model_comparison import GUIDE_LABEL, GUIDE_TEXT, SHEET, add_model_sheet

HEADERS = (
    "Decision (1/0)", "Report title", "Year", "Abstract or indexed text", "Read source",
    "Source locator", "Search inventory", "PMID", "DOI", "Report ID", "Occurrence key",
    "Abstract attribution", "Abstract license",
)


def inventory(database):
    with closing(sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        release = db.execute("SELECT release_id FROM dataset_release WHERE kind='review'").fetchone()
        if not release:
            raise ValueError("Use the systematic review database from a linked release.")
        rows = db.execute("""
            SELECT a.record_key, a.inventory, a.source_url, a.source_locator,
                   a.evidence_basis, a.text_sha256, r.year, r.pmid, r.doi,
                   a.report_id_at_review AS report_id, p.display_title,
                   o.abstract_text, o.article_url, o.license_url, o.attribution
            FROM review_abstract_triage a JOIN review_record r USING (record_key)
            JOIN review_report p ON p.report_id=r.report_id
            LEFT JOIN review_open_abstract o USING (record_key)
            WHERE a.assessed_on=? AND a.assessor=?
            ORDER BY p.display_title COLLATE NOCASE, a.record_key
        """, ("2026-11-29", "Codex (automated triage)")).fetchall()
    if not rows:
        raise ValueError("This release has no records for the November 2026 screening round.")
    return release[0], rows


def inventory_hash(records):
    fields = ("record_key", "report_id", "display_title", "inventory", "source_url",
              "source_locator", "pmid", "doi", "text_sha256")
    snapshot = [[row[k] for k in fields] for row in records]
    return hashlib.sha256(json.dumps(snapshot, ensure_ascii=False).encode()).hexdigest()


@contextmanager
def new_file(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as temp:
        finished = Path(temp) / path.name
        yield finished
        if os.name == "nt":
            # Same-volume Windows rename publishes atomically and refuses an existing destination.
            finished.rename(path)
        else:
            os.link(finished, path)


def current_evidence(record, entry):
    """Bind a fresh indexed copy to both its source and the report title."""
    urls = {record["source_url"]}
    if record["pmid"]:
        urls.add(f"https://pubmed.ncbi.nlm.nih.gov/{record['pmid']}/")
    if record["doi"]:
        urls.add(f"https://doi.org/{record['doi'].lower()}")

    def words(value):
        return " ".join(re.findall(r"\w+", unicodedata.normalize("NFKC", value).casefold()))

    if (not isinstance(entry, dict) or entry.get("url") not in urls
            or not isinstance(entry.get("title"), str) or not isinstance(entry.get("text"), str)):
        raise ValueError("Fresh indexed evidence needs a matching source URL, title and text.")
    title = words(entry["title"])
    if not title or SequenceMatcher(None, title, words(record["display_title"]), autojunk=False).ratio() < 0.94:
        raise ValueError("Fresh indexed evidence does not match the report title.")
    text = entry["text"]
    if not text.strip() or len(text) > 32767:
        raise ValueError("Indexed text must fit in a single nonempty Excel cell.")
    return text


def export(database, output, local_text=None, *, current_text=None, model_comparison=False):
    release, records = inventory(database)
    keys = {record["record_key"] for record in records}
    if (set(current_text or {}) | set(local_text or {})) - keys:
        raise ValueError("Indexed text contains an occurrence outside the inventory.")
    if set(current_text or {}) & set(local_text or {}):
        raise ValueError("An occurrence has two private evidence entries.")
    wb = Workbook()
    guide = wb.active
    guide.title = "Instructions"
    for label, value in (
        ("Chamber evidence", "Independent title and abstract review"),
        ("How to vote", "Enter 1 to advance a report to full text. Enter 0 to recommend exclusion. Leave pending reports blank."),
        ("Eligibility", "Look for symptomatic DCS in people attending or staffing operational hypobaric chamber training, including follow-up after the exposure."),
        ("What to retain", "Consider incidence, comparisons within a program and risk factors. Retrieve plausible reports when an abstract omits the denominator, staff comparison, diagnostic detail or setting."),
        ("Where to read", "Open the source link to read the indexed abstract or cited material. Some records have only a citation. Available text appears in the abstract column."),
        ("Independent copies", "Each of the two reviewers saves a separate private copy. The coordinator records reviewer identity and completion date for each packet."),
        ("Example", "For a chamber surveillance paper that merits full-text review, enter 1 in its yellow decision cell."),
        ("Evidence release", release),
        ("Screening inventory SHA-256", inventory_hash(records)),
        ("Inventory", "Formal search results and selected supplementary reports are labeled on each row. Repeated search hits share a provisional report identity. Check overlapping reports at full text."),
    ):
        guide.append([label, value])
    if model_comparison:
        guide.append((GUIDE_LABEL, GUIDE_TEXT))
        guide.append(("Reading the abstract", "Column D contains the available source text. "
                      "Expand the Excel formula bar to read long cells. For a blank cell, follow Read source."))
    guide.column_dimensions["A"].width = 24
    guide.column_dimensions["B"].width = 93
    for n, row in enumerate(guide, 1):
        guide.row_dimensions[n].height = 42
        for cell in row:
            cell.font = Font(name="Arial", size=12, bold=(cell.column == 1 or n == 1),
                             color="FFFFFF" if n == 1 else "193844")
            cell.fill = PatternFill("solid", fgColor="194757" if n == 1 else "F2F7F8")
            cell.alignment = Alignment(vertical="center", wrap_text=True)
    guide.sheet_view.showGridLines = False
    ws = wb.create_sheet("Review")
    ws.append(HEADERS)
    ws.freeze_panes = "B2"
    ws.sheet_view.showGridLines = False
    for cell in ws[1]:
        cell.font = Font(name="Arial", bold=True, color="FFFFFF", size=11)
        cell.fill = PatternFill("solid", fgColor="194757")
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    ws.row_dimensions[1].height = 32
    for i, width in enumerate((15, 66, 8, 96, 17, 40, 17, 14, 30, 35, 64, 60, 48), 1):
        ws.column_dimensions[get_column_letter(i)].width = width
    for n, r in enumerate(records, 2):
        private = (local_text or {}).get(r["record_key"])
        if private and hashlib.sha256(private.encode()).hexdigest() != r["text_sha256"]:
            raise ValueError(f"Indexed text has changed for {r['record_key']}.")
        fresh = (current_text or {}).get(r["record_key"])
        abstract = current_evidence(r, fresh) if fresh else (private or r["abstract_text"])
        label = "Open source" if r["evidence_basis"] in ("Title only", "Existing source locator") else "Open abstract"
        ws.append((None, r["display_title"], r["year"], abstract, label, r["source_locator"],
                   r["inventory"], r["pmid"], r["doi"], r["report_id"], r["record_key"],
                   "Current indexed text" if fresh else (None if private else r["attribution"]),
                   None if private or fresh else r["license_url"]))
        ws.cell(n, 5).hyperlink = fresh["url"] if fresh else (
            r["source_url"] if private else (r["article_url"] or r["source_url"]))
        if not private and not fresh and r["license_url"]:
            ws.cell(n, 13).hyperlink = r["license_url"]
        for cell in next(ws.iter_rows(min_row=n, max_row=n, max_col=len(HEADERS))):
            if isinstance(cell.value, str):
                cell.data_type = "s"
            cell.font = Font(name="Arial", size=10, color="166382" if cell.hyperlink else "182E36",
                             underline="single" if cell.hyperlink else None)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
        ws.cell(n, 1).fill = PatternFill("solid", fgColor="FFF0B9")
        ws.cell(n, 1).protection = Protection(locked=False)
        lines = sum(max(1, math.ceil(len(line) / 88)) for line in (abstract or "").splitlines())
        ws.row_dimensions[n].height = min(405, max(46, (lines + 2) * 14))
    ws.auto_filter.ref = ws.dimensions
    dv = DataValidation(type="whole", operator="between", formula1="0", formula2="1",
                        allow_blank=True, showErrorMessage=True, errorStyle="stop")
    dv.errorTitle = "Use a binary decision"
    dv.error = "Enter 1 or 0, or leave the cell blank."
    ws.add_data_validation(dv)
    dv.add(f"A2:A{ws.max_row}")
    ws.protection.sheet = True
    ws.protection.autoFilter = False
    if model_comparison:
        add_model_sheet(wb, records)
        wb.active = ws
    with new_file(output) as path:
        wb.save(path)


class ReviewWorkbookError(ValueError):
    """A privacy-safe validation error for the coordinator."""


def evidence_cell(cell):
    """Represent workbook content, not formatting or ZIP serialization."""
    link = cell.hyperlink
    return (
        cell.value,
        cell.data_type if cell.value is not None else None,
        (link.target, link.location, link.display, link.tooltip) if link else None,
    )


def read_review_copy(path, digest, *, baseline):
    role = "Issued workbook" if baseline else "Returned workbook"
    # The streaming reader does not expose resolved hyperlink targets.
    try:
        workbook = load_workbook(path, data_only=False, keep_links=False)
    except Exception:  # noqa: BLE001 - untrusted parser errors must not disclose cell content
        # Parser exceptions can expose original cell contents or link destinations.
        raise ReviewWorkbookError(f"{role} could not be read as an XLSX file.") from None
    with closing(workbook) as wb:
        expected_sheets = ["Instructions", "Review"]
        if "Instructions" in wb and wb["Instructions"]["A11"].value == GUIDE_LABEL:
            expected_sheets.append(SHEET)
        if wb.sheetnames != expected_sheets:
            raise ReviewWorkbookError(f"{role} must contain the original Instructions and Review sheets.")
        if baseline and SHEET in wb and any(
            cell.value is not None
            for cells in wb[SHEET].iter_rows(min_row=4, min_col=2, max_col=4) for cell in cells
        ):
            raise ReviewWorkbookError("Issue the blank model inputs for independent human screening.")
        guide = wb["Instructions"]
        if guide["B9"].value != digest:
            raise ReviewWorkbookError(f"{role} and database screening inventories differ.")
        instructions = {cell.coordinate: evidence_cell(cell) for row in guide.iter_rows()
                        for cell in row if cell.value is not None or cell.hyperlink}
        rows = wb["Review"].iter_rows(min_col=1, max_col=max(len(HEADERS), wb["Review"].max_column))
        header = next(rows)
        if (tuple(cell.value for cell in header[:len(HEADERS)]) != HEADERS
                or any(cell.value is not None or cell.hyperlink for cell in header[len(HEADERS):])):
            raise ReviewWorkbookError(f"{role} review column headers have changed.")
        headers = tuple(evidence_cell(cell) for cell in header[:len(HEADERS)])
        evidence, votes = {}, {}
        for row in rows:
            vote, key = row[0], row[10].value
            if any(cell.value is not None or cell.hyperlink for cell in row[len(HEADERS):]):
                raise ReviewWorkbookError(f"{role} contains evidence outside the review columns.")
            if not any(cell.value is not None or cell.hyperlink for cell in row):
                continue
            if not isinstance(key, str) or not key or key in votes:
                raise ReviewWorkbookError(f"Duplicate or missing occurrence key in {role.lower()}.")
            if baseline and (vote.value is not None or vote.hyperlink):
                raise ReviewWorkbookError("Issued workbook must be a blank reviewer template.")
            if vote.hyperlink or (vote.value is not None
                                  and (type(vote.value) not in (int, float) or vote.value not in (0, 1))):
                raise ReviewWorkbookError(f"Invalid binary decision on row {vote.row}.")
            votes[key] = vote.value
            evidence[key] = tuple(evidence_cell(cell) for cell in row[1:len(HEADERS)])
    return instructions, headers, evidence, votes


def import_votes(database, workbook, output, slot, reviewed_on, *, issued_workbook):
    """Verify the issued evidence view before creating a private SQLite packet."""
    try:
        same_file = workbook.samefile(issued_workbook)
    except OSError:
        raise ReviewWorkbookError("Both issued and returned XLSX files must be accessible.") from None
    if same_file:
        raise ReviewWorkbookError(
            "Use the separate coordinator-held issued workbook, not the returned file."
        )
    _, records = inventory(database)
    digest = inventory_hash(records)
    original_guide, original_headers, original, _ = read_review_copy(
        issued_workbook, digest, baseline=True,
    )
    returned_guide, returned_headers, returned, votes = read_review_copy(
        workbook, digest, baseline=False,
    )
    keys = {r["record_key"] for r in records}
    if original.keys() != keys or returned.keys() != keys:
        raise ReviewWorkbookError("The issued workbook, return and database must contain the same report inventory.")
    if (original_guide, original_headers) != (returned_guide, returned_headers):
        raise ReviewWorkbookError("Returned workbook instructions or review column evidence have changed.")
    packet = []
    for n, r in enumerate(records, 1):
        key = r["record_key"]
        base_row = original[key]
        # Fixed metadata can be checked independently of the public/private evidence choice.
        if any(base_row[i][0] != r[field] for i, field in (
            (0, "display_title"), (1, "year"), (4, "source_locator"), (5, "inventory"),
            (6, "pmid"), (7, "doi"), (8, "report_id"),
        )):
            raise ReviewWorkbookError(f"Issued workbook identity differs from database at report {n}.")
        for label, before, after in zip(HEADERS[1:], base_row, returned[key], strict=True):
            if before != after:
                # Do not include returned values, URLs or private text in errors.
                raise ReviewWorkbookError(f"Returned workbook evidence changed at report {n}, column '{label}'.")
        vote = votes[key]
        packet.append((n, key, r["display_title"], r["inventory"], r["source_url"],
                       r["source_locator"], r["pmid"] or "", r["doi"] or "", vote,
                       reviewed_on.isoformat() if vote is not None else None))
    with new_file(output) as path, closing(sqlite3.connect(path)) as db, db:
        db.executescript(SCHEMA)
        db.execute("INSERT INTO packet VALUES (?)", (slot,))
        db.executemany(
            f"INSERT INTO screening(report_order,{','.join(SOURCE_FIELDS)},decision,decided_at_utc)"
            " VALUES (?,?,?,?,?,?,?,?,?,?)", packet,
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest="command", required=True)
    make = subs.add_parser("export", help="Write a new blank independent reviewer template")
    make.add_argument("database", type=Path)
    make.add_argument("xlsx", type=Path)
    make.add_argument("--local-indexed-text", type=Path,
                      help="Private JSON mapping occurrence keys to the original indexed text")
    make.add_argument("--current-indexed-text", type=Path,
                      help="Private occurrence-keyed JSON with source URL, title and current indexed text")
    make.add_argument("--model-comparison", action="store_true", help="Add the three-model comparison tab")
    receive = subs.add_parser("import", help="Read one completed workbook into a new private packet")
    receive.add_argument("database", type=Path)
    receive.add_argument("xlsx", type=Path)
    receive.add_argument("packet", type=Path)
    receive.add_argument("--issued-workbook", required=True, type=Path,
                         help="Separate coordinator-held blank XLSX issued for this evidence view")
    receive.add_argument("--slot", required=True, choices=("reviewer_1", "reviewer_2"))
    receive.add_argument("--reviewed-on", required=True, type=date.fromisoformat,
                         help="Reviewer-confirmed UTC completion date, YYYY-MM-DD")
    args = parser.parse_args()
    if args.command == "export":
        private = json.loads(args.local_indexed_text.read_bytes()) if args.local_indexed_text else None
        current = json.loads(args.current_indexed_text.read_bytes()) if args.current_indexed_text else None
        export(args.database, args.xlsx, private, current_text=current, model_comparison=args.model_comparison)
    else:
        try:
            import_votes(args.database, args.xlsx, args.packet, args.slot, args.reviewed_on,
                         issued_workbook=args.issued_workbook)
        except ReviewWorkbookError as error:
            parser.error(str(error))


if __name__ == "__main__":
    main()
