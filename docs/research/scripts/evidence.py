"""Check the archived seed records, or rebuild the tables from raw research logs.

Python 3.11+, no dependencies. Run with --help for usage. The default run is
read-only. Rebuilds write to a new directory. No access to a game is required
to reproduce the statistics from the archived CSV files.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import math
import random
import statistics as st
from collections import Counter, defaultdict
from pathlib import Path

from mechanism import FACTORS

HERE = Path(__file__).resolve().parent
SINGLE = """phase variant profile scenario seed limit initialQueue status locks lines quads
spins perfect score holds calls checked different missing rightOpen open6 sumHeight peak
sumHoles worstHoles grayIn grayOut firstDig first40 maxCombo maxB2B recoveryTurns switches use6 use12 use24 use48
planMs warnings desyncs digest width depth urgency exhaustive blind nodes rejected short exhausted
actions planning paths p95 over8 over16 requestedMs reuse requests starts declaredSpins
spin1 spin2 spin3 spinAttempts withoutRotation uncredited""".split()
SIDE = """profile status locks lines quads spins perfect different missing digest generated
canceled sent risen received incoming maxQueue planMs declaredSpins spinAttempts uncredited
starts requests nodes requestedMs reuse width depth recoveryTurns over8 over16 p95 selections spent recycled retained nonT sumHeight sumHoles grayOut""".split()
PAIRS = """phase series seed swapped limit round rule winner initialQueue""".split() + [
    s + k for s in ("a_", "b_") for k in SIDE
]
STRING = {
    "phase",
    "variant",
    "series",
    "rule",
    "winner",
    "scenario",
    "profile",
    "status",
    "digest",
    "initialQueue",
}
FLOAT = {"planMs", "p95", "planning", "paths"}
BOOL = {"exhaustive", "blind", "reuse", "swapped"}
LIVE = {"cap", "survived"}
LOSSES = {"lock-out", "block-out", "rise-out", "hold-out"}
FAULTS = {
    "double-lock",
    "timeout",
    "stalled",
    "bad-reserve",
    "replan",
    "replan-loop",
    "unreachable",
    "no-suggestion",
}
GEN = 10000


def ci_rate(k, n):
    z = 1.959963984540054
    p = k / n
    a = p + z * z / (2 * n)
    b = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)
    d = 1 + z * z / n
    return max(0, (a - b) / d), min(1, (a + b) / d)


def interval(values):
    """Nonparametric bootstrap. One draw is one seed or one swapped pair."""
    if not values:
        return None, None
    if min(values) == max(values):
        return values[0], values[0]
    rng = random.Random(0x5350494E)
    n = len(values)
    means = sorted(sum(rng.choices(values, k=n)) / n for _ in range(GEN))
    return means[GEN // 40 - 1], means[-GEN // 40 - 1]


def rows_from_lab(lab: Path):
    for folder, phase in (
        ("samples", "discovery"),
        ("confirm", "confirmation"),
        ("extended", "extension"),
    ):
        for path in sorted((lab / folder).glob("*/*.jsonl")):
            name = path.parent.name
            if name.startswith("pilot"):
                continue
            for line in path.read_text().splitlines():
                r = json.loads(line)
                assert path.stem == r["scenario"] + "-" + r["profile"], path
                assert r.pop("initialGray") == {"dig10": 10, "dig16": 16}.get(r["scenario"], 0)
                r.pop("version", None)
                yield dict(phase=phase, variant=name, **r)


def matches_from_lab(lab: Path):
    for folder in (
        "duels",
        "arena",
        "versus",
        "replication",
        "voting",
        "tactics",
        "sold",
        "challenge",
        "mechanism",
        "portability",
    ):
        for path in sorted((lab / folder).glob("*.jsonl")):
            for line in path.read_text().splitlines():
                r = json.loads(line)
                a, b = r.pop("left"), r.pop("right")
                if r["swapped"]:
                    a, b = b, a
                initial = a.pop("initialQueue")
                assert b.pop("initialQueue") == initial
                yield dict(
                    phase=folder,
                    series=path.stem,
                    initialQueue=initial,
                    **r,
                    **{"a_" + k: v for k, v in a.items()},
                    **{"b_" + k: v for k, v in b.items()},
                )


def pack(path, fields, records):
    with path.open("xb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as zipped:
        with io.TextIOWrapper(zipped, encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
            writer.writeheader()
            writer.writerows(records)


def unpack(path, fields):
    with gzip.open(path, "rt", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        assert reader.fieldnames == fields
        for record in reader:
            row = {}
            for key, value in record.items():
                if value == "":
                    continue
                k = key[2:] if key.startswith(("a_", "b_")) else key
                if k in BOOL:
                    row[key] = {"True": True, "False": False}[value]
                elif k in FLOAT:
                    row[key] = float(value)
                elif k in STRING:
                    row[key] = value
                else:
                    row[key] = int(value)
            yield row


def csv_text(rows):
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=rows[0], lineterminator="\n")
    w.writeheader()
    for row in rows:
        w.writerow({k: round(v, 6) if isinstance(v, float) else v for k, v in row.items()})
    return out.getvalue()


def success(r):
    return int(r["status"] == ("dug" if r["scenario"].startswith("dig") else "cap"))


def same_stream(r, queues):
    q = r["initialQueue"]
    assert len(q) == 6 and len(set(q)) == 6 and set(q) <= set("IOTSZJL")
    assert queues.setdefault(r["seed"], q) == q


def check_trial(r, queues):
    same_stream(r, queues)
    status = r["status"]
    assert status in FAULTS | LOSSES | {"cap", "dug"}
    assert 0 <= r["locks"] <= r["limit"]
    assert 0 <= r["different"] <= r["checked"] and r["checked"] + r["missing"] == r["locks"]
    assert 0 <= r["grayOut"] <= r["grayIn"]
    assert 0 <= 4 * r["quads"] <= r["lines"]
    assert 0 <= r["rightOpen"] <= r["locks"]
    if status == "cap":
        assert r["locks"] == r["limit"]
    if status == "dug":
        assert r["scenario"].startswith("dig") and r["grayIn"] == r["grayOut"] > 0
    if r["scenario"] == "clean":
        assert r["grayIn"] == 0
    if r["scenario"] == "dig10":
        assert r["grayIn"] == 10
    if r["scenario"] == "dig16":
        assert r["grayIn"] == 16


def extension_seed(name):
    if name.startswith("history-"):
        return 1001
    if name.startswith("style-"):
        return 67001
    if name in ("erase", "preserve"):
        return 4001
    if name == "long":
        return 5001
    if name in ("wider", "harder", "noColor"):
        return 6001
    if name in ("short", "learned", "teacher", "regular5"):
        return 33001
    if name.startswith("forecast-"):
        return 41001
    if name.startswith("transfer-"):
        return 51001
    if name.startswith("endurance-"):
        return 65001
    if name in ("control5", "depth6", "wide6"):
        return 110001
    if name.startswith("budget-"):
        return 115001
    if name.startswith("stress-"):
        return 150001
    if name.startswith("marathon-"):
        return 160001
    return 90001


def trial_groups(source, queues):
    groups = defaultdict(list)
    for r in unpack(source / "trials.csv.gz", SINGLE):
        check_trial(r, queues)
        groups[tuple(r[k] for k in ["phase", "variant", "profile", "scenario"])].append(r)
    for k, rows in groups.items():
        phase, name, profile, scenario = k
        start = {"discovery": 101, "confirmation": 1001}.get(phase, rows[0]["seed"])
        assert [r["seed"] for r in rows] == list(range(start, start + len(rows))), k
        assert len({r["limit"] for r in rows}) == 1
        expected = (
            64
            if name == "long" or name.startswith("endurance-")
            else 128
            if name.startswith(("style-", "stress-", "marathon-"))
            else 256
        )
        assert len(rows) == expected, k
        for field in ("width", "depth", "blind", "exhaustive", "requestedMs", "reuse"):
            assert len({r.get(field) for r in rows}) == 1, (k, field)
        if phase == "extension":
            assert start == extension_seed(name), (k, start)
        if name == "budget-height":
            assert all(sum(r["use" + str(k)] for k in (6, 12, 24, 48)) == r["locks"] for r in rows)
        if name.startswith(("transfer-", "endurance-", "budget-", "stress-", "marathon-")):
            assert all(r["different"] == r["missing"] == 0 and r["status"] not in FAULTS for r in rows)
        if name == "main" and profile == "RustCheese":
            other = groups[phase, "main", "Cheese", scenario]
            assert [r["digest"] for r in rows] == [r["digest"] for r in other]
        if name == "erase":
            other = groups[phase, "preserve", profile, scenario]
            for r, t in zip(rows, other, strict=True):
                assert all(
                    r[field] == t[field] for field in ("digest", "seed", "lines", "locks", "status")
                )
    return dict(sorted(groups.items()))


def solo_table(groups):
    results = []
    for key, rows in groups.items():
        phase, variant, profile, scenario = key
        r0 = rows[0]
        n = len(rows)
        count = Counter(r["status"] for r in rows)
        completed = sum(map(success, rows))
        lo, hi = ci_rate(completed, n)

        def total(k):
            return sum(r.get(k, 0) for r in rows)

        def per_lock(k):
            return total(k) / total("locks") if any(k in r for r in rows) else None

        def med(k):
            return st.median([r[k] for r in rows if k in r] or [None])

        lengths = [r["locks"] for r in rows]
        done = [r["locks"] for r in rows if success(r)]
        results.append(
            dict(
                phase=phase,
                variant=variant,
                profile=profile,
                scenario=scenario,
                start=r0["seed"],
                games=n,
                cap=r0["limit"],
                width=r0.get("width"),
                depth=r0.get("depth"),
                complete=completed,
                rate=completed / n,
                low=lo,
                high=hi,
                meanLocks=st.fmean(lengths),
                medianLocks=st.median(lengths),
                medianComplete=st.median(done) if done else None,
                lockOut=count["lock-out"],
                blockOut=count["block-out"],
                riseOut=count["rise-out"],
                holdOut=count["hold-out"],
                faults=sum(count[s] for s in FAULTS),
                doubleLock=count["double-lock"],
                unroutable=count["unreachable"],
                locks=total("locks"),
                lines=total("lines"),
                quads=total("quads"),
                quadLineShare=4 * total("quads") / max(1, total("lines")),
                spins=total("spins"),
                spin1=total("spin1"),
                spin2=total("spin2"),
                spin3=total("spin3"),
                spinAttempts=total("spinAttempts"),
                declaredSpins=total("declaredSpins"),
                perfect=total("perfect"),
                rightOpen=per_lock("rightOpen"),
                open6=per_lock("open6"),
                recovery=per_lock("recoveryTurns"),
                switchesPer100=100 * total("switches") / total("locks") if "switches" in r0 else None,
                meanHeight=per_lock("sumHeight"),
                meanHoles=per_lock("sumHoles"),
                held=per_lock("holds"),
                grayRowsIn=total("grayIn"),
                grayRowsOut=total("grayOut"),
                checked=total("checked"),
                different=total("different"),
                missing=total("missing"),
                desyncs=total("desyncs"),
                nodesPerLock=per_lock("nodes"),
                use6=total("use6") if "use6" in r0 else None,
                use12=total("use12") if "use12" in r0 else None,
                use24=total("use24") if "use24" in r0 else None,
                use48=total("use48") if "use48" in r0 else None,
                actionsPerLock=per_lock("actions"),
                meanPlanMs=per_lock("planMs"),
                over8=per_lock("over8"),
                over16=per_lock("over16"),
                plannerMs=per_lock("planning"),
                routeMs=per_lock("paths"),
                medianRunP95ms=med("p95"),
                short=total("short"),
                exhausted=total("exhausted"),
            )
        )
    return results


def contrasts(groups):
    rows = []

    def compare(phase, scenario, test, reference, metric="complete"):
        ka = (phase, *test, scenario)
        kb = (phase, *reference, scenario)
        if ka not in groups or kb not in groups:
            return
        a, b = groups[ka], groups[kb]

        def measure(r):
            if metric == "complete":
                return success(r)
            if metric == "mismatchGame":
                return int(r["different"] > 0)
            return r[metric]

        diffs = []
        for x, y in zip(a, b, strict=True):
            assert x["seed"] == y["seed"] and x["limit"] == y["limit"]
            diffs.append(measure(x) - measure(y))
        lo, hi = interval(diffs)
        rows.append(
            dict(
                phase=phase,
                scenario=scenario,
                metric=metric,
                cap=a[0]["limit"],
                start=a[0]["seed"],
                games=len(a),
                variant=test[0],
                profile=test[1],
                baseline=reference[0],
                control=reference[1],
                a=st.fmean(map(measure, a)),
                b=st.fmean(map(measure, b)),
                difference=st.fmean(diffs),
                low=lo,
                high=hi,
                higher=sum(v > 0 for v in diffs),
                equal=diffs.count(0),
                lower=sum(v < 0 for v in diffs),
            )
        )

    base = ("main", "Defensive")
    fixed = ("cavity", "Defensive")
    survival = ("beam", "Survival")
    for sc in ("clean", "dig10", "dig16", "pulse", "storm"):
        compare("confirmation", sc, fixed, base)
        compare("confirmation", sc, ("guard", "Balanced"), ("main", "Balanced"), "mismatchGame")
    for sc in ("pulse", "storm"):
        for control in [("main", "Cheese"), fixed, ("rows-guard", "Defensive")]:
            compare("confirmation", sc, survival, control)
    for test in [("beam", "Right"), ("main", "Adaptive90"), ("beam", "Center")]:
        compare("confirmation", "clean", test, ("main", "NineZero"))
    for target in ("storm", "surge", "irregular", "aligned", "flood"):
        for test, control in [
            ("tuned", "standard"),
            ("w6d5", "w12d3"),
            ("five", "w24d3"),
            ("transfer-both", "transfer-control"),
            ("transfer-fitted", "transfer-control"),
            ("transfer-predict", "transfer-control"),
            ("transfer-both", "transfer-predict"),
            ("transfer-both", "transfer-fitted"),
            ("transfer-both48", "transfer-both"),
            ("transfer-both96", "transfer-both48"),
            ("endurance-combined", "endurance-default"),
            ("endurance-combined", "endurance-light"),
            ("marathon-bag", "marathon-known"),
            ("marathon-bag", "marathon-uniform"),
            ("marathon-alternate", "marathon-bag"),
            ("stress-fit-long", "stress-prior-long"),
            ("stress-fit-wide", "stress-prior-wide"),
            ("stress-fit-narrow", "stress-prior-narrow"),
            ("budget-height", "budget-24"),
            ("budget-height", "budget-12"),
            ("budget-48", "budget-24"),
            ("deeper", "standard"),
            ("five", "deeper"),
            ("w6d4", "standard"),
            ("w12d3", "standard"),
            ("w24d5", "five"),
            ("tunedDeep", "deeper"),
            ("tunedFive", "five"),
            ("depth6", "control5"),
            ("wide6", "depth6"),
            ("learned", "short"),
            ("teacher", "short"),
            ("regular5", "learned"),
            ("teacher", "regular5"),
            ("forecast-bag", "forecast-none"),
            ("forecast-bag", "forecast-all"),
            ("forecast-risk", "forecast-bag"),
        ]:
            for metric in ("complete", "locks"):
                compare("extension", target, (test, "Survival"), (control, "Survival"), metric)
    for sc in ("clean", "pulse", "storm"):
        compare("extension", sc, ("preserve", "Spin"), ("erase", "Spin"), "spins")
    return rows


def match_groups(source, queues):
    groups = defaultdict(list)
    for r in unpack(source / "matches.csv.gz", PAIRS):
        same_stream(r, queues)
        statuses = [r[s + "status"] for s in ("a_", "b_")]
        assert r["round"] <= r["limit"] and r["a_profile"] != r["b_profile"]
        for side, other in [("a_", "b_"), ("b_", "a_")]:
            assert r[side + "status"] in LIVE | LOSSES | FAULTS
            assert r[side + "generated"] == r[side + "canceled"] + r[side + "sent"]
            assert (
                r[side + "received"] == r[side + "canceled"] + r[side + "risen"] + r[side + "incoming"]
            )
            assert r[side + "received"] == r[other + "sent"]
            assert r["round"] - 1 <= r[side + "locks"] <= r["round"]
        bad = any(s in FAULTS | {"hold-out"} for s in statuses) or any(
            r[s + k] for s in ("a_", "b_") for k in ("different", "missing")
        )
        x, y = (s in LIVE for s in statuses)
        verdict = "draw" if x == y else r["a_profile"] if x else r["b_profile"]
        if bad and r["rule"].startswith("spin"):
            verdict = "invalid"
        assert r["winner"] == verdict
        groups[r["phase"], r["series"]].append(r)
    for (phase, series), rows in groups.items():
        assert len({(r["a_profile"], r["b_profile"], r["rule"], r["limit"]) for r in rows}) == 1
        start = {
            "duels": 3011,
            "arena": 12001,
            "versus": 14001,
            "replication": 16001,
            "voting": 46001,
            "tactics": 57001,
            "sold": 61001,
            "challenge": 59001,
            "mechanism": 72001,
            "portability": 125001,
        }[phase]
        assert [(r["seed"], r["swapped"]) for r in rows] == [
            (seed, swap) for seed in range(start, start + len(rows) // 2) for swap in (False, True)
        ], series
    return dict(sorted(groups.items()))


def match_table(groups):
    data = []
    for (phase, series), rows in groups.items():
        r0 = rows[0]
        a, b = r0["a_profile"], r0["b_profile"]
        points = {a: 1, b: 0, "draw": 0.5}
        totals = Counter(r["winner"] for r in rows)
        samples = []
        for i in range(0, len(rows), 2):
            x, y = rows[i : i + 2]
            if "invalid" in (x["winner"], y["winner"]):
                continue
            samples.append((points[x["winner"]] + points[y["winner"]]) / 2)
        lo, hi = interval(samples)
        score = totals[a] + totals["draw"] / 2
        draws_at_cap = sum(
            r["winner"] == "draw" and r["a_status"] == r["b_status"] == "cap" for r in rows
        )
        stats = dict(
            phase=phase,
            series=series,
            rule=r0["rule"],
            a=a,
            b=b,
            width=r0.get("a_width"),
            depth=r0.get("a_depth"),
            ms=r0.get("b_requestedMs"),
            selections=r0.get("b_selections"),
            selectionsSpent=sum(x.get("b_spent", 0) for x in rows),
            credited=sum(x.get("b_recycled", 0) for x in rows),
            cached=sum(x.get("b_retained", 0) for x in rows),
            otherSpins=sum(x.get("b_nonT", 0) for x in rows),
            reuse=r0.get("b_reuse"),
            start=r0["seed"],
            limit=r0["limit"],
            games=len(rows),
            aWins=totals[a],
            bWins=totals[b],
            draws=totals["draw"],
            capDraws=draws_at_cap,
            invalid=totals["invalid"],
            pairs=len(samples),
            aSweeps=samples.count(1),
            bSweeps=samples.count(0),
            aScore=st.fmean(samples) if samples else None,
            low=lo,
            high=hi,
            allInvalidLost=score / len(rows),
            allInvalidWon=(score + totals["invalid"]) / len(rows),
            medianRounds=st.median(r["round"] for r in rows if r["winner"] != "invalid"),
        )
        for side in ("a_", "b_"):

            def total(k):
                return sum(r.get(side + k, 0) for r in rows)

            locks = total("locks")
            for k in (
                "locks",
                "starts",
                "requests",
                "different",
                "missing",
                "perfect",
                "spins",
                "quads",
            ):
                stats[side + k] = total(k)
            for k in (
                "generated",
                "canceled",
                "sent",
                "risen",
                "spins",
                "planMs",
                "over8",
                "over16",
                "sumHeight",
                "sumHoles",
                "grayOut",
            ):
                stats[side + k + "PerLock"] = total(k) / locks if side + k in r0 else None
            for status in (
                "rise-out",
                "lock-out",
                "block-out",
                "unreachable",
                "hold-out",
                "no-suggestion",
            ):
                stats[side + status] = sum(r[side + "status"] == status for r in rows)
        data.append(stats)
    return data


def interaction(groups):
    """Effect of adding prediction with fitted weights minus its effect with defaults."""

    def series(label):
        return groups[("extension", "transfer-" + label, "Survival", "irregular")]

    output = []
    for metric in ("complete", "locks"):

        def score(r):
            return success(r) if metric == "complete" else r["locks"]

        delta = []
        for a, b, c, d in zip(
            *(series(l) for l in ["both", "fitted", "predict", "control"]), strict=True
        ):
            assert len({r["seed"] for r in [a, b, c, d]}) == 1
            delta.append(score(a) - score(b) - score(c) + score(d))
        lo, hi = interval(delta)
        output.append(
            dict(metric=metric, games=len(delta), interaction=st.fmean(delta), low=lo, high=hi)
        )
    return output


def persistence(groups):
    rows = []
    for (phase, name, profile, sc), games in groups.items():
        if not name.startswith(("endurance-", "stress-", "marathon-")):
            continue
        for point in [500, 1000, 2000, 5000]:
            if point > games[0]["limit"]:
                continue
            n = len(games)
            still = sum(
                r["locks"] > point or r["locks"] == point and r["status"] == "cap" for r in games
            )
            lo, hi = ci_rate(still, n)
            rows.append(
                dict(
                    variant=name,
                    scenario=sc,
                    cap=games[0]["limit"],
                    checkpoint=point,
                    games=n,
                    survived=still,
                    rate=still / n,
                    low=lo,
                    high=hi,
                )
            )
    return rows


def match_deltas(groups):
    """Compare two mirrored match series on their common adjudicable seeds."""
    out = []

    def paired(k):
        data = {}
        for r in groups[k]:
            points = {r["a_profile"]: 1, r["b_profile"]: 0, "draw": 0.5}
            if r["winner"] in points:
                data.setdefault(r["seed"], []).append(points[r["winner"]])
        return {seed: st.fmean(scores) for seed, scores in data.items() if len(scores) == 2}

    tests = []
    for reference, config in [("CC1", "yes-8"), ("CC2", "yes-8"), ("CC1", "yes-25"), ("Lemon", "no-50")]:
        tests.append(
            ("replication", f"Tempo-{reference}-w96d6-{config}", f"Tempo-{reference}-w48d6-{config}")
        )
    for reference in ["CC1", "CC2"]:
        tests.append(("versus", f"Tempo-{reference}-w48d6-yes-8", f"Tempo-{reference}-w12d5-yes-8"))
        tests.append(("versus", f"Shield-{reference}-w12d5-yes-8", f"Tempo-{reference}-w12d5-yes-8"))
    tests.append(("tactics", "Tuned-CC1-w48d6", "Tempo-CC1-w48d6"))
    tests.append(("sold", "Tempo-Sold-w48d6-2048", "Tempo-Sold-w48d6-256"))
    for bot in ("CC1", "Lemon", "Sold"):
        tests.append(("challenge", f"Tuned-{bot}-w48d6", f"Tempo-{bot}-w48d6"))
    tests.append(("mechanism", "mask7-w48d6", "mask2-w48d6"))
    for rule in ("spin-no-block", "spin-column", "spin-column-no-block"):
        tests.append(("portability", rule, "spin"))
    for phase, test, base in tests:
        if (phase, test) not in groups or (phase, base) not in groups:
            continue
        a, b = paired((phase, test)), paired((phase, base))
        common = sorted(a.keys() & b.keys())
        delta = [a[k] - b[k] for k in common]
        lo, hi = interval(delta)
        out.append(
            dict(
                phase=phase,
                test=test,
                baseline=base,
                pairs=len(common),
                a=st.fmean(a[k] for k in common),
                b=st.fmean(b[k] for k in common),
                difference=st.fmean(delta),
                low=lo,
                high=hi,
            )
        )
    return out


def style_changes(groups):
    out = []
    for (phase, name, profile, scenario), test in groups.items():
        if not name.startswith("style-") or name.startswith("style-wait"):
            continue
        control = groups[phase, "style-wait-" + name.rsplit("-", 1)[1], profile, scenario]

        def strength(r):
            if profile == "Spin":
                return 100 * r["spins"] / max(1, r["locks"])
            return 400 * r["quads"] / max(1, r["lines"])

        def recovery(r):
            return 100 * r["recoveryTurns"] / max(1, r["locks"])

        assert all(x["seed"] == y["seed"] for x, y in zip(test, control, strict=True))
        for metric, fn in [
            ("complete", success),
            ("recoveryPct", recovery),
            ("spinsPer100" if profile == "Spin" else "quadLinePct", strength),
        ]:
            diffs = [fn(a) - fn(b) for a, b in zip(test, control, strict=True)]
            lo, hi = interval(diffs)
            out.append(
                dict(
                    variant=name,
                    profile=profile,
                    scenario=scenario,
                    games=len(diffs),
                    metric=metric,
                    test=st.fmean(map(fn, test)),
                    wait=st.fmean(map(fn, control)),
                    difference=st.fmean(diffs),
                    low=lo,
                    high=hi,
                    higher=sum(d > 0 for d in diffs),
                    lower=sum(d < 0 for d in diffs),
                )
            )
    return out


def history(groups):
    out = []
    builds = ["fd8378d", "0320695", "fceb308", "5d6787a"]
    for sc in ["clean", "dig10", "pulse"]:
        last = None
        for rev in [*builds, "f384b59", "trigger-only"]:
            if rev in builds:
                g = groups.get(("extension", "history-" + rev, "NineZero", sc))
                if g is None:
                    continue
            else:
                g = groups["confirmation", "main", "NineZero" if rev == "f384b59" else "Adaptive90", sc]

            def total(k):
                return sum(a[k] for a in g)

            row = dict(
                build=rev,
                scenario=sc,
                games=len(g),
                complete=sum(map(success, g)),
                medianLocks=st.median(x["locks"] for x in g),
                meanLocks=st.fmean(x["locks"] for x in g),
                quadLinePct=400 * total("quads") / max(1, total("lines")),
                rightOpenPct=100 * total("rightOpen") / total("locks"),
                different=total("different"),
                checked=total("checked"),
                missing=total("missing"),
                sameDigest=None,
                added=None,
                lost=None,
                delta=None,
                low=None,
                high=None,
            )
            if last is not None:
                assert [r["seed"] for r in last] == [r["seed"] for r in g]
                diff = [success(a) - success(b) for a, b in zip(g, last, strict=True)]
                lo, hi = interval(diff)
                row.update(
                    sameDigest=sum(a["digest"] == b["digest"] for a, b in zip(g, last, strict=True)),
                    added=diff.count(1),
                    lost=diff.count(-1),
                    delta=st.fmean(diff),
                    low=lo,
                    high=hi,
                )
            out.append(row)
            last = g
    return out


def factorial(groups):
    """Per-seed finite differences, averaged over every setting of the other factors."""
    observations = {}
    for mask in range(8):
        rows = groups["mechanism", f"mask{mask}-w12d5"]
        assert len(rows) == 512
        for r in rows:
            assert r["winner"] != "invalid" and r["a_profile"] == "Tuned" and r["b_profile"] == "Tempo"
        scores = {"Tempo": 0.0, "Tuned": 1.0, "draw": 0.5}
        observations[mask] = [
            0.5 * (scores[x["winner"]] + scores[y["winner"]])
            for x, y in zip(rows[::2], rows[1::2], strict=True)
        ]
        if mask == 0:
            assert all(v == 0.5 for v in observations[0])
            for x, y in zip(rows[::2], rows[1::2], strict=True):
                assert x["a_digest"] == y["b_digest"] and x["b_digest"] == y["a_digest"]
    out = []
    for code in (1, 2, 4, 3, 5, 6, 7, 0):
        name = (
            " × ".join(title for b, (title, _) in FACTORS.items() if b & code)
            if code
            else "all minus default"
        )
        if not code:
            delta = [a - b for a, b in zip(observations[7], observations[0], strict=True)]
        else:
            # One subtraction for each switched factor. Average over the others.
            factors = {m: (-1) ** ((code & ~m).bit_count()) for m in range(8)}
            delta = [
                sum(factors[m] * observations[m][j] for m in factors) / (8 >> code.bit_count())
                for j in range(256)
            ]
        lo, hi = interval(delta)
        out.append(dict(contrast=name, seeds=len(delta), difference=st.fmean(delta), low=lo, high=hi))
    return out


def coverage(solo, matches):
    for groups, expected in [
        (solo, {"discovery": (155, 39680), "confirmation": (60, 15360), "extension": (178, 36224)}),
        (
            matches,
            {
                "duels": (9, 2304),
                "arena": (16, 2048),
                "versus": (17, 5248),
                "replication": (9, 2688),
                "voting": (6, 1536),
                "tactics": (4, 1280),
                "sold": (2, 384),
                "challenge": (6, 1024),
                "mechanism": (10, 4608),
                "portability": (4, 2048),
            },
        ),
    ]:
        sizes = defaultdict(list)
        for key, games in groups.items():
            sizes[key[0]].append(len(games))
        observed = {key: (len(counts), sum(counts)) for key, counts in sizes.items()}
        assert observed == expected, (observed, expected)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--source", type=Path, default=HERE.parent / "evidence", help="Existing archive to check"
    )
    p.add_argument("--logs", type=Path, help="Pack the raw study directories described in methods.md")
    p.add_argument("--new", type=Path, help="Write new tables here instead of checking existing ones")
    args = p.parse_args()
    if not __debug__:
        p.error("Enable Python assertions")
    if args.new:
        args.new.mkdir(parents=True, exist_ok=False)
    if args.logs:
        if not args.new:
            p.error("--logs requires --new")
        pack(args.new / "trials.csv.gz", SINGLE, rows_from_lab(args.logs))
        pack(args.new / "matches.csv.gz", PAIRS, matches_from_lab(args.logs))
        args.source = args.new
    queues = {}
    solo = trial_groups(args.source, queues)
    matches = match_groups(args.source, queues)
    coverage(solo, matches)
    for name, table, groups in [
        ("history", history, solo),
        ("factorial", factorial, matches),
        ("styles", style_changes, solo),
        ("interaction", interaction, solo),
        ("endurance", persistence, solo),
        ("match-deltas", match_deltas, matches),
        ("summary", solo_table, solo),
        ("paired", contrasts, solo),
        ("versus", match_table, matches),
    ]:
        rows = table(groups)
        text = csv_text(rows)
        if args.new:
            (args.new / (name + ".csv")).write_text(text)
        else:
            assert text == (args.source / (name + ".csv")).read_text(), name
        print(name, len(rows), "rows", flush=True)
    for name, collection in [("solo", solo), ("matches", matches)]:
        print(name, sum(map(len, collection.values())), "games")
    print("Solo locks", sum(r["locks"] for g in solo.values() for r in g))
    print("Paired locks", sum(r["a_locks"] + r["b_locks"] for g in matches.values() for r in g))


if __name__ == "__main__":
    main()
