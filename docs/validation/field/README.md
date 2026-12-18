# What does it cost to clear the next five gaps?

Strong Survival lived 195 pieces longer on average when it could see incoming waves. In Blind survival the results were inconclusive. At the 4,000-piece cap the newer player finished three fewer Blind games.

The [scoring change](evaluation.diff) charges for the work of opening the first five gaps already on the field. If one row covers two gaps, it charges only once for the missing cells in that row. Deep channels that demand an upright I also cost more. The experiment included new weights, so it measures the combined effect. It never used private warnings or the gaps in future waves. Finesse kept its own weights.

## Five previews

I ran both WebAssembly builds in the same TypeScript host with the Strong profile, deterministic search work, cache reuse within games and no time limit per decision. Survival and Blind used seeds 218401–218656 with a cap of 4,000 pieces. The other three modes used 218401–218528 with a cap of 2,000. Mean survival includes losses and stops at the cap. The final column gives the average of the shortest quarter of games within each build. Different games can fall into that quarter.

| Mode | Completed before → after | Mean before → after | Paired difference, 95% interval | Shortest quarter before → after |
|---|---:|---:|---:|---:|
| Survival | 118 → 138 | 2,726 → 2,921 | +195 [23, 371] | 717 → 829 |
| Blind survival | 68 → 65 | 2,146 → 2,177 | +31 [−138, 206] | 454 → 452 |
| Torrent | 0 → 2 | 469 → 675 | +206 [130, 284] | 237 → 288 |
| Climb | 0 → 0 | 199 → 202 | +3.7 [1.8, 5.7] | 188 → 188 |
| Flood | 126 → 128 | 1,987 → 2,000 | +13 [0, 34] | 1,949 → 2,000 |

The extra 20 Survival completions came from 45 newly saved games and 25 losses on previously successful seeds. Both the gains and the regressions matter. A cap limits how much an early lead can show up in the mean. These results say little about the length of a game after that cap.

## Reproduce the comparison

From the repository root, substitute the mode name from the file list for `burst` to run another pair. The [comparison tool](../../../tetris/bench/compare.cjs) checks the pairing and placement counts and resamples seed differences 10,000 times. Intervals apply to each comparison separately. The modes reuse queues.

```sh
node tetris/bench/compare.cjs docs/validation/field/burst-5-{before,after}.jsonl.gz
```

The archives hold per-game measurements from v19 and v20. The [patch](evaluation.diff) records the score change between those two builds. Later changes to search and timing can alter the result of replaying these seeds today.

## Shorter previews

I also replayed 96 seeds (218701–218796) for each queue length through 1,200 pieces with the same v19 and v20 engines. With no previews the largest gain was in Survival, where the next rise is public. Across the Blind trials with one to four previews the estimates were too imprecise to tell which engine did better.

| Previews | Survival mean before → after | Change, 95% interval | Blind mean before → after | Change, 95% interval |
|---:|---:|---:|---:|---:|
| 0 | 331 → 465 | +134 [66, 203] | 334 → 396 | +61 [8, 119] |
| 1 | 699 → 751 | +52 [−17, 120] | 633 → 630 | −3 [−91, 83] |
| 2 | 929 → 973 | +44 [−28, 118] | 828 → 832 | +5 [−68, 80] |
| 3 | 976 → 1,086 | +110 [51, 174] | 884 → 916 | +32 [−44, 108] |
| 4 | 1,035 → 1,093 | +59 [16, 104] | 980 → 1,014 | +34 [−27, 96] |

Use the command above with `burst-0` through `burst-4` or `blind-0` through `blind-4`. Each row is a fresh comparison of the two builds at that preview setting. These are exploratory comparisons with overlapping seeds.
