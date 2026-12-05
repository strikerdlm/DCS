import csv
import unittest

from model.export_doppler import INPUT, build, crossover_index, newcombe_paired_ci95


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
                keys = {"minute", "both", "firstOnly", "secondOnly",
                        "neither", "denominator", "differencePp"}
                self.assertEqual(set(point), keys | ({"ci95Pp"} if point["minute"] == 120 else set()))
                self.assertEqual(point["denominator"], 20)
                self.assertEqual(sum(point[k] for k in ("both", "firstOnly", "secondOnly", "neither")), 20)
        self.assertEqual(pairs[2]["points"][3], dict(minute=60, both=3, firstOnly=2,
            secondOnly=2, neither=13, denominator=20, differencePp=0))


    def test_newcombe_table_iii_method10(self):
        # Published reference, Table III, rounded to four decimal places.
        for counts, expected in [
            ((36, 12, 2, 0), (0.0569, 0.3404)),
            ((20, 12, 2, 16), (0.0562, 0.3292)),
            ((35, 14, 0, 1), (0.1461, 0.4175)),
            ((0, 30, 0, 0), (0.8395, 1.0000)),
            ((54, 0, 0, 0), (-0.0664, 0.0664)),
            ((27, 0, 0, 27), (-0.0351, 0.0351)),
        ]:
            with self.subTest(counts=counts):
                low, high = newcombe_paired_ci95(*counts, sum(counts))
                for result, published in zip((low, high), expected):
                    self.assertAlmostEqual(result, published, delta=0.000055)
                a, b, c, d = counts
                reversed_ci = newcombe_paired_ci95(a, c, b, d, sum(counts))
                self.assertAlmostEqual(reversed_ci[0], -high, places=13)
                self.assertAlmostEqual(reversed_ci[1], -low, places=13)

    def test_invalid_paired_counts(self):
        for args in [(1, 1, 0, 1, 20), (0, 0, 0, 0, 0),
                     (1, -1, 0, 1, 1), (0.5, 0.5, 0, 0, 1)]:
            with self.subTest(args=args):
                with self.assertRaises(ValueError):
                    newcombe_paired_ci95(*args)
