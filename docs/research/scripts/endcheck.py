"""Long tests of the earlier winner and best other validation vector."""

import argparse
import csv
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from endfit import NAMES, play

HERE = Path(__file__).resolve().parent
LABELS = {"known": "", "uniform": "all", "bag": "bag", "alternate": "bag"}


def weights(source, key):
    first = json.loads((source / "chosen.json").read_text())
    if key != "alternate":
        return first
    with (source / "endfit.csv").open(newline="") as f:
        choices = [
            r
            for r in csv.DictReader(f)
            if r["stage"] == "validation" and [int(r[name]) for name in NAMES] != first
        ]
    best = max(choices, key=lambda r: float(r["score"]))
    return [int(best[name]) for name in NAMES]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("dest", type=Path)
    p.add_argument("--jobs", type=int, default=3)
    p.add_argument("--evidence", type=Path, default=HERE.parent / "evidence")
    args = p.parse_args()
    assert __debug__ and 1 <= args.jobs <= 16
    args.dest.mkdir(parents=True, exist_ok=False)
    jobs = []
    for key, tail in LABELS.items():
        out = args.dest / ("marathon-" + key)
        out.mkdir()
        w = weights(args.evidence, key)
        for seed in range(160001, 160129, 8):
            jobs.append((out / "irregular-Survival.jsonl", (w, seed, 8, 5000, 24, "irregular", tail)))

    def run(job):
        return play(*job[1])[0]

    with ThreadPoolExecutor(args.jobs) as pool:
        for (dest, params), lines in zip(jobs, pool.map(run, jobs), strict=True):
            with dest.open("a") as out:
                out.write(lines)
            if params[1] == 160121:
                assert len(dest.read_text().splitlines()) == 128
                print("Finished", dest.parent.name, flush=True)


if __name__ == "__main__":
    main()
