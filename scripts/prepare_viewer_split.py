#!/usr/bin/env python3
"""Validate the pinned split proposal and prepare its position-only viewer data."""
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / 'results/split_policy.tsv'
REFERENCE = ROOT / 'Data/brca1_clinvar_2026-10-05_reference_labels.tsv'
VIEWER = ROOT / 'viewer/variants.json'
OUTPUT = ROOT / 'viewer/split.json'
COMMIT = '8aa654af391948154051040a62cce6255463a356'
SOURCE_SHA256 = 'e23864f0eacf55651aec3e111cca0413038b2a75d09d257587e56e485615ad5b'
POLICY_SHA256 = '560ce6b369e531aafd35e7d15fbed378fc9767ed37b2ba54f353103ade0a8dfd'


def read_tsv(path):
    with path.open(encoding='utf-8', newline='') as handle:
        return list(csv.DictReader((line for line in handle if not line.startswith('#')), delimiter='\t'))


def prepare(policy=POLICY, reference=REFERENCE, viewer=VIEWER):
    if hashlib.sha256(reference.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError('Frozen reference hash differs from the split proposal')
    rows = read_tsv(policy)
    refs = read_tsv(reference)
    data = json.loads(viewer.read_text(encoding='utf-8'))
    indexed = {r['variation_id']: r for r in data['variants'] if r['project_set'] in ('reference_benign', 'reference_pathogenic')}
    source = {r['variation_id']: r for r in refs}
    if len(rows) != 696 or len(source) != 696 or len(indexed) != 696:
        raise ValueError('Expected 696 unique labelled reference variants')
    seen, positions = set(), {}
    for row in rows:
        ident = row['variation_id']
        if ident in seen or ident not in source or ident not in indexed:
            raise ValueError(f'Duplicate or unknown reference variant: {ident}')
        seen.add(ident)
        pos = int(row['aa_pos'])
        if row['set'] not in ('train', 'validation', 'test'):
            raise ValueError(f'Invalid assignment for {ident}')
        for field in ('aa_ref', 'aa_pos', 'aa_alt'):
            if str(row[field]) != str(source[ident][field]) or str(row[field]) != str(indexed[ident][field]):
                raise ValueError(f'Mismatched {field} for {ident}')
        if pos in positions and positions[pos] != row['set']:
            raise ValueError(f'Conflicting assignments at position {pos}')
        positions[pos] = row['set']
    if seen != set(source) or seen != set(indexed):
        raise ValueError('Assignments do not cover the frozen reference variants')
    if len(positions) != 497:
        raise ValueError('Expected 497 assigned positions')
    if hashlib.sha256(policy.read_bytes()).hexdigest() != POLICY_SHA256:
        raise ValueError('Split proposal differs from the pinned source commit')
    return {'status': 'proposal', 'source_commit': COMMIT,
            'policy_sha256': hashlib.sha256(policy.read_bytes()).hexdigest(),
            'reference_sha256': SOURCE_SHA256, 'reference_variants': len(rows),
            'positions': {str(p): positions[p] for p in sorted(positions)}}


if __name__ == '__main__':
    OUTPUT.write_text(json.dumps(prepare(), indent=2) + '\n', encoding='utf-8')
    print(f'Wrote {OUTPUT.relative_to(ROOT)}')
