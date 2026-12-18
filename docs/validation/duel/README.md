# What a second of warning buys you

**The additional warning produced no clear advantage in the first trial.** It scored 50.59% in 512 Live duels, with a paired 95% interval of 48.34–52.73%. We kept the timing information. The player can see it, and an arrival can change whether the next piece can spawn.

## Try the rule

Choose **Modes → Live duel**. Pick an opponent and a speed. The two sides can move at different rates. A gold segment means a row is on its way. A red segment means you can cancel it with a clear. Open **Move analysis → Duel exchange** to see both players' totals and the next delivery time. A hint or a single step stops both clocks while you study.

An attack spends its first rows canceling the ready queue. Any excess travels to the opponent for exactly 1,000 ms of game time. Multiple packets can cross. A clear delays the rise on that placement. An empty placement can raise at most six ready rows. At the exact millisecond a packet arrives it is already available. The first loss ends the match. Actions with the same timestamp use their order in the recording. Ordinary Duel still waits for one placement per player before exchanging attacks.

The planner sees the size and timing of announced packets through the visible search. It never sees unrevealed gaps. A delay in rendering can change the expected arrival count after the planner has answered. The player verifies the remaining route again against the current state before continuing. The replay verifier restores the time and packets at each branch.

## Two identical engines

The initial test used Versus on both sides, Strong, five previews and five pieces per second. We withheld only arrivals later than the next placement from one side. Both sides still saw all rows due at the next lock. The side with the longer forecast played both seats on seeds 262401–262656. Each seed supplied the same pieces in both games. Gaps followed the board's own stream. A fixed 60 Hz frame clock charged zero simulated time for search. A game that reached 70 seconds ended in a draw. The test used the first Live duel build, before the subsequent Versus changes.

| Seat with the longer forecast | Wins | Draws | Losses |
| --- | ---: | ---: | ---: |
| Left | 31 | 194 | 31 |
| Right | 33 | 196 | 27 |
| Both | 64 | 390 | 58 |

Each win scored one and each draw half. We resampled 256 whole seed pairs 10,000 times, keeping both seatings together. The difference between seats was small. 149 of the 256 pairs gave both policies equal points.

The [paired trials](pairs.jsonl.gz) contain 318,466 verified locks and 1,064,244 commands. Of 239,343 rows of attack, 78,456 canceled and 160,887 crossed the field. Ready and traveling rows still count at the end. A [separate set of 192 games](varied.jsonl.gz) varied styles, zero through five previews and playing speeds from 1 to 30. The independent movement and packet check covered another 48,857 placements and 152,446 commands. The second check shares the game's piece generator. It verifies the shape of a new gap without independently predicting its column.

## Real browser timing

[Twenty fresh Chromium runs](browser.jsonl.gz) covered another 6,119 locks and 19,789 actions. Each downloaded recording replayed. In the fourfold CPU slowdown test at 30 pieces per second on both boards, one player's Strong search fell back on 55 of 160 turns. The other did so on 46. A fallback means the fast answer passed verification and the second answer missed admission. Device performance, scheduler load and cold startup affect these counts. They do not measure the value of the longer forecast.

Run these commands from the repository root. The first checks the archived totals. The others generate fresh games using the current engine, so expect changed decisions.

```sh
node docs/validation/duel/report.cjs
node docs/validation/duel/report.cjs --play > /tmp/forecast-pairs.jsonl
cd tetris
node test/oracle/rush.cjs 192 strong > /tmp/varied-duels.jsonl
node bench/live.cjs --mode rush --seed 263019 --profile Tempo --opponent Tempo \
  --quality strong --previews 5 --limit 160 --pps 30 --rival-pps 30 --cpu 4
```

The historical WASM SHA-256 was `4950dc42528b83b7c4e5eb7567af57c9a0550e8f793242cd4ffe6f8f7bfd95b4`. The archived summaries check outcomes and row accounting. Rerunning [the independent referee](../../../tetris/test/oracle/rush.cjs) checks the inputs.

## What if we watched the other board?

[The public field study](public/README.md) compared five ways to read the other player. The selected predictor lost fewer games against ordinary Versus, but the increase in points fell short of the test target and disappeared against two other players. The game keeps the original policy.
