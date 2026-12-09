"""Synthetic coverage for RF-013; no network, user records or real PDF needed."""

import contextlib
import csv
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from scripts.chamber_retrieval_audit import audit, main


class RetrievalAuditTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        (self.root / "full-text").mkdir()
        self.flow = {"formal_records_exported": 41, "reports_assessed": None,
                     "studies_included": None}
        self.run_file = self.root / "retrievals-test.json"
        self.write("curation.json", {"aliases": []})
        self.write("prisma-flow.json", self.flow)
        self.index([])
        self.write(self.run_file.name, [])

    def write(self, name, data):
        (self.root / name).write_text(json.dumps(data), encoding="utf-8")

    def index(self, rows):
        cols = ["identifier", "path", "sha256", "redistribution_basis", "rights_locator",
                "citation"]
        with (self.root / "full-text/index.csv").open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, cols)
            writer.writeheader()
            writer.writerows(rows)

    def run_record(self, key, date="2026-12-09", formal=False, **record):
        raw = {"id": "1", "title": "Synthetic source", **record}
        return {"id": key, "date": date, "provider": "test", "status": "observed",
                "params": {"counts_toward_formal_identification": formal},
                "records": [raw], "reported_total": 999}

    def original(self, identifier="10.0000/fake"):
        blob = b"%PDF-synthetic"
        (self.root / "full-text" / "source.pdf").write_bytes(blob)
        return {"identifier": identifier, "path": "source.pdf",
                "sha256": hashlib.sha256(blob).hexdigest(), "citation": "Test",
                "redistribution_basis": "", "rights_locator": ""}

    def test_indexed_tracer_does_not_become_verified_or_formal(self):
        self.write(self.run_file.name, [self.run_record(
            "tracer", doi="10.0000/Fake",
            access_status="indexed_pdf_text_recovered_pdf_verification_pending",
        )])
        result = audit(self.root)
        report = result["reports"][0]
        self.assertEqual(report["best_evidence"], "indexed_or_publisher_text")
        self.assertFalse(report["observed_in_formal_search"])
        self.assertEqual(result["formal_flow_as_recorded"], self.flow)
        self.assertEqual(report["next_action"], "verify_original_or_local_custody")

    def test_repeated_doi_and_failed_attempt_preserve_custody(self):
        old = self.run_record("one", "2026-12-08", formal=True, doi="https://doi.org/10.0000/FAKE")
        new = self.run_record("two", doi="DOI: 10.0000/fake", pdf_status="unavailable")
        self.write(self.run_file.name, [new, old, old])
        self.index([self.original()])
        result = audit(self.root)
        self.assertEqual(len(result["reports"]), 1)
        row = result["reports"][0]
        self.assertEqual(len(row["attempts"]), 2)
        self.assertEqual(row["latest_attempt"]["report_statuses"], {"pdf_status": "unavailable"})
        self.assertEqual(row["best_evidence"], "local_hash_match")
        self.assertEqual(row["redistribution"], "unverified")
        self.assertTrue(row["observed_in_formal_search"])

    def test_curated_alias_without_fuzzy_linking(self):
        a = self.run_record("a", doi="10.0000/a", related_doi="10.0000/b")
        b = self.run_record("b", doi="10.0000/b")
        c = self.run_record("c", title="Some other title")
        self.write(self.run_file.name, [a, b, c])
        self.write("curation.json", {"aliases": [
            {"record_key": "a#1", "report_id": "record:report-a"},
            {"record_key": "c#1", "report_id": "record:report-a"},
        ]})
        result = {r["report_id"]: r for r in audit(self.root)["reports"]}
        self.assertEqual(set(result), {"record:report-a", "doi:10.0000/b"})
        self.assertEqual(len(result["record:report-a"]["attempts"]), 2)

    def test_archive_container_does_not_merge_with_cited_document(self):
        self.write(self.run_file.name, [
            self.run_record("a", report_number="same volume"),
            self.run_record("b", report_number="same volume"),
        ])
        self.assertEqual(audit(self.root)["summary"]["unresolved_occurrences_or_index_entries"], 2)

    def test_exact_dedicated_accession(self):
        self.write(self.run_file.name, [
            self.run_record("a", dtic_id="ADA-000123"),
            self.run_record("b", accession="DTIC_ADA000123"),
        ])
        self.assertEqual(audit(self.root)["reports"][0]["report_id"], "dtic:ada000123")
        self.assertEqual(len(audit(self.root)["reports"]), 1)

    def test_conflicting_accession_does_not_inherit_hash_match(self):
        self.write(self.run_file.name, [
            self.run_record("a", doi="10.0000/a", accession="ADA000123"),
            self.run_record("b", doi="10.0000/b", accession="ADA000123"),
            self.run_record("c", accession="ADA000123"),
        ])
        self.index([self.original("ADA000123")])
        reports = {r["report_id"]: r["best_evidence"] for r in audit(self.root)["reports"]}
        self.assertEqual(reports["index:source.pdf"], "local_hash_match")
        self.assertEqual(reports["occurrence:c#1"], "lead")
        self.assertEqual(reports["doi:10.0000/a"], "lead")
        self.assertEqual(reports["doi:10.0000/b"], "lead")

    def test_missing_and_corrupt_original_do_not_count_as_hash_match(self):
        self.index([self.original()])
        path = self.root / "full-text" / "source.pdf"
        path.write_bytes(b"%PDF-changed")
        for expected in ("mismatch", "unavailable"):
            row = audit(self.root)["reports"][0]
            self.assertEqual(row["indexed_originals"][0]["custody"], expected)
            self.assertEqual(row["best_evidence"], "historical_custody")
            self.assertEqual(row["next_action"], "recheck_local_custody_before_fetch")
            path.unlink(missing_ok=True)

    def test_rights_hold_is_independent_of_verification(self):
        self.write(self.run_file.name, [self.run_record(
            "held", access_status="metadata_and_pdf_identity_verified_rights_hold"
        )])
        row = audit(self.root)["reports"][0]
        self.assertEqual((row["best_evidence"], row["redistribution"]),
                         ("verified_original", "hold"))

    def test_unknown_open_access_hint_is_only_a_lead(self):
        self.write(self.run_file.name, [self.run_record("oa", access_status="gold")])
        self.assertEqual(audit(self.root)["reports"][0]["best_evidence"], "lead")

    def test_input_order_invariance(self):
        runs = [self.run_record("a", doi="10.0000/fake"), self.run_record("b", doi="10.0000/Fake")]
        self.write(self.run_file.name, runs)
        result = audit(self.root)
        self.write(self.run_file.name, runs[::-1])
        self.assertEqual(result, audit(self.root))

    def test_rejects_index_path_escape(self):
        file = self.original()
        file["path"] = "../outside.pdf"
        self.index([file])
        with self.assertRaisesRegex(ValueError, "index path"):
            audit(self.root)

    def test_cli_csv_and_no_input_mutation(self):
        self.write(self.run_file.name, [self.run_record("csv", title='=HYPERLINK("not executed")')])
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        with contextlib.redirect_stdout(io.StringIO()) as stream:
            self.assertEqual(main(["--directory", str(self.root), "--format", "csv"]), 0)
        row = next(csv.DictReader(io.StringIO(stream.getvalue())))
        self.assertEqual(row["attempt_count"], "1")
        self.assertTrue(row["title"].startswith("'="))
        self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()})
