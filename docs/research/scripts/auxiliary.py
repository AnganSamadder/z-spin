"""Check the stand-alone experiments and regenerate their compact tables.

Use Python 3.11+ with assertions enabled. No game, third-party packages,
network, untrusted deserialization or browser required for these checks.
"""

import argparse
import csv
import gzip
import json
import statistics as st
from collections import defaultdict
from pathlib import Path

from evidence import PAIRS, SINGLE, csv_text, interval, unpack


def read_lines(path):
    with (gzip.open if path.suffix == ".gz" else open)(path, "rt", encoding="utf8") as f:
        return [json.loads(line) for line in f]


def read_csv(path):
    with path.open(newline="", encoding="utf8") as f:
        return list(csv.DictReader(f))


def ceiling(folder):
    records = read_lines(folder / "ceiling.jsonl")
    assert len(records) == 14
    out = []
    for r in records:
        passed, total, bad = r["successes"], r["feasible"], r["failed"]
        counts = r["outcomes"]
        assert passed == counts["cap"] and sum(counts.values()) == total == 991
        assert (
            sum(counts.get(k, 0) for k in ("lock-out", "block-out")) == len(set(bad)) == total - passed
        )
        assert all(0 <= k < 1000 for k in bad)
        out.append(
            dict(
                mode=r["mode"],
                choice=r["choice"],
                turns=2 if r["mode"] == "beam" else 1,
                possible=total,
                completed=passed,
                lockOut=counts.get("lock-out", 0),
                blockOut=counts.get("block-out", 0),
                differentOrMissing=len(r["miss"]),
            )
        )
    return out


def pilots(folder):
    groups = defaultdict(list)
    for r in read_lines(folder / "urgency.jsonl.gz"):
        assert r["scenario"] == "irregular" and r["limit"] == 1000 and r["width"] == 12
        assert r["different"] == r["missing"] == 0 and r["locks"] == r["checked"]
        groups[r["depth"], r["urgency"]].append(r)
    assert set(groups) == {(5, 0), (5, 1), (6, 0), (6, 1), (6, 3), (6, 6)}
    out = []
    for (depth, urgency), games in sorted(groups.items()):
        assert [r["seed"] for r in games] == list(range(62001, 62065))
        life = [r["locks"] for r in games]
        out.append(
            dict(
                depth=depth,
                urgency=urgency,
                width=12,
                start=62001,
                games=len(life),
                completed=sum(r["status"] == "cap" for r in games),
                mean=st.fmean(life),
                median=st.median(life),
                nodesPerLock=sum(r["nodes"] for r in games) / sum(life),
            )
        )
    return out


def escapes(folder, variant="five", source="last-five.jsonl", size=256):
    decisions = read_lines(folder / source)
    originals = (
        r
        for r in unpack(folder / "trials.csv.gz", SINGLE)
        if r["variant"] == variant and r["scenario"] == "irregular"
    )
    assert len(decisions) == size
    for d, r in zip(decisions, originals, strict=True):
        assert all(d[k] == r[k] for k in ("seed", "digest", "locks", "status"))
    losses = [d for d in decisions if d["status"] != "cap"]
    rows = []
    for cause in ["combined", "rise-out", "block-out", "lock-out"]:
        data = [d for d in losses if cause == "combined" or cause == d["status"]]
        if not data:
            continue
        rows.append(
            dict(
                cause=cause,
                losses=len(data),
                arrivals=sum(r["incoming"] > 0 for r in data),
                sixOrSeven=sum(r["incoming"] >= 6 for r in data),
                oneLock=sum(r["safe"] > 0 for r in data),
                twoLocks=sum(bool(r["two"]) for r in data),
                medianHeight=st.median(r["max"] for r in data),
                medianGray=st.median(r["gray"] for r in data),
            )
        )
    return rows


def marathon_escapes(folder):
    return escapes(folder, "marathon-bag", "last-marathon.jsonl", 128)


