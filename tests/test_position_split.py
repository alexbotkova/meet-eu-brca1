import csv
import sys
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import separate_dev  # noqa: E402


def read_commented_tsv(path):
    with open(path, newline="", encoding="utf-8") as handle:
        return list(csv.DictReader((l for l in handle if not l.startswith("#")), delimiter="\t"))


class SplitLogicTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = separate_dev.load_labelled()
        cls.assignment = separate_dev.assign(cls.rows)

    def test_input_is_the_frozen_reference_file(self):
        self.assertEqual(len(self.rows), 696)
        self.assertEqual(sum(r["pathogenicity_label"] for r in self.rows), 232)

    def test_every_position_has_exactly_one_set(self):
        self.assertEqual(separate_dev.check(self.rows, self.assignment), [])
        self.assertEqual(set(self.assignment), {r["aa_pos"] for r in self.rows})

    def test_proportions_are_close_to_target(self):
        for s, share in zip(separate_dev.SETS, separate_dev.DEFAULT_PROPS):
            n = sum(self.assignment[r["aa_pos"]] == s for r in self.rows)
            self.assertAlmostEqual(n / len(self.rows), share, delta=0.03, msg=s)

    def test_large_domains_are_represented_in_every_set(self):
        for region in ("RING", "BRCT1", "BRCT2", "other"):
            for s in separate_dev.SETS:
                n = sum(r["region"] == region and self.assignment[r["aa_pos"]] == s
                        for r in self.rows)
                self.assertGreater(n, 0, f"{region} missing from {s}")

    def test_same_seed_is_reproducible_and_seed_matters(self):
        again = separate_dev.assign(self.rows)
        other = separate_dev.assign(self.rows, seed=1)
        self.assertEqual(self.assignment, again)
        self.assertNotEqual(self.assignment, other)

    def test_check_detects_missing_and_invalid_assignments(self):
        broken = dict(self.assignment)
        broken.pop(next(iter(broken)))
        self.assertTrue(separate_dev.check(self.rows, broken))
        broken = dict(self.assignment)
        broken[next(iter(broken))] = "holdout"
        self.assertTrue(separate_dev.check(self.rows, broken))


class CommittedSplitFileTests(unittest.TestCase):
    """Run only once Data/split_data/dev_split_policy.tsv has been committed."""

    path = ROOT / "Data/split_data/dev_split_policy.tsv"

    @unittest.skipUnless(path.exists(), "dev_split_policy.tsv not generated yet")
    def test_committed_file_matches_frozen_input_and_rules(self):
        rows = read_commented_tsv(self.path)
        self.assertEqual({int(r["pathogenicity_label"]) for r in rows}, {1, 0})
        source_ids = {r["variation_id"] for r in separate_dev.load_labelled()}
        self.assertEqual({r["variation_id"] for r in rows}, source_ids)
        self.assertEqual(len(rows), len(source_ids))
        sets_per_pos = defaultdict(set)
        for r in rows:
            sets_per_pos[r["aa_pos"]].add(r["set"])
        self.assertTrue(all(len(s) == 1 for s in sets_per_pos.values()))
        self.assertTrue({r["set"] for r in rows} <= set(separate_dev.SETS))


if __name__ == "__main__":
    unittest.main()