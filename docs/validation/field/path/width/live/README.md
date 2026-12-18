# Can the player keep up at 30 pieces a second?

**Yes on this desktop.** The lowest median rate across the six cases was 29.98 pieces per second for the earlier player and 29.99 for the wider player. Under 4× slowdown with four Torrent previews, the new worker used its fallback 35 times in 2,160 placements. It still reached exactly the untimed route 99.07% of the time.

I replayed all 144 games against the two tested builds. The 83,297 recorded inputs produced 25,309 verified placements. The browser and a fixed-work search in the corresponding build agreed on 25,250 routes. Comparing each player to itself avoids counting a deliberate policy change as a delivery error.

| Mode, previews | CPU slowdown | Route agreement, old → wider | Fallbacks | Late answers | Median game p95 between locks, ms |
|---|---:|---:|---:|---:|---:|
| Blind 3 | 1× | 100% → 100% | 0 → 0 | 0 → 0 | 34.40 → 35.10 |
| Blind 3 | 4× | 99.75% → 99.75% | 9 → 13 | 39 → 45 | 36.15 → 35.85 |
| Torrent 3 | 1× | 100% → 99.95% | 1 → 2 | 1 → 3 | 36.80 → 35.30 |
| Torrent 3 | 4× | 99.44% → 99.63% | 25 → 13 | 113 → 53 | 35.80 → 35.75 |
| Torrent 4 | 1× | 100% → 100% | 0 → 1 | 2 → 1 | 34.95 → 34.35 |
| Torrent 4 | 4× | 99.63% → 99.07% | 18 → 35 | 92 → 159 | 35.80 → 36.30 |

Every late decision still had to pass the normal move checks. A late or fallback move can agree with the untimed answer. These counts include startup. Timing percentiles omit the first 12 locks or the first fifth of the game, whichever is smaller.

The largest route loss was 0.55 percentage points. None of the [review thresholds](PLAN.md) tripped. The extra work is worthwhile in the [three settings with a survival benefit](../README.md). This short test measures timing, with just 12 games per setting. It cannot tell us which player lives longer.

## Interruptions

The first attempt on Torrent with four previews, seed 2310011, 4×, earlier engine, was cut off by a restart. Another attempt timed out during page load. Neither produced a recording. The repeat used the same seed and settings. After the memory pause I checked 47 complete recordings and summaries before continuing with trial 48. The final comparison includes all planned games, in their registered order. A separate monitor stopped during the run. The same capped test process continued, and I reattached monitoring.

The first report assumed 12 warmup locks in every game. On Blind seed 2310006, the players lost after 36 and 41 locks. The game correctly measured them with seven and eight warmup locks. I fixed the reporting assertion to follow the game's rule and kept both early losses at both speeds.

## Replay it

Restore [v97check and v99span](../../../../history/README.md) and install the dependencies. Build the Rollup bundles in both games. From this folder, set `BUILDS` to the absolute parent of the two versions. Use an empty working directory on a drive with space for test outputs.

```sh
export PYTHONDONTWRITEBYTECODE=1
HERE="$PWD"
TEMP_RUN=$(mktemp -d "$HOME/zspin-width.XXXXXXXX")
python3 unpack.py "$TEMP_RUN/raw"
for side in 0 1
do
    version=v97check
    if [ "$side" = 1 ]; then version=v99span; fi
    (cd "$BUILDS/$version/tetris" && node "$HERE/check.cjs" "$TEMP_RUN/raw" "$side") > "$TEMP_RUN/$side.log"
done
python3 report.py "$TEMP_RUN/raw" "$TEMP_RUN/0.log" "$TEMP_RUN/1.log" "$TEMP_RUN"
cmp "$TEMP_RUN/summary.json" summary.json
```

For a fresh measurement with Chromium installed, substitute `python3 run.py "$BUILDS/v97check" "$BUILDS/v99span" "$TEMP_RUN/raw"` for the unpack command and omit the final comparison. Expect clock measurements to change. The recorded runs used headless Chromium 158.0.8127.107. CPU throttling leaves touch devices, thermal throttling and a real display untested.

[Summary](summary.json) · [Compressed runs](records.jsonl.gz) · [WASM hashes in order](builds.json)
