# Is the twelfth board worth keeping?

Written 15 December 2026 at 04:41 UTC. In the [previous study](../middle/README.md), the version with prices for access and reserve plus a public forecast lasted 39% longer with three previews. It also took 58.24% more CPU. The limit was 55%. That version failed. Do not relax the limit or promote it on a second measurement.

Test a single alternative here. Keep eleven boards between layers in place of twelve. Everything else stays the same. Use Quick Survival, three previews, direct solo pressure games and a five-step search. Hold and gaps keep the usual public information rules. Try all three players in rotating order on every deal.

* Stock is the shipping three-preview preset in v131quick and v132middle.
* Both is the previous twelve-wide experiment, retained for context.
* Eleven uses the same two changes as Both and narrows the search by one. Only Eleven is eligible. If it fails, retain Stock.

## Fixed protocol

Smoke on seeds 2870001–4 for 96 locks per game. Reserve 2871001–512 for the main comparison across Survival, Blind, Flood and Torrent. Use 2872001–128 for Pulse, Surge and Climb. Stop after 750 pieces and count the losing piece. Use a cold cache each game, no clock and the previous machines, measurement method and independent grid. Run at most three games concurrently inside a single limited batch. Keep all selected positions and decisions fixed for rebuild checks. Use 24,000 resamples of whole deals with all four primary schedules. Report the same central 98⅓% paired intervals for comparison. Calculate the mean of the shortest quarter separately in each mode for each player on each draw. Keep the worst losses.

To adopt Eleven, keep all original criteria against Stock. At least 5% more pieces on average with the lower bound above zero. Higher shortest-quarter mean. No schedule loses more than 2%. No more than 55% additional planner CPU per move, still below 0.4 ms per move. Also require Eleven to retain at least 95% of the overall mean of Both and cost less CPU per move than Both. Any illegal placement, interrupted search, alternate target, failed independent check or deterministic mismatch prevents adoption.

If these pass, verify the compiled three-preview setting against every Eleven game. Check the real worker in offline Chromium at 30 pieces/s. Play 2873001–8 in both builds on all four primary schedules at normal and fourfold CPU slowdown, stopping at 120 locks. Require all recordings to replay and a median rate of at least 29 pieces/s per condition. Allow a drop in full decisions of at most one percentage point in either condition. Preserve all results. Do not try another width based on these deals.
