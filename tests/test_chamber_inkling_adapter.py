"""Synthetic-only regression tests; no real abstracts, votes or Ollama requests."""
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from openpyxl import Workbook, load_workbook

from scripts import chamber_inkling_adapter as a


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.issued = self.root / "issued.xlsx"
        self.work = self.root / "private-run"
        self.runner = self.root / "fake-worker.py"
        self.runner.write_text("# synthetic stand-in only\n")
        self.wb = Workbook()
        guide = self.wb.active
        guide.title = "Instructions"
        guide["A8"], guide["B8"] = "Evidence release", "a" * 64
        guide["A9"], guide["B9"] = "Screening inventory SHA-256", "b" * 64
        guide["A11"] = "Model comparison"
        review = self.wb.create_sheet("Review")
        review.append(a.REVIEW)
        self.ids = [f"synthetic-occurrence-{n}" for n in range(16)]
        for i, key in enumerate(self.ids):
            abstract = (None, "Synthetic short abstract.", "m" * 1500, "l" * 3300)[i % 4]
            review.append((None, f"Synthetic report {i//2}", 2026, abstract, "Open source", "Synthetic locator",
                           "formal" if i < 12 else "supplementary", None, None, f"report-{i//2}", key, None, None))
            review.cell(i + 2, 5).hyperlink = "https://example.invalid/synthetic"
        sheet = self.wb.create_sheet("AI comparison")
        sheet.append(("Model name / version", None, None, None))
        sheet.append(("Prompt / run ID", None, None, None))
        sheet.append(a.AI)
        # Independently reordered model sheet; matching uses occurrence, not row number/title.
        for n, key in enumerate(reversed(self.ids), 4):
            i = self.ids.index(key)
            sheet.append((f"Synthetic report {i//2}", None, None, None, a.formula(n), key))
        self.wb.save(self.issued)
        self.addCleanup(self.wb.close)

    def prepare(self, pilot=10):
        with patch.object(a, "validate_inventory") as verify, patch.object(a, "verify_worker", return_value="c" * 64):
            plan = a.prepare(self.issued, self.root / "fake.sqlite", self.work, self.runner, pilot, "seed", 8192, 1536)
            verify.assert_called_once()
        return plan, a.load_plan(self.work, self.issued)[1]

    @staticmethod
    def answer(vote=1):
        return {"decision": vote, "reason_code": "plausible" if vote else "clearly_out_of_scope", "rationale": "Synthetic reason."}

    def export(self, entries, model, digest, path, partial=False, bad=False):
        rows = []
        for i, key in enumerate(entries):
            pending = partial and i >= 10
            rows.append({"id": key, "state": "pending" if pending else "done", "model": model, "digest": digest,
                         "seconds": None if pending else 10 + i, "result": None if pending else self.answer(i % 2)})
        if bad:
            rows[0]["result"] = self.answer(True)
        path.write_text("".join(a.canonical(r) + "\n" for r in rows), encoding="utf-8")
        return rows

    def fake_job(self, plan, entries):
        job = self.root / "job"
        job.mkdir()
        (job / "worker.lock").write_bytes(b"0")
        exported = self.root / "inkling.jsonl"
        raw = []
        with closing(sqlite3.connect(job / "job.sqlite3")) as db, db:
            db.executescript("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE items(id TEXT PRIMARY KEY,source TEXT,image BLOB,state TEXT,result TEXT,error TEXT,seconds REAL,metrics TEXT,attempts INTEGER);")
            db.executemany("INSERT INTO meta VALUES (?,?)", [("config", a.canonical({"model": a.MODEL, "prompt": a.PROMPT,
                "context": plan["context"], "output_tokens": plan["output_tokens"], "json": True})), ("digest", "d" * 64)])
            for i, (key, row) in enumerate(entries.items()):
                result = self.answer(i % 2)
                db.execute("INSERT INTO items VALUES (?,?,?,?,?,?,?,?,?)", (key, row["text"], None, "done", a.canonical(result), None, 12.0, "{}", 1))
                raw.append({"id": key, "state": "done", "result": result, "error": None, "seconds": 12.0, "metrics": {}, "attempts": 1, "model": a.MODEL, "digest": "d" * 64})
        exported.write_text("".join(a.canonical(r) + "\n" for r in raw), encoding="utf-8")
        return job, exported

    def seal_other(self, entries, slot=2, partial=False, bad=False):
        path, receipt = self.root / f"model{slot}.jsonl", self.root / f"model{slot}.receipt.json"
        model, revision = f"Synthetic model {slot}", f"revision-{slot}"
        self.export(entries, model, revision, path, partial, bad)
        report = a.seal(self.work, self.issued, path, receipt, slot, model, revision, f"run-{slot}", external_attested=True, predictions_blinded=True)
        return path, receipt, report

    def test_prepare_and_strata(self):
        plan, entries = self.prepare()
        self.assertEqual(plan["count"], 16)
        self.assertEqual(len(set(tuple(plan["strata"][k]) for k in list(entries)[:10])), 8)
        self.assertEqual(set(entries), set(self.ids))
        self.assertEqual(set(json.loads(next(iter(entries.values()))["text"])), {"title", "year", "abstract_or_indexed_text"})
        _, _, records, _ = a.snapshot(self.issued)
        self.assertEqual(list(entries), a.pilot_order(dict(reversed(list(records.items()))), 10, "seed"))
        with self.assertRaises(a.Invalid):
            a.pilot_order(records, 7, "seed")

    def test_reject_duplicate_occurrence(self):
        self.wb["Review"]["K3"] = self.ids[0]
        self.wb.save(self.issued)
        with self.assertRaises(a.Invalid):
            a.snapshot(self.issued)

    def test_reject_human_vote(self):
        self.wb["Review"]["A2"] = 1
        self.wb.save(self.issued)
        with self.assertRaises(a.Invalid):
            a.snapshot(self.issued)

    def test_reject_ai_vote_and_formula(self):
        sheet = self.wb["AI comparison"]
        sheet["B4"] = 1
        self.wb.save(self.issued)
        with self.assertRaises(a.Invalid):
            a.snapshot(self.issued)
        sheet["B4"] = None
        sheet["E4"] = "=1"
        self.wb.save(self.issued)
        with self.assertRaises(a.Invalid):
            a.snapshot(self.issued)

    def test_issued_drift(self):
        self.prepare()
        self.wb["Review"]["D2"] = "Edited evidence"
        self.wb.save(self.issued)
        with self.assertRaises(a.Invalid):
            a.load_plan(self.work, self.issued)

    def test_manifest_drift(self):
        self.prepare()
        with (self.work / "records.jsonl").open("a") as f:
            f.write("{}\n")
        with self.assertRaises(a.Invalid):
            a.load_plan(self.work, self.issued)

    def test_context_guard(self):
        with patch.object(a, "validate_inventory"), patch.object(a, "verify_worker", return_value="c" * 64):
            with self.assertRaises(a.Invalid):
                a.prepare(self.issued, self.root / "fake.sqlite", self.work, self.runner, 10, "seed", 3000, 1536)
        self.assertFalse(self.work.exists())

    def test_strict_decision_schema(self):
        self.assertEqual(a.decision(self.answer(1)), 1)
        self.assertEqual(a.decision(self.answer(0)), 0)
        for item in (self.answer(True), self.answer(1.0), {**self.answer(), "extra": 1},
                     {**self.answer(), "reason_code": []}, {**self.answer(), "reason_code": "clearly_out_of_scope"},
                     {**self.answer(), "rationale": " "}, {**self.answer(), "rationale": "x" * 401}):
            self.assertIsNone(a.decision(item))

    def test_inkling_checkpoint_and_tampering(self):
        plan, entries = self.prepare()
        job, path = self.fake_job(plan, entries)
        with patch.object(a, "verify_worker", return_value="c" * 64):
            self.assertEqual(a.verify_inkling_job(job, self.runner, plan, entries, path), "d" * 64)
            with closing(sqlite3.connect(job / "job.sqlite3")) as db, db:
                db.execute("UPDATE items SET source='different' WHERE id=?", (next(iter(entries)),))
            with self.assertRaises(a.Invalid):
                a.verify_inkling_job(job, self.runner, plan, entries, path)

    def test_all_three_import_preserves_votes_and_formula(self):
        plan, entries = self.prepare()
        job, path = self.fake_job(plan, entries)
        receipt = self.root / "inkling.receipt.json"
        with patch.object(a, "verify_worker", return_value="c" * 64):
            a.seal(self.work, self.issued, path, receipt, 1, a.MODEL, None, "run-1", job=job, runner=self.runner, predictions_blinded=True)
        p2, r2, _ = self.seal_other(entries, 2)
        p3, r3, _ = self.seal_other(entries, 3)
        out = self.root / "coordinator.xlsx"
        original_hash = a.file_sha(self.issued)
        report = a.import_models(self.work, self.issued, out, [(path, receipt), (p2, r2), (p3, r3)], human_locked=True)
        self.assertEqual(report["majority_ready"], 16)
        self.assertEqual(a.file_sha(self.issued), original_hash)
        with closing(load_workbook(out, data_only=False)) as wb:
            self.assertTrue(all(r[0].value is None for r in wb["Review"].iter_rows(min_row=2)))
            expected = {k: i % 2 for i, k in enumerate(entries)}
            for row in wb["AI comparison"].iter_rows(min_row=4):
                self.assertEqual([c.value for c in row[1:4]], [expected[row[5].value]] * 3)
                self.assertEqual(row[4].value, a.formula(row[4].row))
        with self.assertRaises(FileExistsError):
            a.import_models(self.work, self.issued, out, [(p2, r2)], human_locked=True)

    def test_partial_invalid_pending_and_blinding(self):
        _, entries = self.prepare()
        path, receipt, report = self.seal_other(entries, partial=True, bad=True)
        self.assertEqual(report["valid"], 9)
        self.assertEqual(report["invalid_done"], 1)
        out = self.root / "out.xlsx"
        with self.assertRaises(a.Invalid):
            a.import_models(self.work, self.issued, out, [(path, receipt)], human_locked=False, allow_partial=True)
        with self.assertRaises(a.Invalid):
            a.import_models(self.work, self.issued, out, [(path, receipt)], human_locked=True)
        report = a.import_models(self.work, self.issued, out, [(path, receipt)], human_locked=True, allow_partial=True)
        self.assertEqual(report["counts"], {2: 9})
        self.assertEqual(report["majority_ready"], 0)
        self.assertFalse((self.root / "out2.xlsx").exists())

    def test_result_and_receipt_drift(self):
        _, entries = self.prepare()
        path, receipt, _ = self.seal_other(entries)
        path.write_bytes(path.read_bytes() + b"\n")
        with self.assertRaises(a.Invalid):
            a.import_models(self.work, self.issued, self.root / "out.xlsx", [(path, receipt)], human_locked=True)

    def test_missing_extra_duplicate_or_mixed_result_identity(self):
        _, entries = self.prepare()
        path = self.root / "export.jsonl"
        records = self.export(entries, "synthetic", "v1", path)
        for bad in (records[:-1], records + [records[0]], [{**records[0], "id": "foreign"}, *records[1:]],
                    [{**records[0], "digest": "v2"}, *records[1:]]):
            path.write_text("".join(a.canonical(r) + "\n" for r in bad), encoding="utf-8")
            with self.assertRaises(a.Invalid):
                a.validate_results(path, entries, "synthetic", "v1")

    def test_duplicate_json_fields(self):
        with self.assertRaises(a.Invalid):
            a.parse('{"decision":0,"decision":1}')

    def test_pilot_estimate(self):
        plan, entries = self.prepare()
        path = self.root / "export.jsonl"
        self.export(entries, "synthetic", "v1", path, partial=True)
        rows, votes, invalid = a.validate_results(path, entries, "synthetic", "v1")
        report = a.estimate(plan, entries, rows, votes)
        self.assertEqual(invalid, 0)
        self.assertGreater(report["remaining_hours"], 0)
        self.assertGreaterEqual(report["p90_scenario_hours"], report["remaining_hours"])
        group = tuple(plan["strata"][next(iter(entries))])
        for key in entries:
            if tuple(plan["strata"][key]) == group:
                votes[key] = None
        self.assertIsNone(a.estimate(plan, entries, rows, votes)["remaining_hours"])

    def test_model_attestation_required(self):
        _, entries = self.prepare()
        path = self.root / "export.jsonl"
        self.export(entries, "synthetic", "v1", path)
        with self.assertRaises(a.Invalid):
            a.seal(self.work, self.issued, path, self.root / "receipt.json", 2, "synthetic", "v1", "run", predictions_blinded=True)

    def test_blinded_attestation_required(self):
        _, entries = self.prepare()
        path = self.root / "export.jsonl"
        self.export(entries, "synthetic", "v1", path)
        with self.assertRaises(a.Invalid):
            a.seal(self.work, self.issued, path, self.root / "receipt.json", 2, "synthetic", "v1", "run", external_attested=True)

    def test_unicode_separator_jsonl(self):
        path = self.root / "unicode.jsonl"
        path.write_text(a.canonical({"id": "a", "text": "A\u2028B\u0085C"}) + "\n", encoding="utf-8")
        self.assertEqual(a.jsonl(path)[0]["text"], "A\u2028B\u0085C")

    def test_full_size_synthetic_pilot(self):
        records = {f"synthetic-{n}": {"id": f"synthetic-{n}", "stratum": ["formal" if n < 2842 else "supplementary", ("missing", "short", "medium", "long")[n % 4]]} for n in range(2872)}
        order = a.pilot_order(records, 60, "fixed")
        self.assertEqual(len(order), 2872)
        self.assertEqual(len(set(order)), 2872)
        self.assertEqual(len({tuple(records[k]["stratum"]) for k in order[:60]}), 8)
        self.assertEqual(order, a.pilot_order(records, 60, "fixed"))

    def test_pending_with_stale_vote_rejected(self):
        _, entries = self.prepare()
        path = self.root / "results.jsonl"
        rows = self.export(entries, "model", "revision", path, partial=True)
        rows[-1]["result"] = self.answer(0)
        path.write_text("".join(a.canonical(r) + "\n" for r in rows), encoding="utf-8")
        with self.assertRaises(a.Invalid):
            a.validate_results(path, entries, "model", "revision")

    def test_unaudited_worker_rejected(self):
        with self.assertRaises(a.Invalid):
            a.verify_worker(self.runner)


if __name__ == "__main__":
    unittest.main()