def rescues(folder):
    before = [row for row in read_lines(folder / "last-marathon.jsonl") if row.get("two")]
    after = read_lines(folder / "rescues.jsonl")
    assert len(before) == len(after) == 51
    for original, changed in zip(before, after, strict=True):
        assert (original["seed"], original["digest"], original["locks"]) == (
            changed["seed"],
            changed["original"],
            changed["lostAt"],
        )
        assert " then ".join(a["choice"] for a in changed["moves"]) == original["example"]
        assert changed["moves"][-1]["turn"] == original["locks"]
        assert changed["status"] in ("rise-out", "lock-out", "block-out", "cap")
        assert changed["locks"] == changed["extra"] + changed["lostAt"] <= 5000
        assert changed["extra"] >= 1 or changed["status"] == "cap"
    out = []
    for count in [0, 1, 2]:
        group = [r for r in after if not count or len(r["moves"]) == count]
        lengths = [r["extra"] for r in group]
        for target in [10, 100, 500]:
            eligible = [r for r in group if r["lostAt"] + target <= 5000]
            survived = sum(
                r["extra"] > target or (r["extra"] == target and r["status"] == "cap") for r in eligible
            )
            out.append(
                dict(
                    turnsChanged=count or "all",
                    games=len(group),
                    medianExtra=st.median(lengths),
                    meanExtra=st.fmean(lengths),
                    target=target,
                    eligible=len(eligible),
                    alive=survived,
                    finished=sum(r["status"] == "cap" for r in group),
                )
            )
    return out


def browser(folder):
    out = []
    for corpus, n in (("danger", 64), ("mixed", 512)):
        runs = read_lines(folder / (corpus + ".jsonl"))
        assert [r["run"] for r in runs] == [0, 1, 2]
        assert all(
            r["corpus"] == corpus and len(r["groups"]) == 25 and r["version"] == runs[0]["version"]
            for r in runs
        )
        for method in runs[0]["groups"]:
            rows = [r["groups"][method] for r in runs]
            assert all(r["n"] == 2 * n and r["disagree"] == 0 for r in rows)
            assert len({r["checksum"] for r in rows}) == 1
            assert all(
                0 <= r["over16"] <= r["over8"] <= r["n"]
                and 0 <= r["p50"] <= r["p95"] <= r["p99"] <= r["p100"]
                for r in rows
            )
            calls = sum(r["n"] for r in rows)
            out.append(
                dict(
                    corpus=corpus,
                    method=method,
                    runs=len(runs),
                    calls=calls,
                    logCallsPerPlan=sum(r["logs"] for r in rows) / calls,
                    meanMs=st.fmean(r["mean"] for r in rows),
                    **{k + "Ms": st.median(r[k] for r in rows) for k in ("p50", "p90", "p95", "p99")},
                    p95MinMs=min(r["p95"] for r in rows),
                    p95MaxMs=max(r["p95"] for r in rows),
                    worstMs=max(r["p100"] for r in rows),
                    over8=sum(r["over8"] for r in rows) / calls,
                    over16=sum(r["over16"] for r in rows) / calls,
                    checksum=rows[0]["checksum"],
                )
            )
    return out


