import hashlib
import sqlite3
import subprocess
import sys
from copy import copy
from datetime import date

import pytest

openpyxl = pytest.importorskip("openpyxl")
from scripts.chamber_human_screening import compare  # noqa: E402
from scripts.chamber_review_workbook import export, import_votes  # noqa: E402

PRIVATE_TEXT = "Private indexed text for synthetic report."


def test_model_comparison_is_separate_from_human_votes(workbooks, tmp_path):
    from scripts.evaluate_chamber_screening import model_votes, score

    database, _, _ = workbooks
    baseline = tmp_path / "issued-model.xlsx"
    current = {"k1": {"url": "https://example.org/1", "title": "Report 1", "text": "Fresh abstract."}}
    export(database, baseline, current_text=current, model_comparison=True)
    returned = tmp_path / "returned-model.xlsx"
    wb = openpyxl.load_workbook(baseline)
    assert wb.active.title == "Review" and wb["Review"]["D3"].value == "Fresh abstract."
    models = wb["AI comparison"]
    assert str(models.data_validations.dataValidation[0].sqref) == "B4:D7"
    assert models["E4"].protection.locked and not models["B4"].protection.locked
    assert "COUNT(B4:D4)=3" in models["E4"].value
    for i, scores in enumerate(((1, 0, 1), (0, 1, 0), (None, 1, 1), (0, 0, 0)), 4):
        for col, vote in enumerate(scores, 2):
            models.cell(i, col).value = vote
    wb["Review"]["A2"] = 0
    wb.save(returned)
    wb.close()
    packet = tmp_path / "v.sqlite"
    import_votes(database, returned, packet, "reviewer_1", date(2026, 11, 29), issued_workbook=baseline)
    with sqlite3.connect(packet) as db:
        assert db.execute("SELECT decision FROM screening ORDER BY report_order").fetchall() == [
            (0,), (None,), (None,), (None,),
        ]
    keys = {f"k{i}" for i in range(4)}
    predictions = model_votes(returned, keys)
    assert predictions["majority"] == {"k0": 1, "k1": 0, "k2": None, "k3": 0}
    assert score(keys, dict.fromkeys(keys, 1), predictions["majority"])["recall"] is None
    evidence = {"k0": 1, "k1": 0, "k2": 1, "k3": 0}
    assert score(keys, evidence, predictions["model_2"])["recall"] == 0.5
    assert score(keys, dict.fromkeys(keys, 0), predictions["model_2"])["recall"] is None


@pytest.mark.parametrize("field,value", [("url", "https://other.example"), ("title", "Other paper"), ("text", "")])
def test_private_current_abstract_requires_source_and_title(workbooks, tmp_path, field, value):
    database, _, _ = workbooks
    entry = {"url": "https://example.org/1", "title": "Report 1", "text": "Fresh abstract."}
    entry[field] = value
    with pytest.raises(ValueError):
        export(database, tmp_path / "wrong.xlsx", current_text={"k1": entry})


@pytest.fixture
def workbooks(tmp_path):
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
                        hashlib.sha256(PRIVATE_TEXT.encode()).hexdigest(), rid, "2026-11-29", "Codex (automated triage)"))
            db.execute("INSERT INTO review_record VALUES (?,?,?,?,?)", (key, rid, 2020, str(i), None))
            db.execute("INSERT INTO review_report VALUES (?,?)", (rid, f"Report {i}"))
        db.execute("INSERT INTO review_open_abstract VALUES (?,?,?,?,?)",
                   ("k0", "Redistributable abstract", "https://open.example.org/0",
                    "https://license.example.org/0", "Synthetic author"))
    template = tmp_path / "blank.xlsx"
    export(database, template)
    private = tmp_path / "blank-local.xlsx"
    export(database, private, {"k0": PRIVATE_TEXT})
    return database, template, private


def test_independent_spreadsheet_votes(tmp_path, workbooks):
    database, template, _ = workbooks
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
        import_votes(database, returned, path, slot, date(2026, 11, 29), issued_workbook=template)
        packets.append(path)
    assert [r[-1] for r in compare(*packets)] == [
        "advance", "exclusion_candidate", "adjudicate", "pending"
    ]
    for invalid in (2, True, "=1", "yes"):
        ws["A2"] = invalid
        wb.save(returned)
        with pytest.raises(ValueError, match="Invalid binary"):
            import_votes(database, returned, tmp_path / "invalid.sqlite", slot, date.today(), issued_workbook=template)
        assert not (tmp_path / "invalid.sqlite").exists()
    ws["A2"] = 0
    ws["K2"] = ws["K3"].value
    wb.save(returned)
    with pytest.raises(ValueError, match="Duplicate"):
        import_votes(database, returned, tmp_path / "duplicate.sqlite", slot, date.today(), issued_workbook=template)



def run_import(database, returned, packet, baseline):
    return subprocess.run(
        [sys.executable, "-m", "scripts.chamber_review_workbook", "import",
         str(database), str(returned), str(packet), "--issued-workbook", str(baseline),
         "--slot", "reviewer_1", "--reviewed-on", "2026-11-29"],
        capture_output=True, text=True, check=False,
    )


