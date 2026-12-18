# What passed in the build you can play

**Try the two moves that changed on a slower machine.** Open [Blind 2610001](runs/slow-03/game.zspin). Jump to piece **138** and drop the S against the right wall after one turn. Then try turning a second time after descending. Both clear one line. One leaves an extra row of space after the rise. See [what happened over the next 1,500 pieces](TWO.md).

This is the build labelled `v136tools` in the [archive](../history/README.md). The [seven original proposals](progress.md) led to separate tests for legal moves, survival, different styles and strength against other engines. Here I checked how those changes worked together on a fresh install.

The [kit guide](kit.md) lists the downloads and their contents. [One More Piece](film/README.md) follows the rebuild in eleven chapters. You can play the same positions in the game.

## The clean build

[Building from the source ZIP](build.md) gave me the same site, game and WebAssembly as the working checkout. The [test log](checks/build.txt) includes 511 host checks, 152 debug Rust tests with the long case skipped, 153 optimized Rust tests with that case included, release WebAssembly checks, formatting, linting, both Clippy targets, TypeScript and a rebuild after testing.

| Browser on Linux | Browser cases | Positions exported from the site | Positions exported from a local file |
|---|---:|---:|---:|
| [Chromium](checks/chromium.txt) | 255/255 | [85/85](exported/chromium-site.jsonl) | [85/85](exported/chromium-file.jsonl) |
| [Firefox](checks/firefox.txt) | 255/255 | [85/85](exported/firefox-site.jsonl) | [85/85](exported/firefox-file.jsonl) |
| [WebKit](checks/webkit.txt) | 255/255 | [85/85](exported/webkit-site.jsonl) | [85/85](exported/webkit-file.jsonl) |

The same browser suite ran three times. It exercises the page with actual inputs, including keyboard, pause, menus, saving, replay, mobile layouts and emulated touch. All six runs of the separate [position check](../diagnostics/positions.cjs) reproduced 30 first hints, 27 alternatives and 28 partly played moves. The saved summaries match after removing the browser and site/file labels. They cover 17 modes and 15 profiles. We haven't tried a physical phone.

## The long game

In a separate test, the [live worker played a million pieces](clocked/README.md) in 9 hours, 15 minutes and 33 seconds. All 3,291,285 inputs matched the earlier run with a software clock. It was still playing at the cap. [Pick up the next eight pieces](clocked/after.zspin) or continue the full recording. This one game sits outside the 66 sessions below.

## Did the worker answer in time?

I ran [the schedule](PLAN.md) in headless desktop Chromium 158.0.8127.107. It uses [the built site](../../../tetris/bench/live.cjs) and downloads each recording. It includes startup, pause or a natural ending, then reloads the recording. The 30 pieces per second schedule runs forwards on 2610001 and in reverse order on 2610002. The shorter sets use 2610001. The first two columns below use ordinary desktop speed. The third uses Chromium’s sixfold CPU slowdown.

| Measurement | 4 per second | 30 per second | 30 under slowdown |
|---|---:|---:|---:|
| Browser sessions | 5 | 54 | 7 |
| Placements, both sides counted | 700 | 13,585 | 1,360 |
| Solo moves with the exact untimed inputs | 460/460 | 11,665/11,665 | 998/1,000 |
| First player marked late | 0/580 | 1/12,625 | 77/1,180 |
| First player used a provisional answer | 0 | 0 | 11 |
| Rival marked late | 0/120 | 0/960 | 30/180 |
| Rival used a provisional answer | 0 | 0 | 3 |
| Median measured pieces per second | 4.00 | 29.94 | 29.92 |
| First piece, median time to first answer (ms) | 8.9 | 12.4 | 33.4 |
| First piece, median time to chosen answer (ms) | 11.5 | 14.8 | 50.2 |
| Warm search p95 (ms) | 2.2 | 1.4 | 2.0 |
| Warm first answer p95 (ms) | 3.6 | 3.6 | 20.4 |
| Warm chosen answer p95 (ms) | 3.8 | 3.7 | 21.3 |
| Warm verification p95 (ms) | 0.4 | 0.3 | 1.8 |
| Time between displayed placements p95 (ms) | 250.4 | 49.9 | 39.9 |

A player can get the right answer too late. It can also get an early answer, play it on time and find that a longer search makes the same choice. [The controller](../../../tetris/src/modules/wasm/Pilot.ts) marks a plan late if the complete answer missed the decision cutoff, was missing or the search was interrupted. One fast Torrent search at Max was interrupted and still produced the same command sequence as the untimed run. The separate slowdown run in Blind used two provisional moves and differed on two turns. We saved counts of provisional answers per game, so we cannot identify those particular turns by that flag alone.

The warm rows are medians of the first player's per-game 95th percentiles after dropping up to 12 opening placements. The interval measures when the browser observed the change to the piece count. A 30 Hz lock schedule and display frames don't always line up. The game mix changes between columns. A smaller median in the last column does not show that slowing the CPU helps. The time inside the worker excludes waiting for its message to be handled. That explains how search and delivery measurements can differ.

No alternate target was required. All four Sprint trials finished on 100, including the last ten moves with the same inputs as the untimed player. These four trials cover just two deals. See the [10,000-deal Sprint study](../styles/specialists/sprint/entry/README.md) for strength. The two fast Climb games ended in real losses on 209 and 216. Both passed.

## How can we tell?

1. [Solve each recorded solo position again](review-live.cjs). The planner gets the original public information and allowed preview length. Count matches on the four cells, spin, hold and piece. Also require the same command sequence for an exact match. These two counts agreed throughout. The live duels have their own packet timing. They are checked for legal moves and accounting only.
2. Replay the solo commands through [a separate cell grid](../../../tetris/test/oracle/reference.cjs). Reconstruct the three random streams using integer arithmetic and sample each bag by drawing from a shrinking set. Only this after-the-fact referee sees the hidden wave times and amounts. Check every gap, score, spin, twist, line, hold, next spawn and terminal status. The reference uses separate quarter-turn kicks and shares the published half-turn order.
3. [The Live duel referee](../../../tetris/test/oracle/rush.cjs) applies incoming attacks according to the recorded input times. It accounted for 2,439 generated rows as 728 canceled and 1,711 sent. The [recheck](live-verified.json) covers 13,125 solo placements and 2,520 duel placements, or 49,718 commands in all.

I initially passed the saved external option name `rival-pps` straight to the internal verifier. This produced a missing speed on the first duel. I fixed the checker to use the benchmark's own argument parser and reran the original downloads unchanged.

[Timing summary](report.json) · [All 66 trials](runs/live.jsonl) · [Other rule checks and reproduction instructions](verify.md) · [Agreement with the historical players](agreement/README.md) · [Memory and restart precautions](resources/README.md) · [Offline recordings and the reader](reader/README.md)
