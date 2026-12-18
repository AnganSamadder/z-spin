# Forecasting a move that can reach its square

## A first move that wins zero times

Look at [the trace for deal 2500360](2500360.txt). At the start of piece 93 there are five rows to finish, eight pieces to spend and an I on the way down. The bag can reveal I, O, T, S, J or L. The player sees **none** of those six future draws yet. It knows only which shapes are left in the bag.

The older search put the I flat on the left, at (1, 35). It expected to finish the field on 27 of the 30 possible orders of the next two reveals. On that same board it expected 26 with the S from Hold. We actually played the endings. There were no successful I continuations. The S at (2, 36) covered 28 pairs. The exceptions were J then S and L then S. Every ordered pair stands for 24 permutations of the remaining four pieces. On the S line that makes 672 out of 720.

I checked all 36 distinct first landings, including the hold choice. On each landing, I added one possible reveal and tried the replies on 94. For each reply, I counted which of the five possible second reveals had a legal six-piece solution. The best reply could change after the first reveal. It had to stay fixed across the five possibilities for the second reveal. None of the 5,934 replies gave its first move a way past 28.

## Two ways a tiling can fool us

A filled row disappears immediately. A hole that looks walled off now can open in the middle of the finish. The converse also matters. Four empty cells can fit a piece exactly and have no path in. [KJH-code's dynamic tilings](https://github.com/KJH-code/tetris-dynamic-tilings) give examples of the first effect. The [solution-finder settings](https://solution-finder.readthedocs.io/en/stable/contents/percent/main.html) also make the choice of hold, movement and kick table explicit. Those choices change which completions count. I ran Z-Spin's own movement rules throughout.

The test on the smaller development cohort checked every landing on all 366 boards where the player had left at least one of the 30 draw pairs uncovered. Of the 37 actual misses, 12 had no way out by 93 even with hindsight. Nine could keep the first move and choose another reply to cover that particular draw. Sixteen needed a different first move. Only three of those 37 positions had a plan that worked against **every** draw pair. Picking a move that covers more possible futures can still lose on the one you get.

## What changed inside the estimate

1. The first landing still comes from the legal movement graph. On 93 the planner also considers slides and turns when it projects the reply on 94.
2. After those two moves there are four known pieces, a reserve and two unseen pieces left to play. There must be exactly 24 empty cells in the rows still needed. The search tests supported shapes and removes lines as it goes. It keeps one bit for every draw pair that can finish.
3. On the way back up the search, skip a move that adds no new winning pair. If its cells have a clear path from above, it can drop directly. Otherwise, use the [movement graph](../../../../interior/README.md) to check whether it could actually get there. The check is paid for only on potentially useful entries.
4. Within this one decision, a repeated set of gaps and the same reserve have the same remaining public queue. The number of empty cells tells us how many placements are left. Compare the full key and save a result only when that branch completed.
5. The live player still rechecks each move. A forecast is never permission to place a piece through a roof.

## The two cohorts disagreed

We reproduced 10,000 races from the first setup study and 2,000 more from the performance check. These are development data. Beginning with only the 233 misses would make it very easy to overestimate a change. The [complete results](full-dev.json) include all 18 forecasts, first-move counts and the effects on previously successful games.

| Method | Of 2,000 | Of 10,000 | Net across 12,000 | Change across 360,000 draw pairs |
|---|---:|---:|---:|---:|
| Original | 1,963 | 9,804 | — | — |
| Charge for a sealed pocket | 1,962 | 9,801 | −4 | −1 |
| Charge for any buried gap | 1,959 | 9,791 | −17 | −270 |
| Recheck the best draw for pockets | 1,964 | 9,804 | +1 | +45 |
| Flood fill from the top | 1,964 | 9,806 | +3 | +68 |
| Tucks on 94 | 1,962 | 9,810 | +5 | +197 |
| Check covered entries in the last six placements | 1,959 | 9,826 | +18 | +727 |
| Both entry checks and tucks on 94 | 1,958 | 9,832 | +23 | +893 |
| Both, with 192 boards and a larger reward | 1,960 | 9,840 | +33 | +1,132 |

For the draw-pair comparison, the first move came from each variant and the next move from the same piece-94 policy. The solver had up to 100,000 nodes after both reveals. The actual-deal column checks whether that chosen line covered the recorded pair. The procedure matched every historical result. For the selected variant it also matched all 2,000 new full races on that cohort, with 1,958 finishes at 100.

The 112-board and 192-board options met the [closeness rule](PLAN.md). I chose the existing width and reward. The [selection note](SELECTION.md) explains why I kept the smaller setup. It saved 42 minimum finishes and gave back 19. The gain changed sign between cohorts. Only the new confirmation can justify release.

## Does a counted ending really exist?

I reconstructed all 12,000 recorded fields after placement 94. For each one I compared the packed estimator to 30 separate searches. The [reference driver](scripts/audit-ends.py) disables the solver's geometric rejection shortcut. It checks exact movement and immediate line clears. The [full comparison](endings.json) visited 70,112,424 search nodes. The largest individual solve used 3,728 of a permitted 500,000.

* The completed estimator agreed with the reference on all 322,592 possible and 37,408 impossible endings.
* The ordinary version reached its 4,096-visit limit on 1,325 fields. It missed 1,462 finishes on 620 fields. It credited zero impossible endings.
* These were the original recorded fields. A future position can still run out of time or be left out of the 112 boards. The diagnostic does not claim the best move for every possible field.

