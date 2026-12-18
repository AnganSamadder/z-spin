# Head to head after the movement repairs

I froze this comparison at 20:55 UTC on 13 December 2026. The earlier width test used an older referee and fewer seeds. This time the question is how a frozen Versus player fares in direct games on the repaired Z-Spin board. Measure original Cold Clear and Cold Clear 2 separately. A result here is specific to this referee, information and clock.

## Match rules

* Use [retained search](../../../../tetris/bench/arena.md#keep-earlier-search-work). Both sides see five pieces ahead and no pending meter. The same bag and garbage seeds play in both directions. Alternate which side starts each pair. Stop on a loss or after 350 turns. Keep simultaneous top-outs separate from games that reach the limit.
* Use Z-Spin v79w, Versus (`Tempo`), Max, width 80, depth six and a cooperative 4 ms target. Freeze the engine and commands through the primary series. Each seat gets a new process. Use one native worker, pause it between turns and charge its retained work. Pin both processes to logical CPU 17, one game at a time.
* First time 32 pairs per opponent on seeds 1290001–1290032. Start the native delays at 2,700 µs and 2,520 µs for CC1 and CC2, respectively. Use only average costs to calibrate. The windows for native divided by local are 0.90–1.10 on CPU and 0.85–1.15 on wall time. If a matchup misses, move its delay by the difference in mean CPU time per decision, rounded to the nearest 10 µs. If only wall time missed, use that difference instead. Limit each change to 25%. Retime on 1290101–1290132 and, if needed, 1290201–1290232. After three pilots keep the last setting. Report misses even if they first appear in the main sample.
* Use 1,068 new seeds, 1291001–1292068. Run both opponents on every group of twelve, reversing the opponent order in each new group. This gives 2,136 games per opponent. Keep a separate check on the finished game using 256 more pairs per opponent, 1293001–1293256, in groups of eight with the same delays. No choosing a test build by its results on those seeds. Pilot and repeat scores stay out of the primary estimate.

## What counts

Use wins plus half of draws per game on intact pairs. Report complete-pair timing, score and a 95% percentile interval from 10,000 resamples of whole seeds. Show raw counts, legal-game timing and the all-seed range if each disputed game were a loss or a win. A rejected landing is an invalid game. Do not award a victory for it. Treat each matchup and repeat separately.

Save native transcripts and traces and run the independent referee on them. Replay every compact game. Preserve partial attempts after an interruption, verify the hashes of completed games and finish only the missing seats from the original schedule. Keep clock overruns. No substitutions or stopping early on a favorable score.

## Binary hashes

```
80eafb04abc1f0f56b1cd9a37c91690be2c6677e8f85cdc7bab6ce3a6afb905f  v79w/z_spin_engine_bg.wasm
d273b4749fa2c0d420c2b0f4b441e792b57366a5ae48af58256ec930c074d7e1  cc-tbp
c2634f4e2d914d32cd08be90688026d3c009594dbdc348324bc748413ff4dde2  cold-clear-2
```

