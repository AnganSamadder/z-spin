# A million pieces on the browser clock

**One game of Flood lasted 9 hours, 15 minutes and 33 seconds.** I stopped at one million pieces with the engine still playing. [Open the live recording](../../../../dist/replays/live-million-flood.zspin) to pick up where it left off. You can also [play piece 1,000,001](after.zspin) in a short exercise.

## What the clock changed

The [first million](../../endurance/million/README.md) used evenly spaced timestamps. It left a question open. With a real clock and only 33 milliseconds between pieces, would the player make it through the same deal?

I opened the standalone game on a Linux desktop in headless Chromium 158.0.8127.107. I used the normal menus, worker, on-screen counter and replay download. The [plan](PLAN.md) called for Survival at Strong with five previews, Flood seed 2210001 and the fastest setting, 30 pieces per second. Every eighth piece brought four new rows. There was no pause, clock adjustment or restart during play.

The counter changed one million times over 33,333.356 seconds, including startup. The worker returned its full answer in time on **every move**. The longest interval between two displayed placements was 50.8 ms, at piece 575,118.

| Time in milliseconds after the first twelve pieces | Median | 95th percentile | Longest |
|---|---:|---:|---:|
| Search in the worker | 1.2 | 2.0 | 4.3 |
| First answer at the game | 2.8 | 3.9 | 12.4 |
| Chosen answer at the game | 2.9 | 3.9 | 12.5 |
| Between displayed placements | 33.3 | 33.7 | 50.8 |

The answer times include the search. At the 95th percentile, the chosen answer was ready in 3.9 ms. [Session details](measurements/setup.json) · [Game and export](measurements/result.json) · [Timing and replay checks](measurements/verified.json)

## What matched

* A separate checker replayed all 3,291,285 commands against a grid. It checked piece supply, legal moves, rises and score. It counted **849,995 lines**, 500,000 incoming rows and 181,278,582 points. The last four rows had just arrived.
* I asked the release engine to solve each of the million positions again without a deadline. It chose the same piece, hold decision, landing, spin and commands every time. This checks whether a deadline changed the choice. It says nothing about whether a different player could find a better move.
* The [comparison with the first million](measurements/across.json) agreed at all 489 shared score and line checkpoints. Every command also matched. The files have different timestamps.
* At **614,696**, only 30 of 51 landings survived the wave. The first answer reached the game in 2.8 ms. The recorded Z moved left, turned counterclockwise and dropped. [Play those three keys](../../endurance/million/drills/flood-614696-from-614696.zspin).

This was one preselected deal. For a comparison across seeds, start with [the pressure trials](../../field/path/README.md). For deadline failures on a slower machine, see [the two changed decisions](../TWO.md).


## Take over the ending

For the full game, open **Replays**, load [the live file](../../../../dist/replays/live-million-flood.zspin) and move the timeline to its end. Click **Play from here**. Press **N** to ask for one move at a time on the default keyboard controls. The first move puts the J in reserve and slides the square against the left wall.

I did this in three fresh browser sessions. Each one opened piece 614,696, counted the landings that survived, jumped to the end and exported the original replay byte for byte. Then I asked for eight more pieces. Four rows arrived. The game was still going, seven more lines had cleared and the score was 181,280,161.

| Browser | Import | Jump to end | Export |
|---|---:|---:|---:|
| [Chromium 158](measurements/chromium.json) | 7.56 s | 8 ms | 213 ms |
| [Firefox 162](measurements/firefox.json) | 10.23 s | 45 ms | 282 ms |
| [WebKit 27.2](measurements/webkit.json) | 7.45 s | 15 ms | 155 ms |

Each timing is a single observation. All three branches preserved the original 3,291,285 inputs, including their times and who made them. The 26 new commands agreed and their timestamps differed. The [checker](continue.cjs) reconstructs each separate save from the same file and its browser's additional inputs. Those eight pieces are **after** the endurance test.

I also [repeated the last landing](measurements/open.jsonl) using individual keys in each browser. Ten taps replaced the original wall command. Each save reached the same score and final state. The [jump test](measurements/jump.jsonl) covered 17 viewport sizes per browser, then took over at 614,696 and played the recorded Z. These tests drove the game through its menus and key bindings using browser automation.

### The short version

[Play piece 1,000,001](after.zspin) skips the long import. It starts with the same occupied cells, four marked garbage rows, J in play, O in reserve and S Z T I L visible. The exercise gives you eight pieces before four more rows arrive. Try to leave more than **13 rows** of space. [Two other solutions](two-cells.md) show how to score more with three moves or clear an extra line by rewinding further.

[The extractor](lesson.cjs) found a Board lab seed after play that reproduces the visible queue on every move of the recorded line and all four incoming gaps. It checked the board after every input, every cell that locked, each row that cleared and the 1,579 points earned. The exercise restarts the score, chain and clock. Previous pieces lose their colors. It ends at the wave. The full recording keeps the original bag history and lets you keep playing. [Exercise details](measurements/lesson.json)

## Resources and files

The browser, observer and download together peaked just under 596 MiB. No swap use appeared in the [batch log](../resources/clock-flood.tsv). Available system memory stayed above 11 GiB. I ran the [independent check](../resources/clock-flood-verify.tsv) after closing the browser.

[Repeat the test](REPRODUCE.md) or inspect the separate **Z-Spin-clock.zip** download listed in the [kit guide](../kit.md). It contains the full replay, all 1,954 timing blocks and checksums.

