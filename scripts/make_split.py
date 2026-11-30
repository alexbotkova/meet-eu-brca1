#!/usr/bin/env python3
"""Position-grouped train / validation / test split of the labelled BRCA1 variants (KAN-5).

Input : Data/brca1_clinvar_2026-10-05_reference_labels.tsv  (frozen, never modified)
Output: results/split_policy.tsv   one row per labelled variant with its assigned set
        results/split_summary.txt  counts per set, region and class, plus the checks

The 4,606 prediction targets are NOT split and NOT touched by this script.

Rules (proposal, pending team approval)
  * Grouping: all labelled variants at the same amino-acid position go to the same set.
    Neighbouring positions are NOT grouped (decision for KAN-10: not handled).
  * Proportions: train / validation / test = 0.70 / 0.15 / 0.15, measured in variants.
  * Balance: every (region, class) cell, e.g. "RING pathogenic" or "disordered benign", should
    follow the proportions as closely as whole positions allow, so each domain is
    represented in every set.
  * Method: positions are placed largest-first into the set where the total deviation from
    the targets grows least, then single positions are moved while that deviation shrinks.
    Fully deterministic for a given seed.
  * Position handling: Every labelled variant must have a usable aa_pos. If a position is missing, non-numeric, or less than 1, split generation fails. Resolve the position mapping before rerunning the split. The frozen reference file currently contains no records with an unusable position.

Run from anywhere:  python3 scripts/make_split.py
Standard library only, like the other scripts and the CI job.
"""
import argparse
import csv
import hashlib
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Data/brca1_clinvar_2026-10-05_reference_labels.tsv"
SETS = ("train", "validation", "test")
DEFAULT_PROPS = (0.70, 0.15, 0.15)
DEFAULT_SEED = 14

PATHOGENIC = {"Pathogenic", "Likely pathogenic", "Pathogenic/Likely pathogenic"}
BENIGN = {"Benign", "Likely benign", "Benign/Likely benign"}

# Approximate UniProt P38398 boundaries, same as Data/README.md. Record the source in PLAN.md.
REGIONS = [(24, 65, "RING"), (1390, 1420, "coiled_coil"), (1642, 1736, "BRCT1"), (1756, 1855, "BRCT2")]
REGION_NAMES = [name for _, _, name in REGIONS] + ["disordered"]
#REGIONS = [(0, 110, "RING"), (1390, 1420, "coiled_coil"), (110, 1640, "disordered"), (1640, 1863, "BRCT")]
#REGION_NAMES = [name for _, _, name in REGIONS]

def region_of(pos):
    for lo, hi, name in REGIONS:
        if lo <= pos <= hi:
            return name
    return "disordered"


def load_labelled(path=SOURCE):
    with open(path, encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader((l for l in handle if not l.startswith("#")), delimiter="\t"))
    ids = set()
    out = []
    for r in rows:
        variation_id, cls = r["variation_id"], r["germline_classification"]
        if not variation_id or variation_id in ids:
            raise ValueError(f"Missing or duplicate variation_id: {variation_id!r}")
        ids.add(variation_id)
        if cls not in PATHOGENIC | BENIGN:
            raise ValueError(f"Unexpected classification for {variation_id}: {cls!r}")
        pos = int(r["aa_pos"])
        if pos < 1 or not r["aa_ref"] or not r["aa_alt"]:
            raise ValueError(f"Invalid position or amino acid for {variation_id}")
        out.append({"variation_id": variation_id, "aa_ref": r["aa_ref"], "aa_pos": pos,
                    "aa_alt": r["aa_alt"], "label": int(cls in PATHOGENIC),  # 1 = pathogenic side
                    "germline_classification": cls, "region": region_of(pos)})
    return out

# Assign whole positions to sets, trying to match the target proportions per (region, class).  Deterministic for a given seed.
def assign(rows, props=DEFAULT_PROPS, seed=DEFAULT_SEED):
    """Return {aa_pos: set_name}. Whole positions are assigned, never single variants."""
    prop = dict(zip(SETS, props)) #e.g. {"train": 0.7, "validation": 0.15, "test": 0.15}
    labels_by_pos = defaultdict(Counter) #e.g. {30: Counter({1: 2, 0: 1})} for 3 variants at position 30, 2 pathogenic and 1 benign
    regions_by_pos = {} #e.g. {30: "RING"}
    for r in rows:
        pos = r["aa_pos"]
        regions_by_pos.setdefault(pos, r["region"])
        labels_by_pos[pos][r["label"]] += 1
    # Creating a "cell" for each (region by position, class) combination, counting how many variants of each class are at that position.  Then we can try to assign positions to sets while keeping the total counts in each cell close to the target proportions.
    cells = {
        pos: Counter({
            (regions_by_pos[pos], label): count
            for label, count in labels.items()
        })
        for pos, labels in labels_by_pos.items()
    }
    total = Counter()
    for c in cells.values():
        total.update(c)
    target = {s: {cell: prop[s] * n for cell, n in total.items()} for s in SETS}
    # directory of what we have so far, to compare against the target proportions
    got = {s: Counter() for s in SETS}

    # The loss function measures how far we are from the target proportions for a given set.  We want to minimize this loss when assigning positions to sets.
    def loss(s, counts):
        return sum(((counts[cell] - target[s][cell]) / max(target[s][cell], 1.0)) ** 2
                   for cell in target[s])

    rng = random.Random(seed)
    order = sorted(cells)  # fixed order, then a seeded shuffle only decides ties
    rng.shuffle(order)
    order.sort(key=lambda pos: sum(cells[pos].values()), reverse=True)

    assignment = {}
    for pos in order:
        candidates = list(SETS)
        rng.shuffle(candidates)

        # The increase function measures how much the loss would increase if we assigned this position to a given set.  We choose the set that increases the loss the least.
        def increase(s):
            new = got[s] + cells[pos]
            return loss(s, new) - loss(s, got[s])
        chosen = min(candidates, key=increase)
        assignment[pos] = chosen
        got[chosen].update(cells[pos])

    # After the initial assignment, we can try to improve it by moving positions between sets if that reduces the overall loss.  We keep doing this until no further improvements can be made.
    def move_gain(pos, new):
        old = assignment[pos]
        after_old = got[old] - cells[pos]
        after_new = got[new] + cells[pos]
        return (loss(old, after_old) + loss(new, after_new)
                - loss(old, got[old]) - loss(new, got[new]))

    # Try to improve the assignment by moving positions between sets.
    best = min(((move_gain(pos, s), pos, s) for pos in sorted(cells) for s in SETS
                        if s != assignment[pos]), default=None)
    while best is not None and best[0] < -1e-12:
        _, pos, new = best
        old = assignment[pos]
        got[old] = got[old] - cells[pos]
        got[new] = got[new] + cells[pos]
        assignment[pos] = new
        best = min(((move_gain(pos, s), pos, s) for pos in sorted(cells) for s in SETS
                            if s != assignment[pos]), default=None)
    return assignment


