# How much can Quick see in 49 boards?

Written 15 December 2026 at 03:17 UTC, before any screen games. The [short preview study](../README.md) used a forecast when the visible queue ran out. This is a different question. When the player sees five previews, can it use **one more real piece** at roughly the same cost?

## What can change

Use v129lesson, direct Survival, Quick and five previews, no deadline. Keep the public queue, warning and entry rules, solver, movement enumeration, validation, cache policy and independent oracle. Start with an empty cache each game. Retain the existing provisional plan and leave Strong, Max, all other styles, shorter queues and other modes alone.

Quick keeps 12 boards between depths and stops after five placements. That can expand one starting board and up to 48 more. Trying six placements while keeping only nine boards per step can expand up to 46 boards instead. A placement can consider hold, so a board is not a count of individual piece options. With empty hold the maximum is still five to allow for the extra draw. A sixth placement becomes available once the player has a piece in reserve.

Test two factors. The first is depth at fixed or higher width. The second turns on the existing access and hold prices (wire policy 18). These prices distinguish a sideways opening under a roof and reward useful pieces held in reserve. No speculative continuations, widening or unknown draws. The helper sets depth and width at the usual benchmark entry and replaces only the existing policy field on the way into WASM. If a candidate passes, replay it with the actual preset through an unmodified benchmark.

| Variant | Width | Depth | Access and hold prices | Maximum boards expanded |
|---|---:|---:|---|---:|
| stock | 12 | 5 | off | 49 |
| prices | 12 | 5 | on | 49 |
| six | 9 | 6 | off | 46 |
| both | 9 | 6 | on | 46 |
| full | 12 | 6 | off | 61 |
| all | 12 | 6 | on | 61 |

## Selection and held-out series

Primary schedules are Survival (burst), Blind, Flood and Torrent. Share the same seed across all four. Rotate the order of the six search variants by seed and schedule and run a single game at a time per CPU. Count the losing piece. Set a limit of 1,000 placements. Smoke runs use four seeds 2849001–4 and stop at 96. For selection use 64 seeds 2850001–64. Advance the highest mean across the four schedules that beats stock, improves the average of the four shortest quarters, gives up less than 5% in each mode, and uses at most 1.30× the average planner CPU per lock of stock. Break an exact tie on placements by lower planner CPU, then table order. Do not reconsider an eliminated variant after seeing the new deals.

Compare this one choice to stock on **512 fresh seeds 2851001–512** per primary schedule. Also use 128 seeds 2852001–128 each in Pulse, Surge and Climb to check for regressions. Alternate who goes first by seed and mode. Use 20,000 resamples of whole primary deals for percentile 95% intervals (seed 2851). Preserve the pairing and the four schedules on each draw. Recalculate the lowest quarter within each mode and player before averaging. Include the number of shorter games and the worst regressions.

Require all of the following to recommend a preset change.

* The main mean gains at least 5%, with a positive lower confidence bound. The shortest quarter improves. No individual schedule, including the secondary three, loses more than 2% of its mean.
* No illegal placements, discarded top targets, rule discrepancies, interruptions or secret information. Reproduce all candidate games from a rebuilt preset. Check the full ordered WASM input and output hash as well as the game digest.
* On the primary series planner CPU per move stays below 0.45 ms overall and at most 1.30× stock. Record expansion and evaluation counts too. The renderer must still receive moves in time.
* Check the offline game in Chromium at 30 pieces per second with default speed and 4× CPU throttling. Play seeds 2853001–8 across all four main schedules, both versions, 120 placements at most. A cold start or occasional answer may miss the clock. Require every live placement to replay and stay legal. At each speed the share of completed decisions can fall by at most one percentage point, with median speed at least 29 pieces/s. Keep any initial failures and repeat inconclusive timing checks separately.
