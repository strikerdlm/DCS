"""Offline acceptance fixtures: all digests and inventories are synthetic."""

import copy
import csv
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts.dcs_artifact_preflight import InputError, audit

PDF = "a" * 64
OTHER = "b" * 64
OUT = "c" * 64
CONFIG = "d" * 64
PARSER = {"name": "llamaparse", "version": "1.0", "config_sha256": CONFIG}
REPORT = "doi:10.9876/example"
REPORT2 = "pmid:222"
ALIAS = "legacy-run#1"
CURATION = {
    "aliases": [{"record_key": ALIAS, "report_id": REPORT}],
    "report_titles": {REPORT2: "Second report"},
}
TARGET = {"report_ref": REPORT, "pdf_sha256": PDF}
DRIVE = {
    "access": "available",
    "artifacts": [{"report_ref": ALIAS, "kind": "pdf", "sha256": PDF, "name": "renamed"}],
}
ZOTERO = {
    "access": "available",
    "artifacts": [
        {
            "report_ref": REPORT,
            "kind": "parse",
            "sha256": OUT,
            "receipt_output_sha256": OUT,
            "source_pdf_sha256": PDF,
            "parser": PARSER,
            "path": "/private/renamed.md",
        }
    ],
}


def result(drive=DRIVE, zotero=ZOTERO, target=TARGET):
    return audit(CURATION, [target], PARSER, drive, zotero)["rows"][0]["status"]


