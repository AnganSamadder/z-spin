"""Small cross-entropy search over positive feature weights.

Each round uses common random numbers and new training seeds. No program or
trained model is installed. Output paths must be new. See methods.md.
"""

import argparse
import csv
import json
import math
import os
import pathlib
import random
import statistics
import subprocess
from statistics import fmean

BASE = [68, 15, 4, 3, 1, 1, 4, 3, 24, 13]
HERE = pathlib.Path(__file__).resolve().parent
p = argparse.ArgumentParser()
p.add_argument("dest", type=pathlib.Path)
args = p.parse_args()
d = args.dest
d.mkdir(parents=True, exist_ok=False)
rng = random.Random(0xBA5E17)


def evaluate(weights, seed, n, cap):
    env = {**os.environ, "ZSPIN_WEIGHTS": json.dumps(weights)}
    result = subprocess.check_output(
        [
            "node",
            str(HERE / "beam.cjs"),
            "Survival",
            "surge",
            str(seed),
            str(n),
            str(cap),
            "6",
            "3",
            "fast",
        ],
        env=env,
        text=True,
        timeout=480,
    )
    rows = list(map(json.loads, result.splitlines()))
    assert [r["seed"] for r in rows] == list(range(seed, seed + n))
    assert all(
        r["different"] == r["missing"] == 0
        and r["status"] in ("lock-out", "block-out", "rise-out", "cap")
        for r in rows
    )
    life = sorted(r["locks"] for r in rows)
    # Capped duration plus extra weight on early failures.
    score = 0.75 * fmean(life) + 0.25 * fmean(life[: n // 4])
    return [score, fmean(life), statistics.median(life), sum(r["status"] == "cap" for r in rows)]


def vec(z):
    return [min(10000, round(16 * b * math.exp(max(-4, min(4, t))))) for b, t in zip(BASE, z)]


zero = [0.0] * len(BASE)
mu = zero[:]
sigma = [1.0] * len(BASE)
leaders = []
incumbent = zero
with (d / "optimization.csv").open("w", newline="") as f:
    csvout = csv.writer(f)
    csvout.writerow(
        [
            "stage",
            "candidate",
            "start",
            "n",
            "cap",
            "score",
            "mean",
            "median",
            "completed",
            "holes",
            "holeRows",
            "coverDepth",
            "step",
            "stepSq",
            "sumHeight",
            "peak",
            "riskSq",
            "gray",
            "blockGap",
        ]
    )

    def run(stage, i, z, seed, n, cap):
        w = vec(z)
        stats = evaluate(w, seed, n, cap)
        csvout.writerow([stage, i, seed, n, cap, *stats, *w])
        f.flush()
        return stats[0]

    for gen in range(10):
        samples = [zero, incumbent if gen else mu]
        while len(samples) < 20:
            # Keep the first coefficient as a scale reference.
            z = [0.0] + [rng.gauss(m, s) for m, s in zip(mu[1:], sigma[1:])]
            samples.append([max(-4, min(4, t)) for t in z])
        ranked = [(run(gen, i, z, 70001 + 24 * gen, 24, 500), z) for i, z in enumerate(samples)]
        control = ranked[0][0]
        ranked.sort(key=lambda v: -v[0])
        elite = [z for _, z in ranked[:5]]
        incumbent = elite[0]
        leaders.append(incumbent)
        for j in range(1, len(BASE)):
            col = [z[j] for z in elite]
            mu[j] = 0.3 * mu[j] + 0.7 * fmean(col)
            sigma[j] = max(0.2, 0.3 * sigma[j] + 0.7 * statistics.pstdev(col))
        print("Training round", gen, round(control, 1), "to", round(ranked[0][0], 1), flush=True)
    candidates = {tuple(vec(z)): z for z in [zero, *leaders, mu]}
    best_score = -1
    for i, z in enumerate(candidates.values()):
        score = run("validation", i, z, 80001, 96, 1000)
        if score > best_score:
            best_score = score
            best = vec(z)
        print("Validation", i, round(score, 1), flush=True)
    (d / "chosen.json").write_text(json.dumps(best) + "\n")
    print("Chosen", best)
