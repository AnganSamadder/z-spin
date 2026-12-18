# One more real piece

**Quick survived 33.4% longer on average** over four pressure schedules with five previews. Both builds saw exactly the same pieces. The old one usually stopped its search after five placements. If Hold is already full, it can use all six. It also learned to tell the difference between a roof it can slide under and a space that costs real work to reach.

Try the [first Blind game](examples/blind-5-2851097-stock.zspin) and the [longer run](examples/blind-5-2851097-all.zspin) on 2851097. Stock loses on 53. The new player reaches the limit of 1,000. Now try [Stock](examples/blind-5-2851101-stock.zspin) and [the new player](examples/blind-5-2851101-all.zspin) on 2851101. This time the new player loses on 106 while Stock is still going at the cap. Jump to the last turn and use **Move analysis** to ask if the next piece could still have fit.

## Which idea paid off?

In the [screen](results/screen-summary.json), each candidate played the same 64 seeds across four schedules. One version kept nine boards between layers to fund an extra piece. That kept the maximum number of boards it could expand below the old limit. The full-width version cost more, but it met the [predeclared budget](PLAN.md) and won on average. Those 64 seeds have no part in the final estimate.

| Boards kept × layers | Access and hold prices | Mean pieces | Shortest quarter | Planner µs per move |
|---|---|---:|---:|---:|
| 12 × 5 | Off | 528.10 | 214.91 | 69.3 |
| 12 × 5 | On | 587.87 | 245.69 | 76.2 |
| 9 × 6 | Off | 590.88 | 248.11 | 61.3 |
| 9 × 6 | On | 682.91 | 320.94 | 67.5 |
| 12 × 6 | Off | 659.62 | 301.94 | 75.1 |
| 12 × 6 | On | **704.62** | **417.70** | 85.2 |

## What happened on new deals

Each entry counts the losing piece. Stop at 1,000. Every main schedule gets the same 512 new seeds, each played by both versions. The last three rows are smaller checks with 128 separate pairs per schedule.

| Schedule | Mean before → after | Shortest quarter | Reached the cap | Longer / tied / shorter |
|---|---:|---:|---:|---:|
| Survival | 752.40 → 854.07 | 262.77 → 433.88 | 272 → 363 | 180 / 278 / 54 |
| Blind | 702.85 → 807.78 | 224.66 → 335.63 | 220 → 312 | 212 / 233 / 67 |
| Flood | 498.55 → 925.65 | 236.99 → 702.59 | 37 → 406 | 454 / 33 / 25 |
| Torrent | 170.31 → 246.95 | 109.01 → 146.36 | 0 → 0 | 398 / 12 / 102 |
| Pulse | 1,000 → 1,000 | 1,000 → 1,000 | 128 → 128 | 0 / 128 / 0 |
| Surge | 1,000 → 1,000 | 1,000 → 1,000 | 128 → 128 | 0 / 128 / 0 |
| Climb | 182.80 → 191.38 | 170.62 → 177.50 | 0 → 0 | 81 / 18 / 29 |

The four primary means average **531.03 → 708.61**. Resampling 20,000 sets of whole deals gives a 95% interval of **+165.41 to +189.75** pieces for the gain. Recompute the shortest quarter within each mode for each player before averaging. That rose from 208.36 to 404.62, a gain of 196.26 [169.36, 225.90]. All 1,081 new runs that reached 1,000 might have lived longer. The cap leaves Pulse and Surge tied and puts a ceiling on what this experiment says about Flood.

The [main results](results/main-summary.json) include worst regressions and causes of loss. The independent grid checked **3,098,677** placements and **9,963,572** commands across 4,864 games. There were no interrupted searches or discarded first choices. The [actual preset](quick.patch) then matched every ordered planner call and deterministic game result in the 2,432 candidate games. Look up all eight pairs of extreme results in [the examples](examples/examples.json).

## Cost and limits

Across the four primary schedules the planner used 69.65 → 85.73 µs per piece, up 23.1%. The 99th percentile of elapsed time fell within 0.20 ms in both builds. The largest recorded times were within 12.35 and 55.30 ms. A rare stall can miss a frame or even a whole turn. The live check below counts those turns.

Stock evaluated about 2,149 placements per piece, including reuse. The new player evaluated about 2,811, including reuse. With a full reserve, twelve boards between layers and six layers, it can expand up to 61 boards. The empty reserve still needs an extra draw and can shorten the line. Neither player used hidden draws or guessed a seventh piece.

After excluding cached moves the mean fresh evaluation count rose from 1,289 to 1,539 **per piece**. This works out to about 250 more fresh evaluations for those 16 extra microseconds.

## Did it keep up on screen?

Chromium opened the offline game for 128 runs. Each build played eight unseen deals on each of four schedules, at 30 pieces per second, once at normal speed and once at fourfold CPU slowdown. Stop at 120 pieces or the first loss. A full reply finishes the selected search before the turn takes the provisional answer. The live logger also compares the executed choice with untimed search. Sometimes the provisional choice is the same.

| Setting | Full answers | Same as untimed | Median pieces/s | Late turns |
|---|---:|---:|---:|---:|
| Stock | 3,801 / 3,801 | 3,801 | 30.00 | 0 |
| New | 3,839 / 3,840 | 3,839 | 30.00 | 1 |
| Stock, 4× slowdown | 3,781 / 3,789 | 3,786 | 30.00 | 28 |
| New, 4× slowdown | 3,835 / 3,840 | 3,835 | 29.99 | 29 |

Every recording and worker trace passed. Timing is specific to this desktop. Check the [measurements](clock/clock.json) and [replay the evidence](REPLAY.md).

## When did the mistake happen?

On Blind 2851097 the first difference occurs on piece one. By the time the old player cleared a single on piece 53, the seven rows about to rise would overflow the stack after all 51 placements. On 2851101 the new player had a chance as late as piece 106. Its stack fit but blocked the next T. **Eleven of 26** placements would have saved that turn. Only two of the eleven cleared a line. That's a one-turn escape in this recording. A player in Blind doesn't know how many rows are coming.

I first tried to inspect these endings with the older benchmark build. It lacked the new recorded-spawn tool. Replaying them with v130recorded reproduced the whole decision record, including the two files written before the failure. A second export matched every file byte for byte.

The old Climb regression built its late board by asking Quick to play from the start. With new strategy settings it reached a different board on 2750016 and went out earlier on 2750096. We retained the original openings to test the exact same rescues. The original checks still pass and both new responses make it past the six rows. On 2750096 the hint shows two steps, even though the search goes to three. The next holes are unknown. All 508 Node tests passed.

The [integration check](wider-result.json) pairs v131quick with v130recorded, specifying the two settings by hand in the earlier version for the seven changed cases. Across 258 settings, all 15,320 requests, projected moves and executed commands agreed with the expected player. The [manifest](wider.json) describes which settings we varied. The other profiles, game rules, provisional plan, Strong and Max are unchanged.
