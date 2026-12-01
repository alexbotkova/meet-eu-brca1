import csv
import json
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import prepare_viewer_split as split


class ViewerSplitTests(unittest.TestCase):
    def test_pinned_output_matches_all_assignments(self):
        result = split.prepare()
        self.assertEqual(result, json.loads((ROOT / 'viewer/split.json').read_text()))
        self.assertEqual(Counter(result['positions'].values()),
                         {'train': 383, 'validation': 56, 'test': 58})
        self.assertEqual(result['reference_variants'], 696)

    def test_conflicting_position_is_rejected(self):
        rows = split.read_tsv(split.POLICY)
        first_by_position = {}
        for row in rows:
            pos = row['aa_pos']
            if pos in first_by_position:
                row['set'] = 'test' if first_by_position[pos] != 'test' else 'train'
                break
            first_by_position[pos] = row['set']
        else:
            self.fail('Expected a position with multiple variants')
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'policy.tsv'
            with path.open('w', newline='') as handle:
                writer = csv.DictWriter(handle, fieldnames=rows[0].keys(), delimiter='\t')
                writer.writeheader()
                writer.writerows(rows)
            with self.assertRaisesRegex(ValueError, 'Conflicting assignments'):
                split.prepare(policy=path)

    def test_missing_reference_record_is_rejected(self):
        rows = split.read_tsv(split.POLICY)[:-1]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'policy.tsv'
            with path.open('w', newline='') as handle:
                writer = csv.DictWriter(handle, fieldnames=rows[0].keys(), delimiter='\t')
                writer.writeheader()
                writer.writerows(rows)
            with self.assertRaisesRegex(ValueError, '696'):
                split.prepare(policy=path)


if __name__ == '__main__':
    unittest.main()
