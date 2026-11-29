import csv
import sqlite3
from contextlib import closing

import pytest

from scripts.chamber_human_screening import SOURCE_FIELDS, compare, prepare


def test_binary_votes_distinguish_no_from_pending(tmp_path):
    source = tmp_path / "reports.tsv"
    with source.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(SOURCE_FIELDS)
        for i in range(1, 6):
            writer.writerow((f"report-{i}", f"Report {i}", "article", f"{i}.pdf", "1", "", ""))
    output = tmp_path / "packets"
    prepare(source, output)
    first, second = (output / name for name in ("reviewer_1.sqlite", "reviewer_2.sqlite"))

    with closing(sqlite3.connect(first)) as database, database:
        with pytest.raises(sqlite3.IntegrityError):
            database.execute("UPDATE screening SET decision=2")
        database.executemany(
            "UPDATE screening SET decision=? WHERE report_order=?", [(1, 1), (0, 2), (0, 3), (0, 4)]
        )
    with closing(sqlite3.connect(second)) as database, database:
        database.executemany(
            "UPDATE screening SET decision=? WHERE report_order=?", [(1, 1), (0, 2), (1, 3)]
        )

    with pytest.raises(FileExistsError):
        prepare(source, output)
    with pytest.raises(ValueError, match="reviewer_2"):
        compare(first, first)
    rows = compare(first, second)
    assert [row[-1] for row in rows] == [
        "advance",
        "exclusion_candidate",
        "adjudicate",
        "pending",
        "pending",
    ]
    assert [row[1] for row in rows] == [1, 0, 0, 0, None]
    assert all(row[2].endswith("Z") for row in rows if row[1] is not None)

    with closing(sqlite3.connect(second)) as database, database:
        database.execute("UPDATE screening SET report='Different source' WHERE report_order=1")
    with pytest.raises(ValueError, match="same report inventory"):
        compare(first, second)
