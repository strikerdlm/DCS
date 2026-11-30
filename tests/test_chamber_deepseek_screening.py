import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import chamber_deepseek_screening as cloud

ADVANCE = {"decision": 1, "reason_code": "uncertain", "rationale": "The setting is unclear."}


class DeepSeekScreeningTest(unittest.TestCase):
    def test_cloud_uses_only_the_exact_public_workbook(self):
        with TemporaryDirectory() as tmp:
            workbook = Path(tmp) / "other.xlsx"
            workbook.write_bytes(b"other")
            with patch.object(cloud.screening, "snapshot") as snapshot:
                with self.assertRaises(cloud.screening.Invalid):
                    cloud.public_records(workbook)
                snapshot.assert_not_called()

    def test_matches_response_ids_and_rejects_ambiguous_votes(self):
        exclusion = {"decision": 0, "reason_code": "clearly_out_of_scope", "rationale": "Diving only."}
        self.assertEqual(cloud.match_choices([dict(exclusion, id=2), dict(ADVANCE, id=1)], 2),
                         [ADVANCE, exclusion])
        for invalid in [True, 2, 0, "1"]:
            self.assertIsNone(cloud.match_choices([dict(ADVANCE, id=invalid)], 1))
        self.assertIsNone(cloud.match_choices([dict(ADVANCE, id=1), dict(ADVANCE, id=1)], 2))
        self.assertIsNone(cloud.match_choices([dict(ADVANCE, id=1, decision=False)], 1))

    def test_invalid_batch_splits_and_checkpoints_valid_records(self):
        records = {key: {"id": key} for key in ("a", "b", "c")}
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "predictions.sqlite"
            db, prior = cloud.checkpoint(path, records, initialize=True)
            self.assertEqual(prior, {})
            with closing(db):
                def classify(batch):
                    return [ADVANCE] if len(batch) == 1 and batch[0]["id"] != "b" else None

                self.assertEqual(cloud.save_batch(db, list(records.values()), classify), 2)
            db, prior = cloud.checkpoint(path, records)
            db.close()
            self.assertEqual(prior, {"a": ADVANCE, "c": ADVANCE})
            with patch.object(cloud, "BATCH_SIZE", 99), self.assertRaises(cloud.screening.Invalid):
                cloud.checkpoint(path, records)


if __name__ == "__main__":
    unittest.main()
