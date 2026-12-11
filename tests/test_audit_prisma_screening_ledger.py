import json
import sqlite3
from contextlib import closing

import pytest

from scripts.audit_prisma_screening_ledger import audit


@pytest.fixture
def ledger():
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
            CREATE TABLE review_retrieval(run_id TEXT, operation TEXT, retrieved INTEGER,
                                          parameters_json TEXT);
            CREATE TABLE review_record(record_key TEXT, report_id TEXT, run_id TEXT);
            CREATE TABLE review_screening(record_key TEXT, reviewer TEXT, stage TEXT,
                                          revision INTEGER, decision TEXT);
            CREATE VIEW review_current_screening AS
                SELECT r.report_id, s.* FROM review_screening s JOIN review_record r USING(record_key)
                WHERE NOT EXISTS (
                    SELECT 1 FROM review_screening t WHERE t.record_key=s.record_key
                    AND t.reviewer=s.reviewer AND t.stage=s.stage AND t.revision>s.revision
                );
        """)
        db.executemany("INSERT INTO review_retrieval VALUES (?,?,?,?)", [
            ("db", "formal_database_search", 2, json.dumps({"counts_toward_formal_identification": True})),
            ("cite", "formal_citation_search", 1, json.dumps({"counts_toward_formal_identification": True})),
            ("pilot", "supplementary", 2, json.dumps({"counts_toward_formal_identification": False})),
        ])
        db.executemany("INSERT INTO review_record VALUES (?,?,?)", [
            ("a", "report-a", "db"), ("b", "report-b", "db"),
            ("a-cite", "report-a", "cite"), ("a-pilot", "report-a", "pilot"),
            ("c", "report-c", "pilot"),
        ])
        yield db, {"formal_database_records_exported": 2, "formal_citation_records_exported": 1,
                   "formal_records_exported": 3, "formal_screening_decisions": 0,
                   "registration": "undecided"}


def vote(db, key, reviewer, decision, revision=1, stage="title_abstract"):
    db.execute("INSERT INTO review_screening VALUES (?,?,?,?,?)",
               (key, reviewer, stage, revision, decision))


def test_occurrences_not_reports_or_studies(ledger):
    db, flow = ledger
    result = audit(db, flow)
    assert result["status"] == "LEDGER_COUNTS_MATCH"
    assert result["formal_occurrences"] == 3
    assert result["provisional_formal_reports"] == 2
    assert result["occurrences_beyond_one_per_provisional_report"] == 1
    assert result["publication_release"] == "HUMAN_ADJUDICATION_REQUIRED"


def test_revisions_conflicts_and_outside_scope(ledger):
    db, flow = ledger
    vote(db, "a", "R1", "uncertain")
    vote(db, "a", "R1", "include", revision=2)
    vote(db, "a-cite", "R2", "exclude")
    vote(db, "c", "R1", "include")
    flow["formal_screening_decisions"] = 2
    result = audit(db, flow)
    assert result["current_formal_occurrence_vote_rows"] == 2
    assert result["vote_rows_outside_formal_reports"] == 1
    assert result["title_abstract"]["reports_with_two_definitive_votes"] == 1
    assert result["title_abstract"]["reports_with_disagreement"] == 1
    assert result["status"] == "LEDGER_COUNTS_MATCH"


def test_duplicate_alias_votes_are_not_two_reviewers(ledger):
    db, flow = ledger
    vote(db, "a", "R1", "include")
    vote(db, "a-cite", "R1", "exclude")
    flow["formal_screening_decisions"] = 2
    result = audit(db, flow)
    assert result["duplicate_reviewer_stage_groups"] == 1
    assert result["conflicting_reviewer_stage_groups"] == 1
    assert result["title_abstract"]["reports_with_two_definitive_votes"] == 0
    assert result["status"] == "RECONCILIATION_REQUIRED"


def test_nonformal_alias_vote_needs_explicit_review(ledger):
    db, flow = ledger
    vote(db, "a-pilot", "R1", "include")
    result = audit(db, flow)
    assert result["nonformal_alias_vote_rows"] == 1
    assert result["current_formal_occurrence_vote_rows"] == 0
    assert result["status"] == "RECONCILIATION_REQUIRED"


def test_count_mismatch_and_stage_separation(ledger):
    db, flow = ledger
    vote(db, "a", "R1", "include")
    vote(db, "a", "R2", "include", stage="full_text")
    flow["formal_records_exported"] = 4
    result = audit(db, flow)
    assert result["status"] == "RECONCILIATION_REQUIRED"
    assert result["title_abstract"]["reports_with_two_definitive_votes"] == 0
    assert result["full_text"]["reports_with_two_definitive_votes"] == 0
    assert any("formal_records_exported" in b for b in result["blockers"])
    assert any("formal_screening_decisions" in b for b in result["blockers"])


def test_retrieval_count_mismatch(ledger):
    db, flow = ledger
    db.execute("UPDATE review_retrieval SET retrieved=99 WHERE run_id='db'")
    assert audit(db, flow)["status"] == "RECONCILIATION_REQUIRED"
