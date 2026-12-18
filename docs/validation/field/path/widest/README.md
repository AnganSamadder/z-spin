# Max with a public warning

**Keep the original Torrent setting for Max.** Giving Max the newer board evaluation saved CPU time and raised the observed mean. The confidence interval still includes a small loss. This missed the rule in the [plan](PLAN.md). The same change passed [two separate tests on Blind](../max/README.md).

Torrent shows the timing and size of each rise. The width at Max is 112. The engine can keep five first moves for a second, longer set of trials beyond the visible queue. All three players used the v109race WASM, [the checked options](options.jsonl), Survival, five previews and a fixed amount of work without a clock limit. Seeds 2620001–2620224 were matched across all three players. Each game stopped at a loss or 2,400 pieces. The [672 game records](torrent109), [controls](torrent109.json) and [analysis](torrent109-stats.json) contain 1,408,461 verified placements, with zero substituted targets or interrupted decisions.

| Player | Mean pieces | Shortest quarter, mean | Reached 2,400 | New evaluations per lock | Planner CPU, ms per lock |
|---|---:|---:|---:|---:|---:|
| Strong | 1,808.15 | 657.18 | 115 | 24,584 | 0.991 |
| Original Max | 2,201.18 | 1,604.73 | 187 | 152,570 | 5.571 |
| Max with fitted costs | 2,278.44 | 1,913.77 | 197 | 130,457 | 4.821 |

The fitted player gained **77.26** pieces per game, paired 95% interval **−5.14 to +161.38**. It lasted longer in 35 games and less time in 23. The remainder tied at the recorded horizon or on the same turn. It spent 13.5% less CPU time per placement. Its shortest quarter gained 309 pieces on average, also uncertain (−20.57 to +645.54). The original Max outlasted default Strong by 393.04 pieces (274.61 to 509.77), at 5.62 times the CPU cost per placement. These timings exclude drawing and the speed of worker delivery. The intervals come from 10,000 resamples of entire deals.

## Try the failures

On **2620187**, the [new evaluation](swings-torrent109/torrent109-2620187-fit.zspin) lost at 405 where the [original](swings-torrent109/torrent109-2620187-max.zspin) made it to 2,400. Neither player could keep the exact same history and save that position on 405. Two placements locked too high and the other 49 overflowed. The [in-game coach](swings-torrent109/torrent109-2620187-fit-save.zspin) found a way to stay alive through 413 by going back to 378.

On **2620216**, the [old player](swings-torrent109/torrent109-2620216-max.zspin) lasted 288 pieces and the [new one](swings-torrent109/torrent109-2620216-fit.zspin) reached 2,400. The losing position had 43 legal placements, all fatal. The [recovery](swings-torrent109/torrent109-2620216-max-save.zspin) diverges at 249. These are the largest swings in each direction. [The landing checks](swings-torrent109/cases.jsonl) use the actual recorded wave, then recheck every outcome against a grid implementation. [The saves](swings-torrent109/recoveries.jsonl) demonstrate a line through eight more pieces after each loss. There may be other saves closer to the loss.

## Recheck

For the statistics only, run `python3 -B analyze.py torrent109 | cmp - torrent109-stats.json` in this directory. To repeat the games and the landing checks use the [same instructions as for Blind](../max/README.md#reproduce-the-decisions), replacing both lists of trial names with `torrent109`. You only need archived versions v109race and v117credit. Both have the same WASM. Use the later host for its landing viewer. The [runner](repeat-max.sh) compares all output fields except the four timing measurements.
