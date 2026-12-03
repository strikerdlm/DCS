import csv
import unittest

from model.export_doppler import INPUT, build, crossover_index


class PairedDopplerExportTests(unittest.TestCase):
    def setUp(self):
        with INPUT.open(encoding="utf8", newline="") as f:
            self.visits = [r for r in csv.DictReader(f) if r["completed_crossover"] == "1"]

    def test_mismatched_participant_keys_fail_even_with_twenty_in_each_arm(self):
        bad = [dict(r) for r in self.visits]
        next(r for r in bad if r["condition_as_reported"] == "B")["source_subject_number"] = "999"
        with self.assertRaisesRegex(ValueError, "same participants"):
            crossover_index(bad)

    def test_duplicate_participant_visit_fails(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            crossover_index([*self.visits, dict(self.visits[0])])

    def test_export_has_twenty_complete_pairs_and_no_participant_ids(self):
        pairs = build()["pairedComparisons"]
        self.assertEqual([p["restMin"] for p in pairs], [[0, 120], [0, 60], [60, 120]])
        for p in pairs:
            self.assertEqual(set(p), {"restMin", "points"})
            self.assertEqual(len(p["points"]), 8)
            for point in p["points"]:
                self.assertEqual(set(point), {"minute", "both", "firstOnly", "secondOnly",
                                               "neither", "denominator", "differencePp"})
                self.assertEqual(point["denominator"], 20)
                self.assertEqual(sum(point[k] for k in ("both", "firstOnly", "secondOnly", "neither")), 20)
        self.assertEqual(pairs[2]["points"][3], dict(minute=60, both=3, firstOnly=2,
            secondOnly=2, neither=13, denominator=20, differencePp=0))
