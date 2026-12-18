"""Second implementation, using SQLite grouping and joins, no study imports."""

import csv
import gzip
import sqlite3
import sys
from pathlib import Path

db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
if not __debug__:
    raise SystemExit("Run the checks with assertions enabled")
d = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "evidence"

run = db.execute


def load(name, compressed=False):
    p = d / (name + ".csv" + (".gz" if compressed else ""))
    with (gzip.open if compressed else open)(p, "rt", encoding="utf-8", newline="") as f:
        rr = csv.reader(f)
        names = next(rr)
        assert all(k.replace("-", "_").isidentifier() for k in names)
        run('create table "' + name + '" (' + ",".join('"' + k + '"' for k in names) + ")")
        db.executemany('insert into "' + name + '" values (' + ",".join("?" for k in names) + ")", rr)


for t in ["trials", "matches"]:
    load(t, True)
for t in ["summary", "paired", "versus", "match-deltas", "endurance"]:
    load(t)
run("create unique index trial on trials(phase,variant,scenario,profile,seed)")
run("create unique index duel on matches(phase,series,seed,swapped)")


def same(a, b):
    if a == b:
        return
    assert a is not None and b is not None and abs(float(a) - float(b)) <= 0.00000051, (a, b)


def check(key, actual, expected):
    data = {}
    for row in run(actual):
        k = tuple(row[x] for x in key.split())
        assert k not in data
        data[k] = dict(row)
    n = 0
    for row in run('select * from "' + expected + '"'):
        k = tuple(row[x] for x in key.split())
        a = data.pop(k)
        for name in a:
            try:
                same(a[name], row[name])
                n += 1
            except (KeyError, AssertionError, ValueError):
                print("Mismatch", k, name, a[name], row[name])
                raise
    assert not data, list(data)[:3]
    print(expected, n, "fields")


run(
    """create view trials_ok as select *,case when scenario in ('dig10','dig16') then status='dug' else status='cap' end ok from trials"""
)
check(
    "phase variant profile scenario",
    """select phase,variant,profile,scenario,min(seed+0) start,count(*) games,max("limit"+0) cap,sum(ok) complete, avg(ok) rate,avg(locks) meanLocks,
sum(status='block-out') blockOut,sum(status='hold-out') holdOut,sum(status='lock-out') lockOut,sum(status='rise-out') riseOut,
sum(locks) locks,sum(lines) lines,sum(quads) quads,4.0*sum(quads)/max(1,sum(lines)) quadLineShare,sum(spins) spins,sum(perfect) perfect,sum(grayOut) grayRowsOut,sum(grayIn) grayRowsIn,sum(checked) checked,sum(different) different,sum(missing) missing,sum(desyncs) desyncs
from trials_ok group by phase,variant,profile,scenario""",
    "summary",
)
for r in run("select * from paired"):
    assert r["metric"] in ["complete", "locks", "mismatchGame", "spins"]
    metric = {"complete": "ok", "mismatchGame": "(different>0)"}.get(r["metric"], r["metric"])

    def term(name):
        return "(" + name + ".different+0>0)" if metric.startswith("(") else name + "." + metric

    spec = f"""select a.seed,{term("a")}-{term("b")} diff from trials_ok a join trials_ok b using(phase,scenario,seed)
    where a.phase=? and a.variant=? and a.profile=? and b.variant=? and b.profile=? and a.scenario=?"""
    v = run(
        f"select count(*),avg(diff),sum(diff>0),sum(diff=0),sum(diff<0) from ({spec})",
        tuple(r[k] for k in ["phase", "variant", "profile", "baseline", "control", "scenario"]),
    ).fetchone()
    for k, n in zip("games difference higher equal lower".split(), v, strict=True):
        same(r[k], n)
print("paired OK")
run(
    """create view scores as select *,case when winner=a_profile then 1.0 when winner=b_profile then 0.0 when winner='draw' then 0.5 end awarded from matches"""
)
run(
    """create temp table both as select phase,series,seed,avg(awarded) earned from scores group by phase,series,seed having count(awarded)=2"""
)
check(
    "phase series",
    """select phase,series,count(*) games, sum(awarded=1) aWins,sum(awarded=0) bWins,sum(awarded=0.5) draws,sum(awarded is null) invalid,
sum(a_status='cap' and b_status='cap') capDraws, pair.n pairs,pair.mean aScore, sum(a_locks) a_locks,sum(b_locks) b_locks,sum(a_spins) a_spins,sum(b_spins) b_spins,1.0*sum(a_sent)/sum(a_locks) a_sentPerLock,1.0*sum(b_sent)/sum(b_locks) b_sentPerLock, 1.0*sum(awarded)/count(*) allInvalidLost,1.0*sum(ifnull(awarded,1))/count(*) allInvalidWon
from scores join (select phase,series,count(*) n,avg(earned) mean from both group by phase,series) pair using (phase,series) group by phase,series""",
    "versus",
)
for r in run('select * from "match-deltas"'):
    z = run(
        """select count(*),avg(a.earned),avg(b.earned), avg(a.earned-b.earned) from both a join both b using(phase,seed)
      where a.phase=? and a.series=? and b.series=?""",
        (r["phase"], r["test"], r["baseline"]),
    ).fetchone()
    for k, n in zip("pairs a b difference".split(), z, strict=True):
        same(r[k], n)
print("paired matches OK")
for r in run("select * from endurance"):
    n, passed = run(
        """select count(*),sum(locks+0>? or (locks+0=? and status='cap')) from trials where variant=? and scenario=?""",
        (int(r["checkpoint"]), int(r["checkpoint"]), r["variant"], r["scenario"]),
    ).fetchone()
    for k, t in [("games", n), ("survived", passed), ("rate", passed / n)]:
        same(r[k], t)
print("endurance OK")
print("solo games,locks", tuple(run("select count(*),sum(locks) from trials").fetchone()))
print(
    "matches,locks,invalids",
    tuple(run("select count(*),sum(a_locks+b_locks),sum(winner='invalid') from matches").fetchone()),
)
print(
    "sample sizes",
    list(map(tuple, run("select phase,count(*),count(distinct series) from matches group by phase"))),
)
