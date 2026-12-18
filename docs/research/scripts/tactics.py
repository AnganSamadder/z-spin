"""Learn Tempo weights on complete, mirrored matches. See tactics-plan.md."""

import argparse
import csv
import json
import math
import os
import random
import statistics
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
TERMS = "clear wastedT quad holes step above8 above13Sq gray coverGap readyWell slot144 b2b streak discount".split()
DEFAULT = [28, 30, 38, 43, 3, 12, 9, 13, 7, 13, 144, 20, 5, 4]
RNG = 0x45671A


def evaluate(vector, start, count):
    env = dict(
        os.environ,
        ZSPIN_SPIN="preserve",
        ZSPIN_WIDTH="12",
        ZSPIN_DEPTH="5",
        ZSPIN_TACTICS=json.dumps(vector),
    )
    cmd = ["node", str(HERE / "matches.cjs"), "Tuned", "Tempo", "spin", str(start), str(count), "350"]
    result = subprocess.check_output(cmd, text=True, env=env, timeout=900)
    games = list(map(json.loads, result.splitlines()))
    assert [(r["seed"], r["swapped"]) for r in games] == [
        (s, mirror) for s in range(start, start + count) for mirror in (False, True)
    ]
    wins = draws = losses = attacks = locks = 0
    for r in games:
        p = r["right" if r["swapped"] else "left"]
        assert p["profile"] == "Tuned" and r["winner"] in ("Tuned", "draw", "Tempo")
        wins += int(r["winner"] == "Tuned")
        draws += int(r["winner"] == "draw")
        losses += int(r["winner"] == "Tempo")
        locks += p["locks"]
        attacks += p["generated"]
    if vector == DEFAULT:
        assert wins == losses
        for a, b in zip(games[::2], games[1::2], strict=True):
            assert all(a[s]["digest"] == b[s]["digest"] for s in ["left", "right"])
    return [(wins + 0.5 * draws) / len(games), wins, draws, losses, locks, attacks]


def coefficients(values):
    terms = [max(1, min(512, round(b * math.exp(t)))) for b, t in zip(DEFAULT, values, strict=True)]
    terms[-1] = min(15, terms[-1])
    return terms


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    rng = random.Random(RNG)
    zero = [0.0] * len(DEFAULT)
    mean = zero[:]
    std = [0.6] * len(mean)
    leaders = []
    with (args.output / "tactics.csv").open("x", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(
            [
                "stage",
                "candidate",
                "start",
                "pairs",
                "score",
                "wins",
                "draws",
                "losses",
                "locks",
                "generated",
                *TERMS,
            ]
        )

        def run(stage, k, z, start, n):
            v = coefficients(z)
            result = evaluate(v, start, n)
            out.writerow([stage, k, start, n, *result, *v])
            f.flush()
            return result[0]

        for gen in range(8):
            batch = [zero, leaders[-1] if leaders else mean]
            while len(batch) < 16:
                batch.append(
                    [max(-2.6, min(2.6, rng.gauss(m, s))) for m, s in zip(mean, std, strict=True)]
                )
            scores = [(run(gen, i, z, 55001 + gen * 20, 20), z) for i, z in enumerate(batch)]
            scores.sort(key=lambda pair: -pair[0])
            leaders.append(scores[0][1])
            print("Training round", gen, "score", scores[0][0], flush=True)
            for j in range(len(mean)):
                elite = [z[j] for _, z in scores[:4]]
                mean[j] = 0.3 * mean[j] + 0.7 * statistics.fmean(elite)
                std[j] = max(0.15, 0.3 * std[j] + 0.7 * statistics.pstdev(elite))
        contenders = {tuple(coefficients(z)): z for z in [zero, *leaders, mean]}
        high = -1
        for i, z in enumerate(contenders.values()):
            score = run("validation", i, z, 56001, 64)
            if score > high:
                high = score
                best = coefficients(z)
            print("Validation", i, score, flush=True)
        (args.output / "tactics.json").write_text(json.dumps(best) + "\n")
        print("Selected", best, flush=True)


if __name__ == "__main__":
    main()
