# Will the piece fit through the opening?

**Strong Sprint with five previews cleared 40 lines in 100 pieces on 9,821 of 10,000 new deals.** The previous player did it on 9,800 of the same deals. Both completed all the races.

An I fits neatly on the left side of [this board](2500360.txt). Unfortunately it seals a pocket. The old estimate gave it a chance to finish on 27 of the 30 possible orders of the next two reveals. When we tried to play through the pocket, none worked. Taking an S out of Hold keeps 28 orders playable, including the one in this race.

The change is on **piece 93**. With eight pieces left, the planner can see the active piece, Hold and five previews. It allows a slide or turn under a ledge on the following move. When it looks at the last six pieces, it checks whether a useful placement can actually get past the roof. If a direct drop works, there is no need to explore extra movements. The planner keeps the search width, movement rules and scoring. Its actual moves were already checked by the game. This fixes some mistakes in what it expects to happen later.

## Results on deals 2530001 through 2540000

The minimum is 100 pieces. Forty rows require 400 cells and each piece brings four. Every 100-piece finish also cleared the field.

| Measure | Original | New |
|---|---:|---:|
| Finished in 100 pieces | 9,800 | 9,821 |
| Needed 101 | 196 | 175 |
| Needed 102 or more | 4 | 4 |
| Mean pieces | 100.0205 | 100.0183 |
| Commands per race | 239.2441 | 239.2963 |
| Mean planner CPU per race | 52.98 ms | 52.69 ms |
| Time choosing piece 93, 99th percentile | 7.55 ms | 5.01 ms |

Thirty-five races gained the minimum finish and 14 lost it. The net improvement was **0.21 percentage points** with a paired 95% interval of 0.073 to 0.347 points. The two-sided exact McNemar test gives p = 0.0038. The slight increase in commands fits within the [planned allowance](PLAN.md). The game executed 4,785,404 commands over 2,000,388 placements. The [independent movement check](../late/tools/host.cjs) ran on every lock. There were no interruptions or substitutions. These times came from the fixed-work runs in Node.

The [development report](DEVELOPMENT.md) explains the disagreement between the two older series and how we tested all 360,000 endings. We compared 18 variants on those deals, [chose one](SELECTION.md) and froze its [checksums](selected.sha256) before the confirmation. With the ordinary work limit, the estimate still missed 1,462 possible endings on those original boards. Any future position can run into that limit.

[New deals](held/fixed.jsonl.gz) · [Full results](held/fixed.summary.json) · [Development races](dev-step/fixed.summary.json) · [Movement audit](endings.json) · [Forecast change](v109step.patch)

## Play the difference on 93

In **Replays → Two ways to play → Compare two files** open A then B, and choose **Split**. With eight placements to go you can use one piece from Hold, and leave one behind. This is why the player still has to think about two hidden draws.

| Seed | A · original | B · updated | What happens on 93 |
|---|---|---|---|
| 2500360 | [103](replays/sprint-2500360-A.zspin) | [100](replays/sprint-2500360-B.zspin) | The I closes off four cells. Try Hold and two steps to the left. |
| 2531035 | [103](replays/sprint-2531035-A.zspin) | [100](replays/sprint-2531035-B.zspin) | The O against the left wall saves three placements. |
| 2530187 | [100](replays/sprint-2530187-A.zspin) | [101](replays/sprint-2530187-B.zspin) | Both take the I. Only the old player slides it to the left wall. |
| 2533124 | [100](replays/sprint-2533124-A.zspin) | [102](replays/sprint-2533124-B.zspin) | A takes the S to the right. B tries a T against the opposite wall. |

I replayed the demonstration and every race whose length changed. All 50 pairs agreed through 92 and diverged on 93. The 100 recordings use a demonstration pace of eight pieces per second. The [per-piece account](changes.json) includes the endings, visible pieces, routes, removed rows and hold slots. The [reconstruction](scripts/recreate.cjs) checked the whole decision history against the original hashes on both sides, then reloaded each game. All 10,057 placements matched the independent movement rules.

## Check the results

Unpack the [historical versions](../../../../history/README.md) onto disk and install the game dependencies. Set `ZSPIN_VERSIONS` to the absolute path of the folder containing the builds. Starting here, give `WORK` a fresh absolute path on disk.

```sh
set -eu
study=$PWD
mkdir "$WORK"
sha256sum --quiet -c SHA256SUMS
bash repeat-dev.sh "$WORK/development"
bash repeat-pair.sh "$WORK/tables"

# Regenerate both playable files for every example, then compare bytes.
node scripts/recreate.cjs "$ZSPIN_VERSIONS/v120verified" "$ZSPIN_VERSIONS/v121sprint" \
    "$WORK/replays" > "$WORK/changes.json"
cmp changes.json "$WORK/changes.json"
diff -qr replays "$WORK/replays"

# Recompute the movement check for all 30 pairs on each saved field.
mkdir "$WORK/entries"
cd "$WORK/entries"
tar -xzf "$study/endings.tar.gz"
python3 -B "$study/scripts/audit-ends.py" "$ZSPIN_VERSIONS/v109step" engine > proof.json
cmp proof.json "$study/endings.json"
```

To regenerate the games, prefix the second shell script with `GAMES=1` and use a new work directory. It runs on one available core by default. It skips the time fields when comparing a fresh run to the saved games. The development scripts also support `REBUILD=1` and `OPENINGS=1` to repeat the adaptive work from the extracted historical players. Adjust CPU numbers on a different machine. The [release patch](adopt.patch) applies to v120verified. Rebuild the engine afterward.

## Release checks

[Chromium at 30 pieces per second](../../../../latency/follow/README.md) delivered all 400 moves with the same inputs as an untimed solve on the updated player. With fourfold CPU slowdown, it matched 399 of 400. On an additional set of 258 configurations the integrated game made all 16,390 decisions as expected, using v109step for this preset and v120verified elsewhere. The direct replay check above uses all 50 pairs whose files are included here, with no timing comparison.
