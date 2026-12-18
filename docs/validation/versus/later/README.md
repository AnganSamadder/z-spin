# Versus with and without a visible attack meter

The new player earned **56.15% of the points in Duel** and **57.13% with the meter hidden** against the previous player. The first version that rewarded attacks had lost most of its advantage with the meter hidden. This time the advantage appeared in both conditions. Each involved 512 new seeds and two games per seed.

## What changed

A field with easy access to the first garbage gap gets extra credit for space beside it and a clear path to the next gap. The engine discounts a deep well only when an I is nearby. With zero previews the attack reward stays in place and the board score shifts toward a safer surface. When evaluating future T pieces the search can consider every landing available from spawn. The game separately checks how to reach the selected position with real inputs.

I tested the field changes first. The [public Duel pilot](pilot-transfer-strong5battle.jsonl.gz) scored 55.86% and the [Live pilot](pilot-transfer-strong5rush.jsonl.gz) scored 49.80%. Adding the extra T landings to this version scored [54.49%](pilot-allturns-battlestrong.jsonl.gz) against the same field score with the old T search. That 95% interval ran from 49.61% to 59.38%. The combined results below are clearer than the evidence for that change on its own. Files starting with `pilot-` belong to these earlier checks.

## Test on fresh seeds

The primary question was Strong Duel with five previews. I fixed the two binaries before running the comparison. The host timed no moves, spent the same configured search budget on each player, swapped starting sides and stopped at 350 locks per player. Live uses a simulated 5 pieces per second for both players. A draw counts half. The 95% intervals use 10,000 bootstrap samples of seed pairs. The secondary intervals are descriptive, with no adjustment for multiple comparisons.

| Game | First seed | Pairs | Wins / draws / losses | Points | 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Strong Duel](strong5battle.jsonl.gz) | 284001 | 512 | 461 / 228 / 335 | 56.15% | 53.47–58.74% |
| [Strong Duel, hidden meter](strong5hidden.jsonl.gz) | 284601 | 512 | 567 / 36 / 421 | 57.13% | 54.00–60.21% |
| [Strong Live](strong5rush.jsonl.gz) | 285201 | 384 | 227 / 395 / 146 | 55.27% | 52.73–57.75% |
| [Max Duel](max5battle.jsonl.gz) | 285801 | 256 | 248 / 77 / 187 | 55.96% | 52.15–59.77% |
| [Max Duel, hidden meter](max5hidden.jsonl.gz) | 286401 | 256 | 271 / 14 / 227 | 54.30% | 50.10–58.50% |
| [Quick Duel](quick5battle.jsonl.gz) | 287001 | 256 | 287 / 61 / 164 | 62.01% | 58.11–65.92% |
| [Strong Duel, no previews](strong0battle.jsonl.gz) | 287601 | 192 | 304 / 0 / 80 | 79.17% | 75.00–83.33% |
| [Strong Duel, one preview](strong1battle.jsonl.gz) | 288201 | 192 | 253 / 1 / 130 | 66.02% | 61.33–70.96% |
| [Strong Duel, two previews](strong2battle.jsonl.gz) | 288801 | 192 | 245 / 11 / 128 | 65.23% | 60.55–69.79% |

The game verified all 1,791,357 locks and 6,044,835 commands across 5,504 games. On the primary series, the new player sent 0.689 rows per piece and received 0.317 rising rows per piece. The previous player sent 0.644 and received 0.335. The hidden and visible tests use different seeds, so the difference between the two percentages cannot isolate the effect of showing the meter. These are self-play results under local rules. See [opponents](../../arena/README.md) for the separate external comparisons.

## How much time did the moves take?

I used the integrated build with the new practice styles to play 76 archived games again. The outcomes, lock counts, digests and work counters matched on all 24,473 locks. In 48 of the games I kept both players' observations and timed each version on the exact same boards. Each full set ran twice, alternating order. The measurements use Node thread CPU time, including the JavaScript call into WebAssembly. They exclude path verification, transport and drawing.

| Strong, five previews | Positions | Previous | Integrated |
| --- | ---: | ---: | ---: |
| Visible meter | 9,824 | 1.298 ms | 1.414 ms |
| Hidden meter | 5,732 | 1.259 ms | 1.309 ms |

The [timing records](positions.jsonl.gz) hold both passes in microseconds. A is the control. The [rerun script](integrated.cjs) takes a compatible control binary, a candidate binary and this folder. For the recorded timing I used the v36 control and v38 integration. The original self-play used v36 and v36u. The machine was handling other experiments. Recheck timing on the device you care about.

## Recalculate from the saved games

From `tetris` run the following. Each series contains both original binary hashes and all seeds.

```sh
d=../docs/validation/versus/later
for series in "$d"/quick*.jsonl.gz "$d"/strong*.jsonl.gz "$d"/max*.jsonl.gz
do
    node bench/selfplay.cjs "$series"
done
```
