"""Prepare independent SQLite screening sheets and compare them locally."""

import argparse
import csv
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

SOURCE_FIELDS = (
    "record_id",
    "report",
    "source_kind",
    "source_path_or_id",
    "evidence_pdf_pages",
    "verified_pmid",
    "verified_doi",
)
SCHEMA = """
CREATE TABLE packet (
    reviewer_slot TEXT PRIMARY KEY CHECK (reviewer_slot IN ('reviewer_1', 'reviewer_2'))
) STRICT;
CREATE TABLE screening (
    report_order INTEGER PRIMARY KEY,
    record_id TEXT NOT NULL UNIQUE,
    report TEXT NOT NULL,
    decision INTEGER CHECK (decision IN (0, 1)),
    source_kind TEXT NOT NULL,
    source_path_or_id TEXT NOT NULL,
    evidence_pdf_pages TEXT NOT NULL,
    verified_pmid TEXT NOT NULL,
    verified_doi TEXT NOT NULL,
    decided_at_utc TEXT
) STRICT;
CREATE TRIGGER record_decision_time AFTER UPDATE OF decision ON screening
WHEN NEW.decision IS NOT OLD.decision
BEGIN
    UPDATE screening
       SET decided_at_utc = CASE WHEN NEW.decision IS NOT NULL
            THEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') END
     WHERE report_order = NEW.report_order;
END;
"""


def prepare(source, output):
    """Create two blank packets in a new directory, preserving existing packets."""
    with source.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, delimiter="\t")
        if not set(SOURCE_FIELDS).issubset(reader.fieldnames or ()):
            raise ValueError("The source TSV is missing required report fields.")
        reports = [tuple(row[key] for key in SOURCE_FIELDS) for row in reader]
    if not reports or any(not all(row[i] for i in (0, 1, 3, 4)) for row in reports):
        raise ValueError("Each report needs an ID, title, source and page locator.")
    if len({row[0] for row in reports}) != len(reports):
        raise ValueError("The source TSV contains duplicate report IDs.")
    if output.exists():
        raise FileExistsError("Choose a new output directory for the reviewer packets.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temp:
        folder = Path(temp) / "packets"
        folder.mkdir()
        for slot in ("reviewer_1", "reviewer_2"):
            with closing(sqlite3.connect(folder / f"{slot}.sqlite")) as database, database:
                database.executescript(SCHEMA)
                database.execute("INSERT INTO packet VALUES (?)", (slot,))
                fields = ", ".join(SOURCE_FIELDS)
                placeholders = ", ".join("?" for _ in range(len(SOURCE_FIELDS) + 1))
                database.executemany(
                    f"INSERT INTO screening (report_order, {fields}) VALUES ({placeholders})",
                    ((i, *row) for i, row in enumerate(reports, start=1)),
                )
        folder.rename(output)


def _read_packet(file, slot):
    with closing(sqlite3.connect(file.resolve().as_uri() + "?mode=ro", uri=True)) as database:
        if database.execute("SELECT reviewer_slot FROM packet").fetchall() != [(slot,)]:
            raise ValueError(f"Expected the {slot} packet.")
        fields = ", ".join(SOURCE_FIELDS)
        return database.execute(
            f"SELECT {fields}, decision, decided_at_utc FROM screening ORDER BY report_order"
        ).fetchall()


def compare(first, second):
    """Compare independent title and abstract decisions without changing either packet."""
    left = _read_packet(first, "reviewer_1")
    right = _read_packet(second, "reviewer_2")
    if not left or [r[:-2] for r in left] != [r[:-2] for r in right]:
        raise ValueError("The reviewer packets must contain the same report inventory.")
    statuses = {(1, 1): "advance", (0, 0): "exclusion_candidate"}
    rows = []
    for a, b in zip(left, right):
        scores = a[-2], b[-2]
        if any(
            score not in (None, 0, 1) or (score is not None) != bool(date)
            for score, date in (a[-2:], b[-2:])
        ):
            raise ValueError("A reviewer packet has inconsistent decision metadata.")
        disposition = "pending" if None in scores else statuses.get(scores, "adjudicate")
        rows.append((a[0], *a[-2:], *b[-2:], disposition))
    return rows


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    make = commands.add_parser("prepare", help="Create two independent blank SQLite packets")
    make.add_argument("source_tsv", type=Path)
    make.add_argument("output_directory", type=Path)
    reconcile = commands.add_parser("compare", help="Write the coordinator's comparison as TSV")
    reconcile.add_argument("reviewer_1", type=Path)
    reconcile.add_argument("reviewer_2", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.command == "prepare":
            prepare(args.source_tsv, args.output_directory)
        else:
            rows = compare(args.reviewer_1, args.reviewer_2)
            writer = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
            writer.writerow(
                (
                    "record_id",
                    "reviewer_1",
                    "decided_at_1_utc",
                    "reviewer_2",
                    "decided_at_2_utc",
                    "disposition",
                )
            )
            writer.writerows(rows)
    except (OSError, ValueError, sqlite3.Error) as error:
        parser.exit(2, f"chamber screening: {error}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
