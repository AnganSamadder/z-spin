# Faster decisions from the same search

**The measured games used 10.63% less CPU time on the planner thread**, including host work. The 95% interval was 8.98–11.46%. Each of 54 seeds ran four times under each build, alternating execution order. The [paired records](game-v97packed.jsonl.gz) cover 21,688 timed planner calls and 21,860 verified locks per build. [Summary and intervals](game-v97packed.json)

| Workload | Thread CPU saved | 95% interval | p95 per request, before → after |
|---|---:|---:|---:|
| Survival | 12.18% | 11.71–12.52% | 16.91 → 14.74 ms |
| Pressure | 12.22% | 11.70–12.59% | 18.74 → 16.30 ms |
| Max continuation | 12.52% | 12.00–12.97% | 23.64 → 20.58 ms |
| Other styles | 0.32% | −0.40–0.98% | 3.03 → 2.99 ms |

These groups overlap. The other styles show no clear gain. The release WASM grew by 3,034 bytes. CPU time comes from Node on this workstation. Real browser deadlines can allow the faster build to search another layer.

## What changed

The [patch](packed.patch) reuses the first five garbage gaps, handles several full rows together in the six-row fast path and avoids reconstructing a landing when its cost already rules it out. A cached low stack with clear spawn space also needs fewer checks. Tests cover clears above garbage, narrow searches and Blind rises. The earlier full scan remains available when the shortcut does not apply.

The original [study package](price-study.tar.gz) used v86pre. By v96review, version 7 clock requests for five previews and selector 21 had been retired. Both builds rejected old fixture 194. I kept the rejection check and [updated the comparison](harness.patch) to use the supported three and four previews with selector 18. The [equality test](equality-v97packed.json) matched 8,944 outputs, including 572 transferred time limits. The [interruption test](sweep-v97packed.json) checked 5,124 Max and 377 Blind cutoff points. These comparisons cover ordered replies and work counters. They cannot rule out every possible difference.

## Reproduce the historical comparison

Use the [version archive](../../history/README.md) to restore v96review and v97check to distinct folders. The measured build was labelled v97packed. The final v97check adds a Rust regression test and has the same release WASM. Set `BASE` and `NEW` to absolute paths to the two roots, each with a usable game dependency directory and the matching WASM.

```sh
export BASE NEW
study=$PWD
work=$(mktemp -d)
tar -xzf "$study/price-study.tar.gz" -C "$work"
cd "$work/speed86"
patch --batch --fuzz=0 -p1 < "$study/harness.patch"
node equality.cjs > equality.json
node sweep.cjs > sweep.json
node paired.cjs game | gzip -n -1 > game.jsonl.gz
python3 summarize.py game.jsonl.gz > game.json
```

Keep the machine free of other heavy tests during the timing run. The original integrated comparison pinned the Node processes to logical CPU 15.
