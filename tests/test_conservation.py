import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('prepare_conservation', ROOT / 'scripts/prepare_conservation.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ConservationTests(unittest.TestCase):
    def test_reference_gap_mapping_and_missing_or_ambiguous_values(self):
        with tempfile.TemporaryDirectory() as tmp:
            fasta = Path(tmp) / 'test.fa'
            fasta.write_text('>human\nA-CDE\n>one\nATC-X\n>two\nA-C--\n>three\nG-C--\n')
            data = module.build(fasta, 'human', ['one', 'two', 'three'], 'ACDE')
        self.assertEqual([(r['reference'], r['matches'], r['observed'], r['gaps'], r['ambiguous'], r['score']) for r in data['positions']], [
            ('A', 2, 3, 0, 0, 2/3), ('C', 3, 3, 0, 0, 1.0),
            ('D', 0, 0, 3, 0, None), ('E', 0, 0, 2, 1, None)])

    def test_rejects_mismatch_duplicate_ids_and_unaligned_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            fasta = Path(tmp) / 'test.fa'
            fasta.write_text('>human\nAC\n>one\nAC\n')
            with self.assertRaisesRegex(ValueError, 'does not match'):
                module.build(fasta, 'human', ['one'], 'AD')
            with self.assertRaisesRegex(ValueError, 'unique'):
                module.build(fasta, 'human', ['one', 'one'], 'AC')
            fasta.write_text('>human\nAC\n>human\nAC\n')
            with self.assertRaisesRegex(ValueError, 'Duplicate'):
                module.parse_fasta(fasta)
            fasta.write_text('>human\nAC\n>one\nA\n')
            with self.assertRaisesRegex(ValueError, 'same aligned length'):
                module.parse_fasta(fasta)

    def test_bundled_result_reproduces_and_maps_to_viewer(self):
        expected = json.loads((ROOT / 'viewer/conservation.json').read_text())
        sequence = json.loads((ROOT / 'viewer/variants.json').read_text())['model']['sequence']
        ids = (ROOT / 'analysis/conservation/selected_sequences.txt').read_text().splitlines()
        actual = module.build(ROOT / 'analysis/conservation/readseq-2.cgi', 'P38398_2', ids, sequence)
        self.assertEqual(actual, expected)
        self.assertEqual(len(actual['positions']), 1863)
        for position, matches, observed in [(44, 8, 8), (100, 2, 8), (733, 5, 5), (1863, 4, 6)]:
            row = actual['positions'][position - 1]
            self.assertEqual((row['matches'], row['observed']), (matches, observed))


if __name__ == '__main__':
    unittest.main()
