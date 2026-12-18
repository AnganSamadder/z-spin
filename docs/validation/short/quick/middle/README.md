# One deal, two opposite results

Try Burst on 2862421. Tell Quick it can see the next two pieces, then let it see four. These recordings share the same piece order and pressure schedule.

| Preview | v131quick | v132middle |
|---|---|---|
| Two | [Still playing on 750](examples-2/burst-2-2862421-stock.zspin) | [Loses on 76](examples-2/burst-2-2862421-prices.zspin) |
| Four | [Loses on 76](examples-4/burst-4-2862421-stock.zspin) | [Still playing on 750](examples-4/burst-4-2862421-both.zspin) |

**Both losses happen on the same piece count for different reasons earlier in the game.** With two previews the players first disagree on move three. One sends the I left. The other saves it and turns the T upside down against the right wall. With four previews they part ways on move two over whether to save the S.

Jump to piece 76 in both short games. One ends with a T-spin single. The other clears nothing. Four rows arrive. All 68 legal placements in the first position and all 43 in the second lose. If you want to save these games, rewind farther. You can see [where each pair diverged with two](examples-2/examples.json) and [with four previews](examples-4/examples.json). The examples show the largest swings in a schedule. They cannot tell you how often the same mistake happens.

## How much of the queue do we need?

The two-preview player already tried one hypothetical draw. I changed how Quick values a piece in reserve and an opening under a ledge. With four previews I also let it think about what comes after the pieces on screen, using the remaining candidates in the bag. The player has no access to the actual future draw.

I tested those adjustments separately on 64 deals over four pressure schedules. The table reports mean pieces placed. Each game stops at 750. A dash means the player already makes that forecast.

| Preview | Stock | Change prices | Add forecast | Do both |
|---|---:|---:|---:|---:|
| [Two](results-2/screen-summary.json) | 309.79 | **359.62** | — | — |
| [Three](results-3/screen-summary.json) | 320.05 | 370.11 | 430.34 | **471.39** |
| [Four](results-4/screen-summary.json) | 430.65 | 485.43 | 524.96 | **541.78** |

## What held up on fresh games?

For each preview count the selected player and the old one replayed the same 512 new deals under Survival, Blind, Flood and Torrent. The average gain uses all 2,048 pairs. Intervals are central 98⅓% paired bootstrap intervals, keeping the four schedules together on every draw and allowing for three comparisons. The shortest quarter is calculated separately for each player and schedule. It changes when a short game becomes a long one.

| Preview | Mean pieces before → after | Mean gain and interval | Shortest quarter | CPU per move before → after |
|---|---:|---:|---:|---:|
| [Two](results-2/main-summary.json) | 341.06 → 369.42 | +28.37 [17.38, 39.50] | 136.59 → 149.73 | 78.9 → 88.0 µs |
| [Three](results-3/main-summary.json) | 344.77 → 480.77 | +136.00 [123.64, 148.60] | 143.48 → 219.94 | 59.6 → 94.3 µs |
| [Four](results-4/main-summary.json) | 447.52 → 556.84 | +109.32 [99.00, 119.70] | 201.04 → 352.17 | 68.8 → 101.5 µs |

Two and four passed. Three gained 39.4% in pieces but cost **58.2% more CPU**. I set a 55% ceiling [before starting](PLAN.md) and left it out of this build. That matters even at a tenth of a millisecond per piece because Quick is the lower-cost preset and can share a machine with another player.

Flood was the biggest gain at all three counts. With four previews, Flood climbed from 449 to 708 pieces on average, and 32 of 512 games got shorter. Across all four primary schedules, 646 pairs got shorter with two previews, 279 with three and 256 with four. Independent controls on 128 deals each of Pulse, Surge and Climb had no drop in mean length. Both players finished every Pulse and Surge game at the cap.

The confirmation games, including those controls, covered 6,493,869 locks and 20,902,845 commands. Every placement matched the second grid. The search always finished and the host accepted its first choice. The rebuilt [two-preview](direct-2/main.json) and [four-preview](direct-4/main.json) settings matched all 4,864 expected games. The [wider check](middle-result.json) covered 258 settings, 15,316 decisions and 47,371 inputs against the [expected player for each setting](middle.json).

## Would the move get there in time?

Chromium opened both offline games at 30 pieces per second. Each played 16 unseen cases per preview count and CPU speed. Stop at 120 pieces or the first loss. A provisional answer can match the move the full search would choose. A late turn measures the clock separately.

| Preview | Player | CPU slowdown | Full replies | Same as untimed | Median pieces/s | Late turns |
|---|---|---:|---:|---:|---:|---:|
| 2 | Old | 1× | 1,855 / 1,855 | 1,855 | 29.87 | 1 |
| 2 | New | 1× | 1,908 / 1,908 | 1,908 | 30.00 | 0 |
| 2 | Old | 4× | 1,813 / 1,824 | 1,817 | 29.99 | 17 |
| 2 | New | 4× | 1,877 / 1,884 | 1,877 | 30.00 | 13 |
| 4 | Old | 1× | 1,908 / 1,908 | 1,908 | 29.93 | 0 |
| 4 | New | 1× | 1,920 / 1,920 | 1,920 | 29.86 | 1 |
| 4 | Old | 4× | 1,917 / 1,920 | 1,917 | 30.00 | 10 |
| 4 | New | 4× | 1,913 / 1,920 | 1,914 | 30.01 | 17 |

Every trace and recording passed. The sample checks that the presets can run on this desktop. The longer survival comparisons used a fixed amount of work without a clock. [Timing with two previews](clock-2/clock.json) · [Timing with four](clock-4/clock.json) · [Reproduce both tests](REPLAY.md) · [Code change](middle.patch)