class TestArtifactPreflight(unittest.TestCase):
    def test_alias_and_renames_do_not_change_reuse(self):
        self.assertEqual(result(), "pdf_and_parse_reusable")
        drive = copy.deepcopy(DRIVE)
        drive["artifacts"] += [{**drive["artifacts"][0], "name": "other-name"}]
        self.assertEqual(result(drive), "pdf_and_parse_reusable")

    def test_distinguishes_different_pdf_renditions_for_one_doi(self):
        drive = copy.deepcopy(DRIVE)
        drive["artifacts"][0]["sha256"] = OTHER
        self.assertEqual(result(drive), "not_verified")
        drive["artifacts"] += DRIVE["artifacts"]
        self.assertEqual(result(drive), "pdf_and_parse_reusable")

    def test_zotero_only_pdf_cannot_establish_drive_custody(self):
        zotero = {"access": "available", "artifacts": DRIVE["artifacts"] + ZOTERO["artifacts"]}
        alternate = {**DRIVE["artifacts"][0], "sha256": OTHER}
        for drive in (
            None,
            {"access": "unavailable"},
            {"access": "restricted"},
            {"access": "available", "artifacts": []},
            {"access": "available", "artifacts": [alternate]},
        ):
            with self.subTest(drive=drive):
                row = audit(CURATION, [TARGET], PARSER, drive, zotero)["rows"][0]
                self.assertEqual(row["status"], "not_verified")
                self.assertEqual(row["reason"], "expected_pdf_observed_only_in_zotero")
        self.assertEqual(result(DRIVE, zotero), "pdf_and_parse_reusable")
        zotero["artifacts"].append({"report_ref": REPORT2, "kind": "pdf", "sha256": PDF})
        self.assertEqual(result(DRIVE, zotero), "conflict")

    def test_parse_version_config_and_input_must_all_match(self):
        for key, value in (("version", "2.0"), ("config_sha256", OTHER), ("name", "ocr")):
            with self.subTest(key=key):
                zotero = copy.deepcopy(ZOTERO)
                zotero["artifacts"][0]["parser"][key] = value
                self.assertEqual(result(zotero=zotero), "parse_stale")
        zotero = copy.deepcopy(ZOTERO)
        zotero["artifacts"][0]["source_pdf_sha256"] = OTHER
        self.assertEqual(result(zotero=zotero), "parse_stale")

    def test_stale_candidate_cannot_resolve_incomplete_current_candidate(self):
        zotero = copy.deepcopy(ZOTERO)
        zotero["artifacts"][0]["source_pdf_sha256"] = OTHER
        partial = dict(ZOTERO["artifacts"][0], sha256=None)
        zotero["artifacts"].append(partial)
        self.assertEqual(result(zotero=zotero), "pdf_reusable_parse_unverified")

    def test_missing_checksums_and_restricted_or_missing_inventory_are_unknown(self):
        for access in ("restricted", "unavailable"):
            self.assertEqual(result({"access": access}, None), "not_verified")
        self.assertEqual(result(None, None), "not_verified")
        self.assertEqual(result(zotero=None), "pdf_reusable_parse_unverified")
        drive = {
            "access": "available",
            "artifacts": [{"report_ref": ALIAS, "kind": "pdf", "name": "same-looking.pdf"}],
        }
        self.assertEqual(result(drive), "not_verified")
        zotero = copy.deepcopy(ZOTERO)
        del zotero["artifacts"][0]["sha256"]
        self.assertEqual(result(zotero=zotero), "pdf_reusable_parse_unverified")
        target = {"report_ref": REPORT}
        self.assertEqual(result(target=target), "not_verified")

    def test_conflicting_report_or_output_blocks_reuse(self):
        drive = copy.deepcopy(DRIVE)
        drive["artifacts"] += [{"report_ref": REPORT2, "kind": "pdf", "sha256": PDF}]
        self.assertEqual(result(drive), "conflict")
        zotero = copy.deepcopy(ZOTERO)
        zotero["artifacts"] += [
            {**zotero["artifacts"][0], "sha256": OTHER, "receipt_output_sha256": OTHER}
        ]
        self.assertEqual(result(zotero=zotero), "conflict")
        self.assertEqual(
            result(target={"report_ref": "unmapped#1", "pdf_sha256": PDF}), "not_verified"
        )

    def test_parse_requires_receipt_and_independent_output_hash_to_agree(self):
        zotero = copy.deepcopy(ZOTERO)
        del zotero["artifacts"][0]["receipt_output_sha256"]
        self.assertEqual(result(zotero=zotero), "pdf_reusable_parse_unverified")
        zotero["artifacts"][0]["receipt_output_sha256"] = OTHER
        self.assertEqual(result(zotero=zotero), "conflict")

    def test_unresolved_receipt_not_promoted_by_filename_or_hash(self):
        drive = {
            "access": "available",
            "artifacts": [
                {**DRIVE["artifacts"][0], "report_ref": "unmapped#1"},
            ],
        }
        self.assertEqual(result(drive), "not_verified")

    def test_malformed_input_fails_without_leaking_path(self):
        with self.assertRaisesRegex(InputError, "invalid SHA-256"):
            result(target={**TARGET, "pdf_sha256": "/private/dcs.pdf"})
        with self.assertRaisesRegex(InputError, "conflicting curated alias"):
            audit(
                {"aliases": CURATION["aliases"] + [{"record_key": ALIAS, "report_id": REPORT2}]},
                [TARGET],
                PARSER,
            )
        with self.assertRaisesRegex(InputError, "unavailable inventory must not"):
            result({"access": "restricted", "artifacts": DRIVE["artifacts"]})

    def test_repository_curation_loads_without_opening_corpus(self):
        root = Path(__file__).resolve().parents[1]
        path = root / "data/chamber/publication-review/curation.json"
        curation = json.loads(path.read_text(encoding="utf-8"))
        report = "record:synthetic#/private/file"
        curation["report_titles"][report] = "Synthetic fixture"
        row = audit(curation, [{"report_ref": report}], PARSER)["rows"][0]
        self.assertTrue(row["report_id"].startswith("redacted:"))
        self.assertNotIn("/private/", json.dumps(row))

    def test_relative_paths_are_redacted_and_persistent_identifiers_are_readable(self):
        paths = ("exports/private/list.pdf", "report:exports/private/file", "exports/private/b")
        ids = (REPORT, REPORT2, "doi:10.9876/a/b", "hdl:fub188/28100", "utmb:2152.3/7868")
        curation = {"report_titles": dict.fromkeys((*paths, *ids), "Synthetic")}
        targets = [{"report_ref": ref} for ref in (*paths, *ids, paths[0])]
        rows = audit(curation, targets, PARSER)["rows"]
        emitted = {r["target_row"]: r["report_id"] for r in rows}
        for i, path in enumerate(paths, start=1):
            self.assertRegex(emitted[i], r"^redacted:[0-9a-f]{64}$")
            self.assertNotIn(path, json.dumps(rows))
        self.assertEqual(emitted[1], emitted[len(targets)])
        self.assertEqual(len({emitted[i] for i in range(1, len(paths) + 1)}), len(paths))
        for i, ref in enumerate(ids, start=len(paths) + 1):
            self.assertEqual(emitted[i], ref)

    def test_cli_rejects_supplied_null_inventory(self):
        script = Path(__file__).resolve().parents[1] / "scripts/dcs_artifact_preflight.py"
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            (work / "curation").write_text(json.dumps(CURATION), encoding="utf-8")
            (work / "targets").write_text(
                json.dumps({"targets": [TARGET], "parser": PARSER}), encoding="utf-8"
            )
            inventory = work / "private-inventory.json"
            inventory.write_text("null", encoding="utf-8")
            args = [sys.executable, str(script), "--curation", "curation", "--targets", "targets"]
            for source in ("drive", "zotero"):
                with self.subTest(source=source):
                    proc = subprocess.run(
                        [*args, f"--{source}", str(inventory)],
                        cwd=work,
                        capture_output=True,
                        text=True,
                    )
                    self.assertEqual(proc.returncode, 2)
                    self.assertIn("expected an object", proc.stderr)
                    self.assertNotIn(inventory.name, proc.stderr)
                    self.assertEqual(proc.stdout, "")
            proc = subprocess.run(args, cwd=work, capture_output=True, text=True, check=True)
            self.assertEqual(
                json.loads(proc.stdout)["inventory_access"],
                {"drive": "not_supplied", "zotero": "not_supplied"},
            )

    def test_cli_stdout_json_csv_are_deterministic_and_do_not_write(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            files = [
                ("curation", CURATION),
                (
                    "targets",
                    {
                        "targets": [{"report_ref": REPORT2}, {**TARGET, "report_ref": ALIAS}],
                        "parser": PARSER,
                    },
                ),
                ("drive", DRIVE),
                ("zotero", ZOTERO),
            ]
            args = [sys.executable, str(root / "scripts/dcs_artifact_preflight.py")]
            for name, data in files:
                path = work / f"{name}.json"
                path.write_text(json.dumps(data), encoding="utf-8")
                args.extend([f"--{name}", str(path)])
            before = {p.name: p.read_bytes() for p in work.iterdir()}

            def run(*extra):
                return subprocess.run(
                    args + list(extra), cwd=work, check=True, capture_output=True, text=True
                ).stdout

            raw = run()
            self.assertEqual(raw, run())
            self.assertNotIn("/private/", raw)
            output = json.loads(raw)
            self.assertEqual(output["total"], 2)
            self.assertEqual(output["counts"]["pdf_and_parse_reusable"], 1)
            rows = list(csv.DictReader(io.StringIO(run("--format", "csv"))))
            self.assertEqual(
                [row["status"] for row in rows], ["pdf_and_parse_reusable", "not_verified"]
            )
            self.assertEqual({p.name: p.read_bytes() for p in work.iterdir()}, before)


if __name__ == "__main__":
    unittest.main()