def worker(folder):
    """Times are rounded to microseconds in the browser, then summarized in ms."""
    sessions = read_lines(folder / "worker.jsonl.gz")
    expected = {m + "-" + t for m in ("survival12", "forecast24", "tuned48") for t in ("main", "worker")}
    out = []
    assert len(sessions) == 6 and len({s["version"] for s in sessions}) == 1
    for corpus, n in (("danger", 64), ("mixed", 512)):
        reps = [r for r in sessions if r["corpus"] == corpus]
        assert [r["run"] for r in reps] == [0, 1, 2]
        assert len({r["digest"] for r in reps}) == 1 and len(reps[0]["digest"]) == 64
        for r in reps:
            assert r["done"] and r["states"] == n and r["checks"] == 9 * n
            assert r["initMs"] > 0 and set(r["records"]) == expected
            assert r["stress"] == dict(submitted=110, started=30, stale=20, replaced=80, delivered=10)
        for key in sorted(expected):
            data = [r["records"][key] for r in reps]
            assert all(len(seq) == 2 * n for seq in data)
            flat = [row for seq in data for row in seq]
            assert all(0 <= busy <= elapsed + 1 and engine >= 0 for elapsed, busy, engine in flat)
            if key.endswith("-main"):
                assert all(a == b and e <= a for a, b, e in flat)
            result = dict(
                corpus=corpus,
                method=key,
                calls=len(flat),
                above8=sum(a > 8000 for a, _, _ in flat),
                above16=sum(a > 16000 for a, _, _ in flat),
            )
            for index, field in enumerate(["elapsed", "main", "search"]):
                for percentile in [50, 95, 99]:
                    rank = (2 * n * percentile + 99) // 100 - 1
                    result[field + str(percentile) + "Ms"] = (
                        st.median(sorted(row[index] for row in seq)[rank] for seq in data) / 1000
                    )
            out.append(result)
    return out


