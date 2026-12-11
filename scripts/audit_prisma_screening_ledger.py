"""Read-only audit of the formal PRISMA identification and screening ledger.

Counts are provisional report identities and recorded votes, never study inclusion
or independently verified human review. No private workbooks are read.
"""
import argparse
import json
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

FLOW = Path("data/chamber/publication-review/prisma-flow.json")
ROUTES = {"formal_database_search": "database", "formal_citation_search": "citation"}


def audit(db, flow):
    runs = db.execute("""
        SELECT q.run_id, q.operation, q.retrieved, count(r.record_key)
        FROM review_retrieval q LEFT JOIN review_record r USING(run_id)
        WHERE json_extract(q.parameters_json, '$.counts_toward_formal_identification') = 1
        GROUP BY q.run_id, q.operation, q.retrieved
    """).fetchall()
    totals = Counter()
    blockers = []
    if not runs:
        blockers.append("No formally identified retrieval runs.")
    for _, operation, recorded, observed in runs:
        if operation not in ROUTES:
            blockers.append("A flagged retrieval operation has no defined PRISMA route.")
            continue
        totals[ROUTES[operation]] += observed
        if recorded != observed:
            blockers.append("A formal retrieval count differs from its occurrence inventory.")

    records = dict(db.execute("""
        SELECT r.record_key, r.report_id FROM review_record r
        JOIN review_retrieval q USING(run_id)
        WHERE json_extract(q.parameters_json, '$.counts_toward_formal_identification') = 1
    """).fetchall())
    formal_reports = set(records.values())
    for field, observed in {
        "formal_database_records_exported": totals["database"],
        "formal_citation_records_exported": totals["citation"],
        "formal_records_exported": len(records),
    }.items():
        if type(flow.get(field)) is not int or flow[field] != observed:
            blockers.append(f"{field} differs from the formal occurrence ledger.")
    if sum(totals.values()) != len(records):
        blockers.append("Formal occurrence routes do not reconcile.")

    # The view resolves revisions per occurrence, not per provisional report.
    # Multiple votes by the same reviewer/stage across aliases need adjudication.
    votes = defaultdict(list)
    outside = 0
    alias_votes = 0
    formal_vote_rows = 0
    for report, key, reviewer, stage, decision in db.execute("""
        SELECT report_id, record_key, reviewer, stage, decision
        FROM review_current_screening
    """):
        if report not in formal_reports:
            outside += 1
            continue
        if key not in records:
            alias_votes += 1
            continue
        formal_vote_rows += 1
        votes[(report, reviewer, stage)].append(decision)
    duplicate_groups = sum(len(v) > 1 for v in votes.values())
    conflicting_groups = sum(len(set(v)) > 1 for v in votes.values())
    if duplicate_groups:
        blockers.append("Repeated reviewer/stage votes across formal occurrence aliases require reconciliation.")
    if alias_votes:
        blockers.append("Votes on nonformal aliases of formal reports require explicit linkage review.")
    recorded_votes = flow.get("formal_screening_decisions")
    if type(recorded_votes) is not int or recorded_votes != formal_vote_rows:
        blockers.append("Recorded formal_screening_decisions differs from current formal-occurrence vote rows; confirm the counting convention before updating PRISMA.")

    ta = defaultdict(dict)
    ft = defaultdict(dict)
    for (report, reviewer, stage), decisions in votes.items():
        if len(decisions) == 1:
            target = ta if stage == "title_abstract" else ft
            target[report][reviewer] = decisions[0]
    # Two definitive reviewer votes are a coverage diagnostic, not consensus,
    # inclusion or evidence that the reviewers acted independently.
    def stage_summary(stage_votes):
        return {
            "reports_with_unambiguous_votes": len(stage_votes),
            "reports_with_two_definitive_votes": sum(
                sum(v in ("include", "exclude") for v in reviewers.values()) >= 2
                for reviewers in stage_votes.values()
            ),
            "reports_with_disagreement": sum(
                {"include", "exclude"}.issubset(reviewers.values())
                for reviewers in stage_votes.values()
            ),
            "reports_with_uncertain_vote": sum(
                "uncertain" in reviewers.values() for reviewers in stage_votes.values()
            ),
        }

    return {
        "status": "RECONCILIATION_REQUIRED" if blockers else "LEDGER_COUNTS_MATCH",
        "blockers": blockers,
        "database_occurrences": totals["database"],
        "citation_occurrences": totals["citation"],
        "formal_occurrences": len(records),
        "provisional_formal_reports": len(formal_reports),
        "occurrences_beyond_one_per_provisional_report": len(records) - len(formal_reports),
        "current_formal_occurrence_vote_rows": formal_vote_rows,
        "nonformal_alias_vote_rows": alias_votes,
        "vote_rows_outside_formal_reports": outside,
        "duplicate_reviewer_stage_groups": duplicate_groups,
        "conflicting_reviewer_stage_groups": conflicting_groups,
        "title_abstract": stage_summary(ta),
        "full_text": stage_summary(ft),
        "registration": flow.get("registration"),
        "publication_release": "HUMAN_ADJUDICATION_REQUIRED",
        "interpretation": "Votes are ledger entries, not verified independent human decisions or included studies. No PRISMA record is rewritten.",
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path, help="Built public chamber SQLite register")
    parser.add_argument("--flow", type=Path, default=FLOW)
    args = parser.parse_args(argv)
    try:
        flow = json.loads(args.flow.read_text(encoding="utf-8"))
        with closing(sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("BEGIN")
            result = audit(db, flow)
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(2, f"PRISMA ledger audit failed: {exc}\n")
    print(json.dumps(result, indent=2, sort_keys=True))
    return 1 if result["blockers"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
