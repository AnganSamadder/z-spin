"""Launch one Node process per profile+scenario with a bounded worker count."""

import argparse
import concurrent.futures
import json
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
LIMITS = {"clean": 500, "dig10": 150, "dig16": 150, "pulse": 350, "storm": 200}
BASE_SCENARIOS = list(LIMITS)
LIMITS.update(dict(surge=1000, flood=1000, aligned=1000, irregular=1000))
PROFILES = ["Balanced", "Aggressive", "Defensive", "NineZero", "Cheese", "RustCheese"]
EXPERIMENTS = ["Survival", "Right", "Center", "Spin", "Tempo", "Shield", "Vote", "Blend", "Tuned"]
p = argparse.ArgumentParser()
p.add_argument("dest", type=pathlib.Path)
p.add_argument("--start", type=int, default=101)
p.add_argument("--count", type=int, default=256)
p.add_argument("--workers", type=int, default=3)
p.add_argument(
    "--profiles", nargs="+", choices=PROFILES + ["Adaptive90"] + EXPERIMENTS, default=PROFILES
)
p.add_argument("--scenarios", nargs="+", choices=LIMITS, default=BASE_SCENARIOS)
p.add_argument("--width", type=int, default=6)
p.add_argument("--depth", type=int, default=3)
p.add_argument("--full-root", action="store_true")
p.add_argument("--blind", action="store_true", help="Hide garbage identity from the research policy")
p.add_argument("--limit", type=int, help="Override the lock cap for all requested scenarios")
args = p.parse_args()
args.dest.mkdir(parents=True, exist_ok=True)


def run(pair):
    profile, scenario = pair
    dest = args.dest / f"{scenario}-{profile}.jsonl"
    cmd = [
        "node",
        str(HERE / "replay.cjs"),
        profile,
        scenario,
        str(args.start),
        str(args.count),
        str(args.limit or LIMITS[scenario]),
    ]
    if profile in EXPERIMENTS:
        cmd[1] = str(HERE / "beam.cjs")
        cmd += [
            str(args.width),
            str(args.depth),
            "full" if args.full_root else "fast",
            "",
            "blind" if args.blind else "visible",
        ]
    if dest.exists():
        raise FileExistsError(str(dest))
    with dest.with_suffix(".tmp").open("w") as f:
        subprocess.run(cmd, stdout=f, check=True, timeout=5400)
    rows = [json.loads(s) for s in dest.with_suffix(".tmp").read_text().splitlines()]
    assert [r["seed"] for r in rows] == list(range(args.start, args.start + args.count))
    assert all(
        r["checked"] + r["missing"] == r["locks"]
        and r["profile"] == profile
        and r["scenario"] == scenario
        for r in rows
    )
    dest.with_suffix(".tmp").replace(dest)
    print(profile, scenario, len(rows), sum(r["locks"] for r in rows), "locks", flush=True)


with concurrent.futures.ThreadPoolExecutor(args.workers) as ex:
    jobs = [ex.submit(run, (profile, sc)) for sc in args.scenarios for profile in args.profiles]
    failed = 0
    for job in concurrent.futures.as_completed(jobs):
        try:
            job.result()
        except Exception as e:
            print(e, file=sys.stderr)
            failed += 1
    if failed:
        sys.exit(1)
