"""Require exact game agreement between ordinary and compact move generation."""

import argparse
import csv
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
cases = [
    ("Balanced", "clean", 500, 6, 3),
    ("NineZero", "clean", 500, 6, 3),
    ("Cheese", "dig16", 150, 6, 3),
    ("Survival", "irregular", 1000, 6, 3),
    ("Survival", "irregular", 1000, 12, 6),
    ("Right", "clean", 500, 6, 3),
    ("Center", "clean", 500, 6, 3),
    ("Spin", "clean", 500, 6, 3),
    ("Tempo", "pulse", 350, 12, 5),
    ("Tempo", "storm", 200, 48, 6),
]
timers = {"planning", "paths", "p95", "planMs", "over8", "over16"}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("variants", type=Path)
    p.add_argument("--count", type=int, default=8)
    args = p.parse_args()
    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(
        [
            "profile",
            "scenario",
            "width",
            "depth",
            "seed",
            "locks",
            "status",
            "mismatchedTargets",
            "digest",
        ]
    )
    for profile, scenario, limit, width, depth in cases:
        exp = profile not in ("Balanced", "NineZero", "Cheese")
        command = [
            "node",
            str(HERE / ("beam.cjs" if exp else "replay.cjs")),
            profile,
            scenario,
            "44101",
            str(args.count),
            str(limit),
        ]
        if exp:
            command.extend([str(width), str(depth)])
        outputs = []
        for variant in ["beam", "rapid"]:
            env = {
                k: v for k, v in os.environ.items() if not k.startswith("ZSPIN_") or k == "ZSPIN_ROOT"
            }
            env["ZSPIN_WASM"] = str((args.variants / variant / "wasm").resolve())
            if exp:
                env["ZSPIN_SPIN"] = "preserve"
            text = subprocess.check_output(command, env=env, text=True, timeout=1200)
            outputs.append(
                [
                    {k: v for k, v in json.loads(line).items() if k not in timers}
                    for line in text.splitlines()
                ]
            )
        assert len(outputs[0]) == len(outputs[1]) == args.count
        for a, b in zip(*outputs, strict=True):
            assert a == b, (a, b)
            if exp:
                assert not a["missing"] and not a["different"]
                assert a["status"] in ("rise-out", "block-out", "lock-out", "cap", "dug")
            out.writerow(
                [
                    profile,
                    scenario,
                    width if exp else "",
                    depth if exp else "",
                    a["seed"],
                    a["locks"],
                    a["status"],
                    a["different"],
                    a["digest"],
                ]
            )
        sys.stdout.flush()


if __name__ == "__main__":
    main()
