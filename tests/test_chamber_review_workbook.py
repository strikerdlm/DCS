import sqlite3
from datetime import date

import pytest

openpyxl = pytest.importorskip("openpyxl")
from scripts.chamber_human_screening import compare
from scripts.chamber_review_workbook import export, import_votes


def test_independent_spreadsheet_votes(tmp_path):
    database = tmp_path / "review.sqlite"
    with sqlite3.connect(database) as db:
        db.executescript("""
            CREATE TABLE dataset_release(kind,release_id);
            INSERT INTO dataset_release VALUES ('review','release-1');
            CREATE TABLE review_abstract_triage(record_key, inventory, source_url, source_locator,
                evidence_basis, text_sha256, report_id_at_review, assessed_on, assessor);
            CREATE TABLE review_record(record_key,report_id,year,pmid,doi);
            CREATE TABLE review_report(report_id,display_title);
            CREATE TABLE review_open_abstract(record_key,abstract_text,article_url,license_url,attribution);
        """)
        for i in range(4):
            key, rid = f"k{i}", f"r{i}"
            db.execute("INSERT INTO review_abstract_triage VALUES (?,?,?,?,?,?,?,?,?)",
                       (key, "formal", f"https://example.org/{i}", "Abstract", "PubMed abstract",
                        "a" * 64, rid, "2026-11-29", "Codex (automated triage)"))
            db.execute("INSERT INTO review_record VALUES (?,?,?,?,?)", (key, rid, 2020, str(i), None))
            db.execute("INSERT INTO review_report VALUES (?,?)", (rid, f"Report {i}"))
    template = tmp_path / "blank.xlsx"
    export(database, template)
    with pytest.raises(FileExistsError):
        export(database, template)
    packets = []
    for slot, scores in (("reviewer_1", [1, 0, 0, None]), ("reviewer_2", [1, 0, 1, 1])):
        wb = openpyxl.load_workbook(template)
        ws = wb["Review"]
        assert all(ws.cell(n, 1).value is None for n in range(2, 6))
        assert ws.data_validations.dataValidation[0].sqref == "A2:A5"
        assert ws["A2"].protection.locked is False and ws["B2"].protection.locked is True
        for n, score in enumerate(scores, 2):
            ws.cell(n, 1).value = score
        returned = tmp_path / f"{slot}.xlsx"
        wb.save(returned)
        path = tmp_path / f"{slot}.sqlite"
        import_votes(database, returned, path, slot, date(2026, 11, 29))
        packets.append(path)
    assert [r[-1] for r in compare(*packets)] == [
        "advance", "exclusion_candidate", "adjudicate", "pending"
    ]
    for invalid in (2, True, "=1", "yes"):
        ws["A2"] = invalid
        wb.save(returned)
        with pytest.raises(ValueError, match="Invalid binary"):
            import_votes(database, returned, tmp_path / "invalid.sqlite", slot, date.today())
        assert not (tmp_path / "invalid.sqlite").exists()
    ws["A2"] = 0
    ws["K2"] = ws["K3"].value
    wb.save(returned)
    with pytest.raises(ValueError, match="Duplicate"):
        import_votes(database, returned, tmp_path / "duplicate.sqlite", slot, date.today())
