# How long can it keep digging?

In **Flood**, Survival Strong reached 6,000 pieces on all 64 new seeds. Four rows rise every eight locks, including after a clear. In **Survival**, the amount and the interval vary. One bad run ended after 64 pieces. Replaying a single decision bought another 22.

## Play the difference

Open **Replays** and choose the built-in comparison. It starts immediately before piece 42. Step once. A keeps a lower stack. B swaps for J and stacks it high on the right. Jump to the first ending. A runs out of space at 64. B digs two more rows by then and lasts until 86. The same seed supplies the same pieces and holes. Hold can change when a particular piece appears.

[Replay A](../../../tetris/public/runs/first.zspin) and [Replay B](../../../tetris/public/runs/second.zspin) work individually as well. Open either replay and take over at any live position to test a third line. For other comparisons choose two single-player recordings with matching modes and seeds. The player steps by piece, interpolates inputs within each piece and stops advancing the shorter recording when it ends. It ignores elapsed time and who pressed each button when locating the first different command. A partial last piece counts as a step.

## Searching the loss

In seed 252121, 44 garbage rows rose by the 64th lock. The player dug 24. For each of the final 23 pieces, I branched at spawn and tried a different landing, then let the same Strong player continue through lock 80. Each control kept the original landing and used the same continuation policy. Every control lost at 64.

| Decision changed | Alternate placements | Lasted past 64 | Still alive after 80 |
|---|---:|---:|---:|
| 50–64 | 592 | 0 | 0 |
| 44–49 | 250 | 7 | 0 |
| 43 | 50 | 5 | 0 |
| 42 | 50 | 4 | 1 |
| All | 942 | 16 | 1 |

The test enumerates reachable placements using the [independent grid](../../../tetris/test/oracle/reference.cjs). It skips the original cells, requires a safe next spawn under public information, checks each route through the game and counts one verified route per hold choice and footprint. The first attempt used a private script with [per-turn counts](branches.jsonl). The [public command](../../../tetris/bench/branch.cjs) repeated the result with [explicit controls](recheck.json). The path on piece 42 was `hold, move_to_right, rotate, hard_drop`. I continued that path beyond the test limit to record the ending. The best change on piece 43 lasted until the 80th lock but died on that lock.

This exercise uses hindsight. It cannot establish that B was the right decision given only the next warning, or that all earlier choices failed. A different continuation or a change to two decisions might do better.

## Long Flood runs

[All 64 end-of-game records](flood-6000.jsonl.gz) are from the WebAssembly build with SHA-256 `db8f893a66c615552ceb755eaedc0199b63e215a56434ab6fc2a758aed44ea72`. I used contiguous new seeds 254501 through 254564, five previews and the public warning. Each game used deterministic work limits. The game verified the first choice on 384,000 placements and executed 1,244,903 controls. No placement needed a different candidate. The planner widened the search 374,459 times and scored 12,368,060,573 placements. The median of the 64 game-level 95th-percentile search times was 2.98 ms in Node. Live play has a clock and can make different choices.

64 of 64 reached 2,000, 4,000 and 6,000. The three checkpoints follow the same games. A 95% Wilson interval for the proportion surviving 6,000 is 94.3% to 100% if these seeds behave like independent samples. The limit prevents an estimate of how long an average run would last. The results apply to the four-in-eight schedule. The total of 191,576 rows dug out of 192,000 received includes no credit for line clears that removed only ordinary pieces.

## Repeat after a build

From `tetris`, use a fresh output path for the alternate replay. The solver refuses to overwrite an existing save. More recent builds may make different choices.

```sh
npm run build
node bench/branch.cjs public/runs/first.zspin --back 23 --through 80 --save retry.zspin
node bench/play.cjs --profile Survival --quality strong --mode flood \
  --seed 254501 --games 64 --limit 6000 --previews 5 --budget 0 > flood.jsonl
```
