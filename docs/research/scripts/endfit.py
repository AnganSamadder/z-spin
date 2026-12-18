"""Fit a field evaluator on irregular arrivals and test transfer to long games.
Use a fresh destination. Ports no model to the live game. See surge-fit-plan.md.
"""

import argparse
import csv
import json
import math
import os
import random
import statistics as st
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT = [68, 15, 4, 3, 1, 1, 4, 3, 24, 13]
NAMES = "holes holeRows coverDepth step stepSq sumHeight peak riskSq gray blockGap".split()
BASE_ENV = {
    k: v
    for k, v in os.environ.items()
    if not k.startswith("ZSPIN_") or k in {"ZSPIN_ROOT", "ZSPIN_WASM"}
}


def play(weights, seed, n, cap, width=12, scenario="irregular", tail="bag"):
    env = {**BASE_ENV, "ZSPIN_TAIL": tail, "ZSPIN_WEIGHTS": json.dumps(weights)}
    cmd = [
        "node",
        str(HERE / "beam.cjs"),
        "Survival",
        scenario,
        str(seed),
        str(n),
        str(cap),
        str(width),
        "6",
        "fast",
    ]
    data = subprocess.check_output(cmd, env=env, text=True, timeout=3600)
    rows = list(map(json.loads, data.splitlines()))
    assert [r["seed"] for r in rows] == list(range(seed, seed + n))
    assert all(
        r["different"] == r["missing"] == 0
        and r["checked"] == r["locks"]
        and r["status"] in ("rise-out", "lock-out", "block-out", "cap")
        for r in rows
    )
    return data, rows


def stats(job):
    w, seed, n, limit = job
    _, rows = play(w, seed, n, limit)
    lives = sorted(r["locks"] for r in rows)
    mean = st.fmean(lives)
    first = st.fmean(lives[: n // 4])
    return (
        0.75 * mean + 0.25 * first,
        mean,
        first,
        st.median(lives),
        sum(r["status"] == "cap" for r in rows),
    )


def train(folder, pool, base):
    def weights(point):
        return [min(10000, max(1, round(a * math.exp(b)))) for a, b in zip(base, point, strict=True)]

    def bounded(point):
        return [min(3.5, max(-3.5, v)) for v in point]

    f = folder / "endfit.csv"
    rng = random.Random(0x5A5A136)
    anchor = [0.0] * 10
    last = [math.log(16 * d / o) for d, o in zip(DEFAULT, base, strict=True)]
    mu = anchor[:]
    spread = [0.0] + [0.65] * 9
    finalists = [anchor]
    with f.open("x", newline="") as out:
        log = csv.writer(out, lineterminator="\n")
        log.writerow(
            [
                "stage",
                "candidate",
                "start",
                "n",
                "cap",
                "score",
                "mean",
                "early",
                "median",
                "completed",
                *NAMES,
            ]
        )

        def compare(stage, points, start, n, cap):
            jobs = [(weights(z), start, n, cap) for z in points]
            scores = []
            for i, res in enumerate(pool.map(stats, jobs)):
                log.writerow([stage, i, start, n, cap, *res, *jobs[i][0]])
                out.flush()
                scores.append(res[0])
            best = sorted(range(len(points)), key=lambda i: -scores[i])
            print(
                stage,
                "prior",
                round(scores[0], 2),
                "top",
                best[0],
                round(scores[best[0]], 2),
                flush=True,
            )
            return [points[k] for k in best]

        for step in range(8):
            samples = [anchor, last]
            for pair in range(7):
                delta = [rng.gauss(0, s) for s in spread]
                for sign in (1, -1):
                    samples.append(bounded([m + sign * z for m, z in zip(mu, delta, strict=True)]))
            elite = compare(step, samples, 130001 + 24 * step, 24, 900)[:4]
            last = elite[0]
            finalists.append(last)
            for j in range(1, 10):
                col = [z[j] for z in elite]
                mu[j] = 0.3 * mu[j] + 0.7 * st.fmean(col)
                spread[j] = max(0.2, 0.3 * spread[j] + 0.7 * st.pstdev(col))
        candidates = {tuple(weights(z)): z for z in [*finalists, mu]}
        top = compare("validation", list(candidates.values()), 140001, 96, 1500)[0]
        result = weights(top)
        (folder / "durable.json").write_text(json.dumps(result) + "\n")
        return result


def test(folder, pool, pairs):
    # Each short job has a disjoint range. Preserve ascending seed order on disk.
    jobs = []
    for suffix, scenario, width, cap in [
        ("long", "irregular", 24, 5000),
        ("wide", "flood", 24, 1000),
        ("narrow", "irregular", 12, 1000),
    ]:
        for key, weights in pairs.items():
            out = folder / ("stress-" + key + "-" + suffix)
            out.mkdir()
            for seed in range(150001, 150129, 8):
                jobs.append(
                    (out / (scenario + "-Survival.jsonl"), (weights, seed, 8, cap, width, scenario))
                )

    def run(job):
        return play(*job[1])[0]

    for (dest, params), lines in zip(jobs, pool.map(run, jobs), strict=True):
        with dest.open("a") as out:
            out.write(lines)
        if params[1] == 150121:
            assert len(dest.read_text().splitlines()) == 128
            print("Finished", dest.parent.name, flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("dest", type=Path)
    p.add_argument("--jobs", type=int, default=3)
    p.add_argument("--evidence", type=Path, default=HERE.parent / "evidence")
    p.add_argument("--test-only", action="store_true", help="Use the archived validation winner")
    args = p.parse_args()
    assert __debug__ and 1 <= args.jobs <= 16
    base = json.loads((args.evidence / "chosen.json").read_text())
    assert base[0] == 1088 and len(base) == 10
    args.dest.mkdir(parents=True, exist_ok=False)
    with ThreadPoolExecutor(args.jobs) as pool:
        top = (
            json.loads((args.evidence / "durable.json").read_text())
            if args.test_only
            else train(args.dest, pool, base)
        )
        print("Frozen", top, flush=True)
        test(args.dest, pool, {"prior": base, "fit": top})


if __name__ == "__main__":
    main()
