#!/usr/bin/env python3
"""Cut the training records into K consecutive-sequence folds for cross-validation (KAN-5).

Input : Data/split_data/dev_split_policy.tsv   (only rows with set == "train" are used)
Output: Data/split_data/train_cv_fold_assignments.tsv  the same rows, column "set" replaced by "fold"
        Data/split_data/train_cv_fold_summary.txt records, positions and class mix per fold

Rules
  * Records are ordered by amino-acid position and cut into K contiguous stretches of the protein.
  * All records at one position are in the same fold.
  * Folds have as equal a number of records as whole positions allow.
Deterministic: there is no randomness, so no seed.

Run:  python3 scripts/split_train_data.py [--n-folds 6]
Standard library only, like the other scripts and the CI job.
"""
import argparse
import csv
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Data/split_data/dev_split_policy.tsv"
OUTPUT = ROOT / "Data/split_data/train_cv_fold_assignments.tsv"
SUMMARY = ROOT / "Data/split_data/train_cv_fold_summary.txt"
DEFAULT_FOLDS = 6


def load_train(path):
    with open(path, encoding="utf-8", newline="") as handle:
        rows = csv.DictReader((l for l in handle if not l.startswith("#")), delimiter="\t")
        return [r for r in rows if r["set"] == "train"]


def assign_folds(rows, k):
    """Return {aa_pos: fold}, folds numbered 1..k.

    Lay the records out along a line in position order. Each position occupies a stretch of
    that line as long as its number of records; it goes to the fold in which the middle of
    its stretch falls. So the cuts land as close to N/k, 2N/k, ... as whole positions allow.
    """
    size = Counter(int(r["aa_pos"]) for r in rows) # number of distinct positions, and how many records at each
    if not 1 <= k <= len(size):
        raise ValueError(f"n_folds must be between 1 and the {len(size)} distinct positions")
    fold_of, seen = {}, 0
    for pos in sorted(size):
        middle = seen + size[pos] / 2
        fold_of[pos] = int(middle * k / len(rows)) + 1
        seen += size[pos]
    return fold_of


def check(rows, fold_of, k):
    """Return a list of problems (empty = OK)."""
    problems = []
    if {int(r["aa_pos"]) for r in rows} != set(fold_of):
        problems.append("a position has no fold")
    if set(fold_of.values()) != set(range(1, k + 1)):
        problems.append("a fold is empty or out of range")
    folds_in_order = [fold_of[p] for p in sorted(fold_of)]
    if folds_in_order != sorted(folds_in_order):
        problems.append("folds are not consecutive stretches of the sequence")
    return problems


def summarise(rows, fold_of, k):
    lines = [f"{len(rows)} training records, {len(fold_of)} positions, {k} folds",
             f"{'fold':>4} {'records':>8} {'positions':>10} {'range':>12} {'pathogenic':>11}"]
    for f in range(1, k + 1):
        d = [r for r in rows if fold_of[int(r["aa_pos"])] == f]
        pos = [int(r["aa_pos"]) for r in d]
        p = sum(int(r["pathogenicity_label"]) for r in d)
        lines.append(f"{f:>4} {len(d):>8} {len(set(pos)):>10} {f'{min(pos)}-{max(pos)}':>12} "
                     f"{f'{p} ({p / len(d):.0%})':>11}")

    # folds x regions: number of records of each region in each fold
    regions = sorted({r["region"] for r in rows})
    counts = Counter((fold_of[int(r["aa_pos"])], r["region"]) for r in rows)
    width = max(len(name) for name in regions) + 2
    lines.append("\nRecords per fold and region:")
    lines.append(f"{'fold':>4}" + "".join(f"{name:>{width}}" for name in regions))
    for f in range(1, k + 1):
        lines.append(f"{f:>4}" + "".join(f"{counts[(f, name)]:>{width}}" for name in regions))
    return "\n".join(lines)


def write_results(rows, fold_of, output, summary_path, text):
    columns = ["fold" if c == "set" else c for c in rows[0]]
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "w", encoding="utf-8", newline="") as handle:
        w = csv.DictWriter(handle, fieldnames=columns, delimiter="\t", lineterminator="\n")
        w.writeheader()
        for r in rows:
            w.writerow({("fold" if c == "set" else c): (fold_of[int(r["aa_pos"])] if c == "set" else v)
                        for c, v in r.items()})
    summary_path.write_text(text + "\n", encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", type=Path, default=SOURCE)
    ap.add_argument("--output", type=Path, default=OUTPUT)
    ap.add_argument("--summary", type=Path, default=SUMMARY)
    ap.add_argument("--n-folds", type=int, default=DEFAULT_FOLDS)
    a = ap.parse_args(argv)

    rows = load_train(a.input)
    fold_of = assign_folds(rows, a.n_folds)
    problems = check(rows, fold_of, a.n_folds)
    if problems:
        raise SystemExit("FOLD CHECK FAILED: " + "; ".join(problems))
    text = summarise(rows, fold_of, a.n_folds)
    write_results(rows, fold_of, a.output, a.summary, text)
    print(text)


if __name__ == "__main__":
    main()