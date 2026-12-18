"""Replay a selection of the archived local trials and compare deterministic outcomes.

Examples from the research directory, with ZSPIN_ROOT pointing at a built copy:
  python3 -B scripts/repeat.py "$B" confirmation beam Survival pulse --count 3
  python3 -B scripts/repeat.py "$B" extension transfer-both Survival irregular
  python3 -B scripts/repeat.py "$B" voting Vote-Tempo-w48d6
A case is either a three-part solo key or one match series. Omitting the key
samples all local cases in a phase. External opponents require separate builds.
"""

import argparse
import csv
import gzip
import json
import os
import subprocess
from pathlib import Path

from endcheck import LABELS, weights

from mechanism import environment

HERE = Path(__file__).resolve().parent
SOLO = {"discovery", "confirmation", "extension"}
REFERENCES = {"CC1", "CC2", "Clys", "Lemon", "Sold"}
TIMER = {"planMs", "over8", "over16", "p95", "paths", "planning"}


def schema(row, kind):
    return tuple(row[k] for k in (["variant", "profile", "scenario"] if kind == "solo" else ["series"]))


def cases(args):
    solo = args.phase in SOLO
    kind = "solo" if solo else "matches"
    source = args.evidence / ("trials.csv.gz" if solo else "matches.csv.gz")
    groups = {}
    with gzip.open(source, "rt", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            if row["phase"] != args.phase:
                continue
            key = schema(row, kind)
            if args.case and key != tuple(args.case):
                continue
            if any(row.get(k) in REFERENCES for k in ("profile", "a_profile", "b_profile")):
                continue
            if not args.case and row.get("variant", "").startswith("history-") and not args.history:
                continue
            if args.seed is not None and int(row["seed"]) < args.seed:
                continue
            group = groups.setdefault(key, [])
            if len(group) < args.count * (1 if solo else 2):
                group.append(row)
    if not groups:
        raise SystemExit("No matching local cases. Check the archived keys and the requested seed.")
    for key, group in groups.items():
        if len(group) != args.count * (1 if solo else 2) or (
            args.seed and int(group[0]["seed"]) != args.seed
        ):
            raise SystemExit(f"Requested seed range not present in {key}")
        yield key, group


def setup(args, r):
    env = {k: v for k, v in os.environ.items() if not k.startswith("ZSPIN_") or k == "ZSPIN_ROOT"}
    env["ZSPIN_ROOT"] = str(Path(env.get("ZSPIN_ROOT", ".")).resolve())
    seed, limit = r["seed"], r["limit"]
    if args.phase not in SOLO:
        a, b = r["a_profile"], r["b_profile"]
        env["ZSPIN_WIDTH"] = r["a_width"] or r["b_width"] or "6"
        env["ZSPIN_DEPTH"] = r["a_depth"] or r["b_depth"] or "3"
        env["ZSPIN_WASM"] = str(args.variants / "rapid" / "wasm")
        if r["rule"].startswith("spin"):
            env["ZSPIN_SPIN"] = "preserve"
        if args.phase == "mechanism":
            mask = int(r["series"].split("-")[0].removeprefix("mask"))
            env.update(environment(mask, json.loads((args.evidence / "tactics.json").read_text())))
        elif "Tuned" in (a, b):
            env["ZSPIN_TACTICS"] = (args.evidence / "tactics.json").read_text()
        return env, ["node", str(HERE / "matches.cjs"), a, b, r["rule"], seed, str(args.count), limit]
    name = r["variant"]
    if name in ("cavity", "rows", "guard", "rows-guard"):
        env["ZSPIN_WASM"] = str(args.variants / name / "wasm")
    if name.startswith("history-"):
        env["ZSPIN_WASM"] = str(args.variants / "history" / name[8:] / "stock" / "wasm")
    if name in ("erase", "preserve"):
        env["ZSPIN_SPIN"] = name
    if name.startswith("style-"):
        env["ZSPIN_RETURN"] = name.split("-")[1]
        env["ZSPIN_SPIN"] = "preserve"
    if name == "budget-height":
        env["ZSPIN_BUDGET"] = "height"
    if name in (
        "tuned",
        "tunedDeep",
        "tunedFive",
        "transfer-fitted",
        "endurance-combined",
    ) or name.startswith(("transfer-both", "budget-")):
        env["ZSPIN_WEIGHTS"] = (args.evidence / "chosen.json").read_text()
    if (
        name == "transfer-predict"
        or name.startswith(("transfer-both", "budget-"))
        or name == "endurance-combined"
    ):
        env["ZSPIN_TAIL"] = "bag"
    if name.startswith("forecast-") and name != "forecast-none":
        env["ZSPIN_TAIL"] = name[9:]
    if name.startswith("stress-"):
        selected = "chosen" if name.startswith("stress-prior-") else "durable"
        env["ZSPIN_WEIGHTS"] = (args.evidence / (selected + ".json")).read_text()
        env["ZSPIN_TAIL"] = "bag"
    if name.startswith("marathon-"):
        label = name.removeprefix("marathon-")
        env["ZSPIN_WEIGHTS"] = json.dumps(weights(args.evidence, label))
        env["ZSPIN_TAIL"] = LABELS[label]
    if name == "learned":
        env["ZSPIN_RANKER"] = str(args.evidence / "ranker.json")
    if name == "teacher":
        env["ZSPIN_RANKER"] = "teacher"
    script = "beam.cjs" if r["width"] else "replay.cjs"
    cmd = ["node", str(HERE / script), r["profile"], r["scenario"], seed, str(args.count), limit]
    if r["width"]:
        env["ZSPIN_WASM"] = str(args.variants / ("beam" if args.original else "rapid") / "wasm")
        cmd.extend(
            [
                r["width"],
                r["depth"],
                "full" if r["exhaustive"] == "True" else "fast",
                "",
                "blind" if r["blind"] == "True" else "visible",
            ]
        )
    return env, cmd


def compare(expected, actual):
    if "series" in expected:
        a, b = actual["left"], actual["right"]
        if actual["swapped"]:
            a, b = b, a
        assert a["initialQueue"] == b["initialQueue"]
        actual = {
            **actual,
            "initialQueue": a["initialQueue"],
            **{"a_" + k: v for k, v in a.items()},
            **{"b_" + k: v for k, v in b.items()},
        }
    for field, stored in expected.items():
        base = field[2:] if field.startswith(("a_", "b_")) else field
        if not stored or base in TIMER or field in ("phase", "series", "variant"):
            continue
        assert str(actual.get(field)) == stored, (expected["seed"], field, stored, actual.get(field))


def main():
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    p.add_argument("variants", type=Path, help="Directory containing variant.py builds")
    p.add_argument(
        "phase",
        choices=sorted(SOLO | {"duels", "arena", "voting", "tactics", "mechanism", "portability"}),
    )
    p.add_argument("case", nargs="*")
    p.add_argument("--seed", type=int)
    p.add_argument("--count", type=int, default=1, help="Seeds per case")
    p.add_argument(
        "--original", action="store_true", help="Use the ordinary beam generator in solo tests"
    )
    p.add_argument(
        "--history",
        action="store_true",
        help="Include optional historical builds when sampling all cases",
    )
    p.add_argument("--evidence", type=Path, default=HERE.parent / "evidence")
    args = p.parse_args()
    args.variants = args.variants.resolve()
    args.evidence = args.evidence.resolve()
    if args.count < 1 or not __debug__:
        p.error("Use a positive count and enable Python assertions")
    for key, records in cases(args):
        env, cmd = setup(args, records[0])
        result = subprocess.check_output(cmd, env=env, text=True, timeout=7200)
        for expected, actual in zip(records, map(json.loads, result.splitlines()), strict=True):
            compare(expected, actual)
        print("Matched", *key, records[0]["seed"], len(records), "games", flush=True)


if __name__ == "__main__":
    main()
