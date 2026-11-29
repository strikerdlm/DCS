"""Exchange independent human votes on the chamber title/abstract inventory."""

import argparse
import hashlib
import json
import math
import os
import sqlite3
from contextlib import closing, contextmanager
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill, Protection
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from scripts.chamber_human_screening import SCHEMA, SOURCE_FIELDS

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
        os.link(finished, path)


def export(database, output, local_text=None):
    release, records = inventory(database)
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
        abstract = private or r["abstract_text"]
        label = "Open source" if r["evidence_basis"] in ("Title only", "Existing source locator") else "Open abstract"
        ws.append((None, r["display_title"], r["year"], abstract, label, r["source_locator"],
                   r["inventory"], r["pmid"], r["doi"], r["report_id"], r["record_key"],
                   None if private else r["attribution"], None if private else r["license_url"]))
        ws.cell(n, 5).hyperlink = r["source_url"] if private else (r["article_url"] or r["source_url"])
        if not private and r["license_url"]:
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
    with new_file(output) as path:
        wb.save(path)


def import_votes(database, workbook, output, slot, reviewed_on):
    """Create a coordinator-dated private SQLite packet compatible with compare."""
    _, records = inventory(database)
    wb = load_workbook(workbook, read_only=True)
    try:
        if wb["Instructions"]["B9"].value != inventory_hash(records):
            raise ValueError("Workbook and database screening inventories differ.")
        rows = wb["Review"].values
        if tuple(next(rows)) != HEADERS:
            raise ValueError("Review column headers have changed.")
        votes = {}
        for row in rows:
            vote, key = row[0], row[10]
            if key in votes or not key:
                raise ValueError("Duplicate or missing occurrence key in workbook.")
            if vote is not None and (type(vote) not in (int, float) or vote not in (0, 1)):
                raise ValueError(f"Invalid binary decision for {key}.")
            votes[key] = (row[1], row[9], vote)
        if votes.keys() != {r["record_key"] for r in records}:
            raise ValueError("Workbook and release contain different report inventories.")
        packet = []
        for n, r in enumerate(records, 1):
            title, report_id, vote = votes[r["record_key"]]
            if (title, report_id) != (r["display_title"], r["report_id"]):
                raise ValueError(f"Report identity changed for {r['record_key']}.")
            packet.append((n, r["record_key"], title, r["inventory"], r["source_url"],
                           r["source_locator"], r["pmid"] or "", r["doi"] or "", vote,
                           reviewed_on.isoformat() if vote is not None else None))
    finally:
        wb.close()
    with new_file(output) as path:
        with closing(sqlite3.connect(path)) as db, db:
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
    receive = subs.add_parser("import", help="Read one completed workbook into a new private packet")
    receive.add_argument("database", type=Path)
    receive.add_argument("xlsx", type=Path)
    receive.add_argument("packet", type=Path)
    receive.add_argument("--slot", required=True, choices=("reviewer_1", "reviewer_2"))
    receive.add_argument("--reviewed-on", required=True, type=date.fromisoformat,
                         help="Reviewer-confirmed UTC completion date, YYYY-MM-DD")
    args = parser.parse_args()
    if args.command == "export":
        private = json.loads(args.local_indexed_text.read_bytes()) if args.local_indexed_text else None
        export(args.database, args.xlsx, private)
    else:
        import_votes(args.database, args.xlsx, args.packet, args.slot, args.reviewed_on)


if __name__ == "__main__":
    main()