def check(rows, assignment):
    """Hard checks required by KAN-5. Returns a list of problems (empty = OK)."""
    problems = []
    if len({r["variation_id"] for r in rows}) != len(rows):
        problems.append("a variation_id appears more than once")
    if {r["aa_pos"] for r in rows} != set(assignment):
        problems.append("not every position has exactly one assignment")
    if any(s not in SETS for s in assignment.values()):
        problems.append("an assignment is not train / validation / test")
    return problems


# Summarise the split by set, region and class.  Returns a string suitable for writing to a text file.
def summarise(rows, assignment):
    lines = []
    for s in SETS:
        d = [r for r in rows if assignment[r["aa_pos"]] == s]
        n_path = sum(r["label"] for r in d)
        lines.append(f"{s:10s} variants={len(d):4d} ({len(d)/len(rows):5.1%})  "
                     f"positions={len({r['aa_pos'] for r in d}):4d}  "
                     f"pathogenic={n_path:3d} ({n_path/max(len(d), 1):5.1%})  "
                     f"benign={len(d)-n_path:3d}")
    lines.append("\nvariants per region and set (pathogenic / benign):")
    lines.append(f"{'region':12s}" + "".join(f"{s:>14s}" for s in SETS) + f"{'total':>14s}")
    for region in REGION_NAMES:
        cells = []
        for s in SETS:
            d = [r for r in rows if r["region"] == region and assignment[r["aa_pos"]] == s]
            p = sum(r["label"] for r in d)
            cells.append(f"{p:3d} / {len(d)-p:<3d}")
        d = [r for r in rows if r["region"] == region]
        p = sum(r["label"] for r in d)
        cells.append(f"{p:3d} / {len(d)-p:<3d}")
        lines.append(f"{region:12s}" + "".join(f"{c:>14s}" for c in cells))
    return "\n".join(lines)

# Write the split-policy TSV file, including a header with metadata and the assignment of each variant to a set.  The output is sorted by position and variation_id for reproducibility.
def write_split(rows, assignment, source, out_path, seed, props):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(Path(source).read_bytes()).hexdigest()
    cols = ["variation_id", "aa_ref", "aa_pos", "aa_alt", "label", "germline_classification", "region", "set"]
    with open(out_path, "w", encoding="utf-8", newline="") as handle:
        handle.write("# Status: proposal pending team approval; not pre-registered.\n")
        handle.write(f"# Input: {Path(source).name}  SHA-256: {digest}\n")
        handle.write("# Protein reference: NP_009225.1; transcript: NM_007294.4. label: 1 = pathogenic side.\n")
        handle.write("# Grouping: all labelled variants at the same aa_pos stay together; neighbours not grouped.\n")
        handle.write(f"# Proportions (variants) train/validation/test = {props[0]}/{props[1]}/{props[2]}; "
                     f"balanced per region and class; seed={seed}; see scripts/make_split.py.\n")
        w = csv.DictWriter(handle, fieldnames=cols, delimiter="\t", lineterminator="\n",
                           extrasaction="ignore")
        w.writeheader()
        for r in sorted(rows, key=lambda r: (r["aa_pos"], int(r["variation_id"]))):
            w.writerow(dict(r, set=assignment[r["aa_pos"]]))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", type=Path, default=SOURCE)
    ap.add_argument("--out-dir", type=Path, default=ROOT / "results")
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED)
    ap.add_argument("--props", type=float, nargs=3, default=DEFAULT_PROPS,
                    metavar=("TRAIN", "VALIDATION", "TEST"))
    a = ap.parse_args(argv)
    if abs(sum(a.props) - 1) > 1e-9:
        sys.exit("--props must sum to 1")

    rows = load_labelled(a.input)
    assignment = assign(rows, tuple(a.props), a.seed)
    problems = check(rows, assignment)
    if problems:
        sys.exit("SPLIT CHECK FAILED: " + "; ".join(problems))

    write_split(rows, assignment, a.input, a.out_dir / "split_policy.tsv", a.seed, tuple(a.props))
    n_pos = len({r["aa_pos"] for r in rows})
    text = (f"input: {a.input.name} ({len(rows)} variants, {n_pos} positions)\n"
            f"rule: whole positions, balanced per region and class; proportions={tuple(a.props)}; seed={a.seed}\n"
            "checks passed: unique assignment per variant, no position in more than one set\n\n"
            + summarise(rows, assignment) + "\n")
    (a.out_dir / "split_summary.txt").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()