# The twelfth board

**Quick with three previews lasted 38.5% longer** after two changes and a cut to the search. Keeping eleven boards per layer saved enough time to try one more possible draw and pay attention to the piece in reserve and landings under overhangs.

Try [Blind 2871321 on move 46](examples/blind-3-2871321-stock.zspin). Save space for an S. The stack must withstand a rise of seven rows. There is one way out in 26 landings, and it clears a line. You have the advantage of knowing the size of the wave. The players didn't.

* [The revised player](examples/blind-3-2871321-eleven.zspin) gets to 750 on that deal. It first differed on move one.
* Play [Stock](examples/blind-3-2871116-stock.zspin) and [Eleven](examples/blind-3-2871116-eleven.zspin) on 2871116. This time Eleven lasts just 24 pieces. The last wave is six rows. All 51 moves lose. Try again a turn or two earlier.
* [The sixteen recordings](examples/examples.json) show the biggest gains and losses in each of the four tests. Big swings go both ways.

## Why cut one board?

In [the previous experiment](../middle/README.md), the best three-preview player in the screen kept twelve boards between layers. It also used 58.2% more CPU per decision on its final test. The ceiling was 55%. That version failed.

I chose a single challenger before opening fresh deals. Eleven would keep the changes from that experiment but carry one fewer position to each next layer. I kept the old challenger in the comparison so I could measure what that saved and what it cost. Only Eleven could advance under [the plan](PLAN.md).

| Player | Mean pieces | Shortest quarter | Planner µs per move |
|---|---:|---:|---:|
| Stock, twelve boards | 339.80 | 137.05 | 60.85 |
| Both changes, twelve boards | 476.09 | 216.85 | 95.34 |
| Both changes, eleven boards | 470.75 | 209.49 | 88.55 |

Eleven gained **130.95 pieces** over Stock, with a paired 98⅓% interval of 118.70 to 143.36. It improved the shortest quarter by 72.44 pieces. The CPU cost rose 45.5% over Stock and fell 7.1% compared with the earlier candidate. Keeping twelve boards may help a little. The interval for Eleven against twelve runs from −15.66 to +5.00 pieces. These games leave that question open. Eleven kept 98.9% of the mean and passed the budget.

| Schedule | Stock | Eleven | Longer | Tied | Shorter |
|---|---:|---:|---:|---:|---:|
| Survival | 504.8 | 606.1 | 240 | 215 | 57 |
| Blind | 472.2 | 579.6 | 256 | 186 | 70 |
| Flood | 252.2 | 517.2 | 463 | 3 | 46 |
| Torrent | 130.0 | 180.1 | 396 | 16 | 100 |

Each row covers the same 512 unseen deals with a 750-piece cap. Each bootstrap draw resamples complete deals, including all four schedules. The average of the shortest quarter uses the bottom 128 games in each row for each player. Pulse and Surge both reached the cap in every one of 128 extra games apiece per player. Mean Climb length changed from 175.8 to 185.5.

The [complete comparison](results/main-summary.json) included 7,296 games, 3,281,216 placements and 10,570,620 commands. The independent grid agreed on every move. No alternative target or interrupted search was needed. The v133fast build reproduced all 2,432 Eleven histories through the [ordinary game preset](direct/main.json) including all 1,179,844 moves. The [other settings check](eleven-result.json) compared 15,332 requests and 47,422 commands across 258 configurations. [What changed](eleven.patch).

## Measuring real games

The first short browser check caught an error in the instrument. It only listened for messages about twelve-board searches. A player that completed 24 moves appeared to have sent zero jobs. The [original recorder](observer/visible-original.cjs) and the [revised one](visible.cjs) differ in one line. The original download passed the [offline replay check](observer/check.json), but the missing messages cannot be recovered. I preserved it separately, ran the short check from scratch and used a new set of deals for all measured games.

For each build and CPU setting, Chromium played eight deals on the four main schedules at 30 pieces per second for up to 120 pieces. Full means the entire search was available for the turn. If the turn uses an earlier answer, that answer can still agree with the untimed choice. Late turns measure the placement clock separately.

| Preview | Player | CPU slowdown | Full replies | Same as untimed | Median pieces/s | Late turns |
|---|---|---:|---:|---:|---:|---:|
| 3 | Old | 1× | 3,722 / 3,723 | 3,723 | 29.99 | 1 |
| 3 | New | 1× | 3,811 / 3,811 | 3,811 | 30.00 | 2 |
| 3 | Old | 4× | 3,712 / 3,722 | 3,720 | 29.99 | 23 |
| 3 | New | 4× | 3,783 / 3,799 | 3,791 | 29.99 | 27 |

All saved games and traces in the measured set passed. The clocks depend on the computer, browser and load. The length comparison above uses a fixed amount of work per move, without that clock. [Full timings](clock/clock.json) · [Repeat the study](REPLAY.md)