@pytest.mark.parametrize("private_view", [False, True])
def test_cli_accepts_both_evidence_views(tmp_path, workbooks, private_view):
    database, public, private = workbooks
    pub = openpyxl.load_workbook(public)
    local = openpyxl.load_workbook(private)
    assert pub["Instructions"]["B9"].value == local["Instructions"]["B9"].value
    assert pub["Review"]["D2"].value != local["Review"]["D2"].value
    assert pub["Review"]["E2"].hyperlink.target != local["Review"]["E2"].hyperlink.target
    assert pub["Review"]["M2"].hyperlink and local["Review"]["M2"].hyperlink is None
    wb, baseline = (local, private) if private_view else (pub, public)
    wb["Review"]["A2"] = 1
    wb["Review"]["A3"] = 0
    returned, packet = tmp_path / "returned.xlsx", tmp_path / "packet.sqlite"
    wb.save(returned)
    result = run_import(database, returned, packet, baseline)
    assert result.returncode == 0, result.stderr
    with sqlite3.connect(packet) as db:
        assert db.execute("SELECT decision FROM screening ORDER BY report_order").fetchall() == [
            (1,), (0,), (None,), (None,),
        ]
        assert PRIVATE_TEXT not in " ".join(db.iterdump())


@pytest.mark.parametrize(("cell", "change"), [
    ("D2", "text"), ("E2", "target"), ("E2", "location"), ("F2", "text"),
    ("L2", "text"), ("M2", "target"), ("C2", "type"), ("D2", "formula"), ("N2", "text"),
])
def test_cli_rejects_changed_evidence(tmp_path, workbooks, cell, change):
    database, public, _ = workbooks
    wb = openpyxl.load_workbook(public)
    edited = wb["Review"][cell]
    if change in ("target", "location"):
        setattr(edited.hyperlink, change, "changed.example")
    elif change == "type":
        edited.value = str(edited.value)
    elif change == "formula":
        edited.value = "=1+1"
    else:
        edited.value = PRIVATE_TEXT
    returned, packet = tmp_path / "returned.xlsx", tmp_path / "packet.sqlite"
    wb.save(returned)
    result = run_import(database, returned, packet, public)
    assert result.returncode != 0
    assert "evidence" in result.stderr.lower()
    assert PRIVATE_TEXT not in result.stderr and "changed.example" not in result.stderr
    assert not packet.exists()


@pytest.mark.parametrize("baseline_kind", ["wrong view", "not blank", "wrong inventory", "returned"])
def test_cli_rejects_invalid_anchor(tmp_path, workbooks, baseline_kind):
    database, public, private = workbooks
    wb = openpyxl.load_workbook(public)
    wb["Review"]["A2"] = 1
    returned, packet = tmp_path / "returned.xlsx", tmp_path / "packet.sqlite"
    wb.save(returned)
    baseline = private if baseline_kind == "wrong view" else returned
    if baseline_kind in ("not blank", "wrong inventory"):
        if baseline_kind == "wrong inventory":
            wb["Review"]["A2"] = None
            wb["Instructions"]["B9"] = "not the inventory hash"
        baseline = tmp_path / "invalid-blank.xlsx"
        wb.save(baseline)
    result = run_import(database, returned, packet, baseline)
    assert result.returncode != 0
    assert not packet.exists()


def test_accepts_reordered_complete_rows(tmp_path, workbooks):
    database, template, _ = workbooks
    wb = openpyxl.load_workbook(template)
    ws = wb["Review"]
    ws["A2"] = 0
    ws["A3"] = 1
    two_rows = [[(cell.value, cell.data_type, copy(cell.hyperlink)) for cell in ws[n]]
                for n in (2, 3)]
    for n, row in zip((2, 3), reversed(two_rows), strict=True):
        for i, (value, data_type, hyperlink) in enumerate(row, 1):
            cell = ws.cell(n, i)
            cell.value, cell.data_type, cell.hyperlink = value, data_type, hyperlink
    returned, packet = tmp_path / "returned.xlsx", tmp_path / "packet.sqlite"
    wb.save(returned)
    import_votes(database, returned, packet, "reviewer_1", date.today(), issued_workbook=template)
    with sqlite3.connect(packet) as db:
        assert db.execute("SELECT record_id,decision FROM screening ORDER BY report_order").fetchall() == [
            ("k0", 0), ("k1", 1), ("k2", None), ("k3", None),
        ]



def test_rejects_changed_instructions(tmp_path, workbooks):
    database, public, _ = workbooks
    wb = openpyxl.load_workbook(public)
    wb["Instructions"]["B2"] = PRIVATE_TEXT
    returned, packet = tmp_path / "returned.xlsx", tmp_path / "packet.sqlite"
    wb.save(returned)
    result = run_import(database, returned, packet, public)
    assert result.returncode != 0
    assert "instructions" in result.stderr.lower()
    assert PRIVATE_TEXT not in result.stderr
    assert not packet.exists()


def test_cli_requires_baseline(tmp_path, workbooks):
    database, public, _ = workbooks
    packet = tmp_path / "packet.sqlite"
    result = subprocess.run(
        [sys.executable, "-m", "scripts.chamber_review_workbook", "import",
         str(database), str(public), str(packet),
         "--slot", "reviewer_1", "--reviewed-on", "2026-11-29"],
        capture_output=True, text=True, check=False,
    )
    assert result.returncode != 0
    assert "--issued-workbook" in result.stderr
    assert not packet.exists()
