#!/usr/bin/env python3
"""Prepare exploratory reference-identity scores from an aligned FASTA."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AMINO = set('ACDEFGHIKLMNPQRSTVWY')
ALLOWED = AMINO | set('-XBZJUO')


def parse_fasta(path):
    records = {}
    current = None
    for number, line in enumerate(path.read_text(encoding='utf-8').splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if line.startswith('>'):
            header = line[1:].strip()
            if not header:
                raise ValueError(f'Empty FASTA header at line {number}')
            current = header.split()[0]
            if current in records:
                raise ValueError(f'Duplicate FASTA ID: {current}')
            records[current] = {'header': header, 'sequence': ''}
        else:
            if current is None:
                raise ValueError(f'Sequence before FASTA header at line {number}')
            records[current]['sequence'] += ''.join(line.split()).upper()
    if not records or any(not r['sequence'] for r in records.values()):
        raise ValueError('FASTA must contain nonempty sequences')
    if len({len(r['sequence']) for r in records.values()}) != 1:
        raise ValueError('FASTA sequences must have the same aligned length')
    if any(set(r['sequence']) - ALLOWED for r in records.values()):
        raise ValueError('Unexpected alignment character; use amino acid letters and - for gaps')
    return records


def build(alignment, reference_id, selected_ids, reference_sequence):
    records = parse_fasta(alignment)
    if not selected_ids or len(set(selected_ids)) != len(selected_ids):
        raise ValueError('Select at least one unique comparison sequence')
    if reference_id in selected_ids:
        raise ValueError('Reference must not be included among comparison sequences')
    missing = set([reference_id] + selected_ids) - records.keys()
    if missing:
        raise ValueError('FASTA IDs not found: ' + ', '.join(sorted(missing)))
    reference = records[reference_id]['sequence']
    if reference.replace('-', '') != reference_sequence:
        raise ValueError('Ungapped alignment reference does not match the viewer reference sequence')
    comparison = [records[k]['sequence'] for k in selected_ids]
    positions = []
    for column, aa in enumerate(reference):
        if aa == '-':
            continue
        symbols = [s[column] for s in comparison]
        observed = sum(x in AMINO for x in symbols)
        matches = sum(x == aa for x in symbols)
        positions.append({'position': len(positions) + 1, 'reference': aa,
                          'matches': matches, 'observed': observed,
                          'total': len(comparison), 'gaps': symbols.count('-'),
                          'ambiguous': sum(x not in AMINO and x != '-' for x in symbols),
                          'score': matches / observed if observed else None})
    return {'method': 'unweighted fraction matching human reference among observed standard amino acids',
            'alignment_sha256': hashlib.sha256(alignment.read_bytes()).hexdigest(),
            'reference_id': reference_id,
            'sequences': [records[k]['header'] for k in selected_ids],
            'positions': positions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--alignment', required=True, type=Path, help='Aligned protein FASTA')
    parser.add_argument('--reference', required=True, help='Human reference FASTA ID (first header word)')
    parser.add_argument('--sequences', required=True, type=Path, help='Text file with one comparison FASTA ID per line')
    parser.add_argument('--viewer-data', type=Path, default=ROOT / 'viewer/variants.json')
    parser.add_argument('--output', type=Path, default=ROOT / 'viewer/conservation.json')
    args = parser.parse_args()
    try:
        ids = [line.strip() for line in args.sequences.read_text().splitlines() if line.strip() and not line.lstrip().startswith('#')]
        reference = json.loads(args.viewer_data.read_text())['model']['sequence']
        result = build(args.alignment, args.reference, ids, reference)
        args.output.write_text(json.dumps(result, indent=2) + '\n')
    except (ValueError, KeyError, OSError) as exc:
        parser.error(str(exc))
    print(f"Wrote {len(result['positions'])} positions from {len(ids)} comparison sequences to {args.output}")


if __name__ == '__main__':
    main()
