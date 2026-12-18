# What to do when the queue runs out

**With previews off, Quick Survival lasted 121 placements on average, up from 77.** It also improved with one or two previews. This is the lightest search setting. It took about 55 extra microseconds of planner CPU per move with no previews. It still uses the same width, depth limit, rules and public information.

The O on move two in Blind survival **2820263** captures the idea. The old player [slides left, then nudges right](examples/blind-0-2820263-stock.zspin). The new one [moves one space left](examples/blind-0-2820263-draw.zspin). Both can spawn every remaining piece in the bag. The first game ends on piece 40. The second reaches our limit of 500. To try either position, download the recording, open it under **Replays** and press **J** to jump to the start of piece two.

## One uncertain draw

When the queue runs out, several pieces may still be in the bag. Quick used to stop there. Now it compares what it could do **after** each possible draw. This matters when one board is great for the I and awful for everything else. An empty Hold cannot reveal a hidden piece. When only one choice remains, the ordinary deduction still works. The hint ends with a piece the player can identify.

The [change](quick.patch) turns on an existing forecasting option when you pick Survival, Quick and zero to two previews in one of seven solo pressure modes. It leaves other profiles, modes, the provisional move and longer queues alone. Quick still considers up to twelve boards per ordinary layer and up to five placements. The WebAssembly is byte-identical to v125safe.

## How long did it play?

For each preview count we repeated the same 384 deals across four schedules. Stop at 500 pieces or the first loss. Resample whole deals, keeping all four schedules together. The 95% intervals come from 20,000 such samples. For the shortest quarter, measure the shortest 96 games separately within each schedule and player before averaging. Each row refers to 1,536 pairs.

| Previews | Before | After | Change in pieces, 95% interval | Shortest quarter before → after | Reached 500 before → after |
|---|---:|---:|---:|---:|---:|
| 0 | 76.75 | 121.32 | +44.57 [40.05, 49.21] | 41.32 → 57.75 | 0 → 16 |
| 1 | 135.53 | 206.27 | +70.74 [64.39, 77.13] | 65.54 → 88.71 | 26 → 177 |
| 2 | 211.38 | 278.63 | +67.25 [60.40, 74.19] | 96.12 → 125.64 | 174 → 397 |

The cap hides the remaining lifetime in games still going on piece 500. An average can hide individual failures too. Across the four schedules the new games were longer in 3,497 pairs, tied in 505 and shorter in **606**. Try Blind **2822245**. On piece eight the [new player](examples/blind-2-2822245-draw.zspin) clears a line with the T on the left and loses on 66. The [previous player](examples/blind-2-2822245-stock.zspin) goes right for no clear and reaches 500. Neither move blocks the next Z. A different first decision and the rest of the plan together account for that difference.

| Mean pieces before → after | No previews | One | Two |
|---|---:|---:|---:|
| Survival | 98.05 → 168.89 | 189.13 → 298.88 | 303.32 → 381.19 |
| Blind survival | 96.10 → 160.74 | 187.13 → 288.59 | 290.32 → 366.77 |
| Flood | 61.71 → 87.51 | 94.25 → 145.05 | 152.67 → 237.38 |
| Torrent | 51.15 → 68.16 | 71.60 → 92.55 | 99.21 → 129.18 |
| Pulse | 498.44 → 500.00 | 500 → 500 | 500 → 500 |
| Surge | 98.56 → 221.72 | 209.91 → 464.59 | 478.95 → 500.00 |
| Climb | 118.01 → 142.77 | 140.91 → 162.01 | 166.92 → 175.50 |

The last three rows are separate checks with 96 pairs each. The full run across all seven modes verified **2,146,210 placements** and 6,802,204 inputs in 10,944 games. Every first target passed. The [new preset](shorter.json) then reproduced all 5,472 candidate games without forcing the search flag. A separate [settings check](shorter-result.json) compared 15,320 requests across 258 cases, including unchanged modes.

## Price per move

Mean planner CPU in the four main schedules went from 20.0 to 74.8 microseconds at zero previews, 39.2 to 72.0 at one, and 53.1 to 80.2 at two. The 99th percentiles for elapsed search time with the new preset were at most 0.35, 0.30 and 0.30 ms in the recorded samples, using 0.05 ms buckets. Outliers reached 33.55 ms. This is a headless fixed-work test. Scheduling and delivery can eat much more time in a real game.

## The standalone game at 30 pieces a second

We played four more deals on each of the four main schedules at every preview count, twice per build. Chromium ran once normally and once with a fourfold CPU slowdown. Stop at 120 pieces or a loss. The lengths here describe the load on the worker. The 384-deal study above measures survival.

| Player and speed | Turns | Full answers after opening | Full first moves | Late plans | Same route as untimed |
|---|---:|---:|---:|---:|---:|
| Before · regular | 4,357 | 4,308 / 4,309 | 48 / 48 | 4 | 4,357 |
| Before · 4× slower | 4,394 | 4,344 / 4,346 | 38 / 48 | 24 | 4,391 |
| After · regular | 5,157 | 5,107 / 5,109 | 48 / 48 | 3 | 5,156 |
| After · 4× slower | 5,106 | 5,053 / 5,058 | 40 / 48 | 37 | 5,099 |

All 192 replay downloads passed. With the changed preset the game used 15 early answers and eight routes differed from untimed play. An answer can miss the intended decision time yet arrive in time to use, which is why late plans outnumber early answers. No chosen search was interrupted. The real-time worker records confirm that each move used the correct public observation. Desktop throttling cannot measure a phone.

[Original plan](PLAN.md) · [Repeat the checks](REPLAY.md) · [All modes](quick-summary.json) · [Replay splits](examples/examples.json) · [Worker measurements](clock/results.json) · [Two pieces before the wave](../../rescue/wave/bag/README.md)

## Replay the rescues under the new preset

The [14 saved escapes](../../rescue/wave/bag/README.md) start from their original positions. I opened each earlier loss in the new standalone game, stepped back to the recorded choice, took over, played the hint and checked the resulting download. I repeated them with the engine driving at game speed and added a slowdown pass in Chromium.

All [42 Chromium](rescue/chromium.json), [28 Firefox](rescue/firefox.json) and [28 WebKit](rescue/webkit.json) checks survived the wave and used the saved escape. The game can make different choices before reaching that board. See the [browser instructions](../../rescue/wave/bag/REPLAY.md) and use v126short as the newer build.
