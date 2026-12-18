"""Run the three-factor match experiment. See mechanism-plan.md."""

import argparse
import json
import os
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT = [28, 30, 38, 43, 3, 12, 9, 13, 7, 13, 144, 20, 5, 4]
FACTORS = {
    1: ("event", (0, 1, 2, 13)),
    2: ("safety", (3, 4, 5, 6, 7, 8)),
    4: ("future", (9, 10, 11, 12)),
}
assert sorted(i for _, ix in FACTORS.values() for i in ix) == list(range(len(DEFAULT)))


def environment(mask, fitted):
    assert 0 <= mask <= 7 and len(fitted) == len(DEFAULT)
    coeff = DEFAULT[:]
    for bit, (_, terms) in FACTORS.items():
        if bit & mask:
            for i in terms:
                coeff[i] = fitted[i]
    return {"ZSPIN_TACTICS": json.dumps(coeff), "ZSPIN_SPIN": "preserve", "ZSPIN_FEATURES": "on"}


def run(w, mask, dest, fitted):
    d, n = (5, 256) if w == 12 else (6, 128)
    series = f"mask{mask}-w{w}d{d}"
    path = dest / (series + ".jsonl")
    assert not path.exists()
    env = {**os.environ, **environment(mask, fitted), "ZSPIN_WIDTH": str(w), "ZSPIN_DEPTH": str(d)}
    print("Starting", series, env["ZSPIN_TACTICS"], flush=True)
    cmd = ["node", str(HERE / "matches.cjs"), "Tuned", "Tempo", "spin", "72001", str(n), "350"]
    temp = path.with_suffix(".tmp")
    with temp.open("x") as f:
        subprocess.run(cmd, env=env, stdout=f, timeout=1800, check=True)
    rows = list(map(json.loads, temp.read_text().splitlines()))
    assert [(r["seed"], r["swapped"]) for r in rows] == [
        (seed, side) for seed in range(72001, 72001 + n) for side in (False, True)
    ]
    assert all(r["winner"] in ("Tuned", "Tempo", "draw") for r in rows)
    if mask == 0:
        for x, y in zip(rows[::2], rows[1::2], strict=True):
            assert all(x[side]["digest"] == y[side]["digest"] for side in ("left", "right"))
    print(
        "Finished",
        series,
        "wins",
        sum(r["winner"] == "Tuned" for r in rows),
        "draws",
        sum(r["winner"] == "draw" for r in rows),
        flush=True,
    )
    temp.replace(path)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("dest", type=Path)
    p.add_argument("--weights", type=Path, default=HERE.parent / "evidence" / "tactics.json")
    p.add_argument("--width", type=int, choices=(12, 48))
    args = p.parse_args()
    args.dest.mkdir(exist_ok=True, parents=True)
    fitted = json.loads(args.weights.read_text())
    for w in [args.width] if args.width else [12, 48]:
        for mask in range(8) if w == 12 else (2, 7):
            run(w, mask, args.dest, fitted)


if __name__ == "__main__":
    main()