def check_position(folder):
    [data] = read_lines(folder / "position.jsonl")
    assert (data["seed"], data["turn"], data["active"], data["held"], data["queue"]) == (
        160048,
        589,
        "I",
        "S",
        "TJLOZ",
    )
    [record] = [p for p in read_lines(folder / "rescues.jsonl") if p["seed"] == data["seed"]]
    [decision] = record["moves"]
    assert record["extra"] == 4089 and record["lostAt"] == data["turn"]
    for name, key in [("original", "normal"), ("rescue", "choice")]:
        path = data[name]
        assert path["move"] == decision[key]
        before = [list(row) for row in data["before"]]
        for n in map(int, path["move"].split("/")[2].split(".")):
            y, x = divmod(n, 10)
            assert before[y - 20][x] == "."
            before[y - 20][x] = "#"
        expected = ["".join(row) for row in before if "." in row]
        assert 20 - len(expected) == path["clears"] == int(name == "rescue")
        assert ["." * 10] * path["clears"] + expected == path["afterClear"]
        assert len(path["checks"]) == 8
        for n, step in enumerate(path["checks"]):
            assert n == step["lift"] and step["footprint"] == [194, 203, 204, 205]
            assert not step["over"] and all(row == "." * 10 for row in path["afterClear"][:n])
            assert step["after"][: 20 - n] == path["afterClear"][n:]
            assert all(row.count("g") == 9 and row.count(".") == 1 for row in step["after"][20 - n :])
            assert step["after"][20 - n :] == path["checks"][7]["after"][13 : 13 + n]
            collisions = [
                v for v in step["footprint"] if v >= 200 and step["after"][v // 10 - 20][v % 10] != "."
            ]
            assert step["conflicts"] == collisions and step["survives"] == (not collisions)
            assert step["survives"] == (n < 7 or name == "rescue")
    assert data["original"]["checks"][7]["conflicts"] == [203, 204, 205]
    assert data["rescue"]["seq"] == decision["seq"]


def check_probes(folder):
    check_position(folder)

    def sample(name):
        return {r["name"]: r for r in read_lines(folder / f"witness-{name}.jsonl")}

    stock, guard = sample("stock"), sample("guard")
    assert stock["tuck"]["different"] == 1 and guard["tuck"]["different"] == 0
    assert (
        stock["hidden-before-clear"]["status"] == "lock-out"
        and stock["empty-hold"]["status"] == "hold-out"
    )
    assert stock["stale-callback"]["status"] == "double-lock"
    assert stock["hard-drop"]["spins"] == 0 and stock["direct-lock"]["spins"] == 1
    assert stock["hard-drop"]["lines"] == stock["direct-lock"]["lines"] == 3
    weights = read_csv(folder / "weights.csv")
    assert len(weights) == 47 and all(r["Cheese"] == r["NineZeroRecovery"] for r in weights)
    probes = read_csv(folder / "features.csv")
    clean = {r["variant"]: float(r["cavities"]) for r in probes if json.loads(r["rows"]) == [511] * 4}
    assert clean["stock"] == 36 and clean["cavity"] == 0
    [check] = read_lines(folder / "checkmoves.jsonl")
    assert sum(r["landings"] for r in check["summaries"].values()) == 343947
    [diff] = read_lines(folder / "differential.jsonl")
    assert not diff["failures"]
    assert all(r["missing"] == r["extra"] == r["wrong"] == 0 for r in diff["totals"].values())
    assert sum(r["poses"] for r in diff["totals"].values()) == 648877
    checks = read_csv(folder / "equivalence.csv")
    assert len(checks) == 80 and sum(int(r["locks"]) for r in checks) == 29329
    page = (folder / "boot.txt").read_text().splitlines()
    assert page.count("before GET / 404") == page.count("shell GET / 200") == 3
    sessions = [json.loads(line) for line in page if line.startswith("{")]
    assert len(sessions) == 3
    for r in sessions:
        assert r["hardDrops"] >= 40 and r["winners"] >= 40 and r["toggle"] and r["toggledOff"]
        assert r["canvas"] == [720, 690] and not r["errors"]
    for log, chosen, count, k in [("optimization", "chosen", 212, 10), ("tactics", "tactics", 135, 14)]:
        data = read_csv(folder / f"{log}.csv")
        assert len(data) == count
        best = max((r for r in data if r["stage"] == "validation"), key=lambda r: float(r["score"]))
        assert list(map(int, list(best.values())[-k:])) == json.loads(
            (folder / f"{chosen}.json").read_text()
        )
        if log == "tactics":
            for r in data:
                n = 2 * int(r["pairs"])
                assert int(r["wins"]) + int(r["draws"]) + int(r["losses"]) == n
                assert float(r["score"]) == (int(r["wins"]) + 0.5 * int(r["draws"])) / n
    trained = read_csv(folder / "endfit.csv")
    prior = json.loads((folder / "chosen.json").read_text())
    assert 129 <= len(trained) <= 138
    for k in range(8):
        group = [r for r in trained if r["stage"] == str(k)]
        assert [int(r["candidate"]) for r in group] == list(range(16))
        assert list(map(int, list(group[0].values())[-10:])) == prior
        assert all(
            (int(r["start"]), int(r["n"]), int(r["cap"])) == (130001 + k * 24, 24, 900) for r in group
        )
    val = trained[128:]
    assert all(
        (r["stage"], int(r["start"]), int(r["n"]), int(r["cap"])) == ("validation", 140001, 96, 1500)
        for r in val
    )
    assert list(map(int, list(val[0].values())[-10:])) == prior
    for r in trained:
        assert abs(float(r["score"]) - 0.75 * float(r["mean"]) - 0.25 * float(r["early"])) < 1e-8
    picked = max(val, key=lambda r: float(r["score"]))
    assert list(map(int, list(picked.values())[-10:])) == json.loads(
        (folder / "durable.json").read_text()
    )
    if (folder / "durable.json").read_text() == (folder / "chosen.json").read_text():
        fingerprints = {}
        for r in unpack(folder / "trials.csv.gz", SINGLE):
            if r["variant"].startswith("stress-"):
                name = r["variant"].split("-")
                key = (r["seed"], r["scenario"], name[2])
                fingerprints.setdefault(key, []).append((r["digest"], r["locks"], r["status"]))
        assert len(fingerprints) == 384 and all(
            len(v) == 2 and v[0] == v[1] for v in fingerprints.values()
        )
    for phase, prefix, count in [("sold", "", 25), ("challenge", "challenge-", 27)]:
        archived = [
            r
            for r in unpack(folder / "matches.csv.gz", PAIRS)
            if r["phase"] == phase and r["b_profile"] == "Sold" and r["b_status"] == "unreachable"
        ]
        poses = read_lines(folder / (prefix + "routes.jsonl"))
        checks = read_lines(folder / (prefix + "kicks.jsonl"))
        assert len(archived) == len(poses) == len(checks) == count
        for r, s, c in zip(archived, poses, checks, strict=True):
            assert (
                (r["seed"], r["swapped"], r["b_selections"])
                == (s["seed"], s["swapped"], s["selections"])
                == (c["seed"], c["swapped"], c["selections"])
            )
            assert (r["a_digest"], r["b_digest"]) == (s["aDigest"], s["bDigest"])
            assert s["move"]["location"]["type"] == c["kind"]
            assert s["oneHigher"] == s["twoHigher"] == s["anyFinish"] == "unreachable"
            assert c["nativeAndHalves"] != "unreachable" or (
                c["freeAnchor"] == "unreachable" and c["boundedAnchor"] != "unreachable"
            )
    model = json.loads((folder / "ranker.json").read_text())
    scores = read_csv(folder / "ranking.csv")
    assert len(model["fields"]) == len(model["weights"])
    assert scores[-1]["stage"] == "test" and float(scores[-1]["alpha"]) == model["alpha"]
    print(
        "Checked regression probes, feature tables, move generation, browser launches and frozen fits."
    )


def reserve(folder):
    """Paired outcomes for a separate prospective test of the hindsight idea."""
    records = read_lines(folder / "reserve.jsonl.gz")
    arms = ["control", "seven", "five", "late"]
    seeds = range(170001, 170257)
    assert [(r["seed"], r["arm"]) for r in records] == [(k, a) for k in seeds for a in arms]
    groups = defaultdict(list)
    for r in records:
        groups[r["arm"]].append(r)
        assert r["status"] in {"rise-out", "block-out", "lock-out", "cap"}
        assert r["status"] != "cap" or r["locks"] == 2000
        assert 0 < r["locks"] == r["checked"] <= 2000
        assert r["missing"] == r["different"] == 0
        assert 0 <= r["changed"] <= r["unsafe"] <= r["eligible"] <= r["locks"]
        assert 0 <= r["extra"] < r["nodes"]
        assert bool(r["unsafe"]) == bool(r["extra"])
        assert len(r["digest"]) == 24
        assert len(set(r["initialQueue"])) == len(r["initialQueue"]) == 6
        if r["arm"] == "control":
            assert r["eligible"] == r["unsafe"] == r["changed"] == r["extra"] == 0
        if r["changed"]:
            assert (12 if r["arm"] == "late" else 5) <= r["t0"] <= r["locks"]
        else:
            assert r["t0"] is None
    result = []
    for arm in arms:
        pairs = list(zip(groups[arm], groups["control"], strict=True))
        for a, b in pairs:
            assert a["seed"] == b["seed"] and a["initialQueue"] == b["initialQueue"]
            if not a["changed"]:
                for k in ("locks", "status", "lines", "digest"):
                    assert a[k] == b[k]
                assert a["nodes"] - a["extra"] == b["nodes"]
            else:
                assert a["digest"] != b["digest"]
                assert a["t0"] <= b["locks"]
        values = [a["locks"] - b["locks"] for a, b in pairs]
        caps = [int(a["status"] == "cap") - int(b["status"] == "cap") for a, b in pairs]
        lo, hi = interval(values)
        lcap, hcap = interval(caps)
        games = groups[arm]
        total = sum(a["locks"] for a in games)
        result.append(
            dict(
                arm=arm,
                games=len(games),
                locks=total,
                complete=sum(a["status"] == "cap" for a in games),
                rise=sum(a["status"] == "rise-out" for a in games),
                blocked=sum(a["status"] == "block-out" for a in games),
                hidden=sum(a["status"] == "lock-out" for a in games),
                mean=total / len(games),
                delta=st.mean(values),
                low=lo,
                high=hi,
                longer=sum(v > 0 for v in values),
                tied=values.count(0),
                shorter=sum(v < 0 for v in values),
                capChange=st.mean(caps),
                capLow=lcap,
                capHigh=hcap,
                changedGames=sum(a["changed"] > 0 for a in games),
                eligible=sum(a["eligible"] for a in games),
                unsafe=sum(a["unsafe"] for a in games),
                changed=sum(a["changed"] for a in games),
                extraPerLock=sum(a["extra"] for a in games) / total,
                perLock=sum(a["nodes"] for a in games) / total,
                mismatches=sum(a["different"] + a["missing"] for a in games),
            )
        )
    return result


def hazard(folder):
    """Prospective soft-cost test with fresh controls and a disjoint seed block."""
    [test] = read_lines(folder / "hazard-check.jsonl")
    assert test["boards"] == 128
    assert test["lifts"] == 128 * 7 * 7 and test["overflow"] + test["blocked"] < test["lifts"]
    assert test["overflow"] == 1960 and test["blocked"] == 432
    assert test["tests"] == 128 * 8 * 15 * 6 * 4 and test["positive"] == 123213
    return hazard_results(folder, "hazard", range(180001, 180257), [0, 8, 2, 32], 2000)


def long(folder):
    return hazard_results(folder, "long", range(200001, 200513), [0, 2], 5000)


def hazard_results(folder, name, seeds, arms, cap):
    records = read_lines(folder / f"{name}.jsonl.gz")
    assert [(r["seed"], r["price"]) for r in records] == [(i, a) for i in seeds for a in arms]
    groups = defaultdict(list)
    for r in records:
        assert 0 < r["locks"] == r["checked"] <= cap and r["nodes"] > 0
        assert r["status"] in {"cap", "rise-out", "lock-out", "block-out"}
        assert r["status"] != "cap" or r["locks"] == cap
        assert r["different"] == r["missing"] == 0
        assert len(r["digest"]) == 24
        assert len(set(r["initialQueue"])) == len(r["initialQueue"]) == 6
        groups[r["price"]].append(r)
    out = []
    for arm in arms:
        pairs = list(zip(groups[arm], groups[0], strict=True))
        games = groups[arm]
        for a, b in pairs:
            assert a["seed"] == b["seed"] and a["initialQueue"] == b["initialQueue"]
            if a["digest"] == b["digest"]:
                assert all(a[k] == b[k] for k in ("locks", "status", "lines"))
        values = [a["locks"] - b["locks"] for a, b in pairs]
        caps = [int(a["status"] == "cap") - int(b["status"] == "cap") for a, b in pairs]
        lo, hi = interval(values)
        clo, chi = interval(caps)
        total = sum(r["locks"] for r in games)
        out.append(
            dict(
                price=arm,
                games=len(games),
                locks=total,
                complete=sum(a["status"] == "cap" for a in games),
                rise=sum(a["status"] == "rise-out" for a in games),
                blocked=sum(a["status"] == "block-out" for a in games),
                hidden=sum(a["status"] == "lock-out" for a in games),
                mean=total / len(games),
                delta=st.mean(values),
                low=lo,
                high=hi,
                longer=sum(v > 0 for v in values),
                tied=values.count(0),
                shorter=sum(v < 0 for v in values),
                capChange=st.mean(caps),
                capLow=clo,
                capHigh=chi,
                changedGames=sum(a["digest"] != b["digest"] for a, b in pairs),
                perLock=sum(a["nodes"] for a in games) / total,
                mismatches=sum(a["different"] + a["missing"] for a in games),
            )
        )
        if cap == 5000:
            out[-1]["worstQuarter"] = st.mean(sorted(a["locks"] for a in games)[: len(games) // 4])
            for n in (500, 1000, 2000, 5000):
                out[-1][f"alive{n}"] = sum(
                    r["locks"] > n or (r["locks"] == n and r["status"] == "cap") for r in games
                )
            assert out[-1]["alive5000"] == out[-1]["complete"]
    return out


def meter(folder):
    """First-turn safety and advance warning use actual announced packets."""
    records = read_lines(folder / "meter.jsonl.gz")
    assert [(r["seed"], r["lead"]) for r in records] == [
        (s, a) for s in range(190001, 190257) for a in (0, 1, 2)
    ]
    groups = defaultdict(list)
    for r in records:
        assert 0 < r["checked"] == r["locks"] <= 2000 and r["different"] == r["missing"] == 0
        assert r["status"] in {"cap", "rise-out", "lock-out", "block-out"}
        assert r["status"] != "cap" or r["locks"] == 2000
        assert 0 <= r["early"] + r["now"] <= r["retries"] <= r["notices"] <= r["locks"]
        assert 0 <= r["extra"] < r["nodes"] and len(r["digest"]) == 24
        assert bool(r["first"]) == bool(r["early"] + r["now"])
        assert bool(r["retries"]) == bool(r["extra"])
        assert r["lead"] == 2 or r["early"] == 0
        assert r["lead"] > 0 or r["notices"] == 0
        groups[r["lead"]].append(r)
    for a, b, c in zip(groups[0], groups[1], groups[2], strict=True):
        assert a["initialQueue"] == b["initialQueue"] == c["initialQueue"]
        assert len(set(a["initialQueue"])) == len(a["initialQueue"]) == 6
        for v in (b, c):
            if v["first"] is None:
                assert all(a[key] == v[key] for key in ("digest", "lines", "status", "locks", "grayIn"))
                assert a["nodes"] == v["nodes"] - v["extra"]
            else:
                assert 1 <= v["first"] <= a["locks"] and a["digest"] != v["digest"]
        if b["first"] is not None:
            assert b["first"] == a["locks"] < b["locks"] and a["status"] in {"rise-out", "block-out"}
        if not c["early"]:
            assert c["digest"] == b["digest"]
    out = []
    for lead, ref in ((0, 0), (1, 0), (2, 0), (2, 1)):
        games = groups[lead]
        pairs = list(zip(games, groups[ref], strict=True))
        values = [a["locks"] - b["locks"] for a, b in pairs]
        caps = [int(a["status"] == "cap") - int(b["status"] == "cap") for a, b in pairs]
        lo, hi = interval(values)
        clo, chi = interval(caps)
        total = sum(r["locks"] for r in games)
        out.append(
            dict(
                lead=lead,
                reference=ref,
                games=len(games),
                locks=total,
                complete=sum(a["status"] == "cap" for a in games),
                rise=sum(a["status"] == "rise-out" for a in games),
                blocked=sum(a["status"] == "block-out" for a in games),
                hidden=sum(a["status"] == "lock-out" for a in games),
                mean=total / len(games),
                delta=st.mean(values),
                low=lo,
                high=hi,
                longer=sum(v > 0 for v in values),
                tied=values.count(0),
                shorter=sum(v < 0 for v in values),
                capChange=st.mean(caps),
                capLow=clo,
                capHigh=chi,
                changedGames=sum(a["digest"] != b["digest"] for a, b in pairs),
                notices=sum(a["notices"] for a in games),
                retries=sum(a["retries"] for a in games),
                early=sum(a["early"] for a in games),
                now=sum(a["now"] for a in games),
                perLock=sum(a["nodes"] for a in games) / total,
                extraPerLock=sum(a["extra"] for a in games) / total,
                mismatches=sum(a["different"] + a["missing"] for a in games),
            )
        )
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", type=Path, default=Path(__file__).resolve().parents[1] / "evidence")
    p.add_argument("--new", type=Path, help="Write recalculated tables into a new directory")
    args = p.parse_args()
    if not __debug__:
        p.error("Enable Python assertions")
    check_probes(args.source)
    if args.new:
        args.new.mkdir(parents=True, exist_ok=False)
    for fn in (
        ceiling,
        pilots,
        escapes,
        marathon_escapes,
        rescues,
        reserve,
        hazard,
        long,
        meter,
        browser,
        worker,
    ):
        records = fn(args.source)
        name = fn.__name__ + ".csv"
        result = csv_text(records)
        if args.new:
            (args.new / name).write_text(result)
        else:
            assert (args.source / name).read_text() == result, name
        print(name, len(records), "rows")


if __name__ == "__main__":
    main()
