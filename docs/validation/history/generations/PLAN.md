# Nine generations in one game

At 22:59 UTC on December 14 I fixed the following test. It looks back at the work. No build, search policy or training example will be selected on the results.

**Question.** When the referee, previews and deals are identical, how often does the latest player survive a wave that beat the first complete search? Where does the old one still win? We have plenty of focused comparisons of individual changes. They used different seeds, rules and limits. This is one comparison across time. We cannot add up the gains from separate studies.

## Players

Run Survival from v2, v11, v20, v33, v42s, v57g, v77c, v97check and v124story. These are [research builds](../README.md). v2 is the earliest rebuild with the independent test imports and corrected warning handling. Include Classic Defensive and Classic Cheese from v124story as two additional controls. Both have the fixes to the grid and the route finder. The checkout before the rebuild did not start cleanly. Calling either Classic player the unchanged original would be misleading.

Pass each player its own archived Strong configuration and unmodified WebAssembly, with no wall-clock cutoff. Set five previews and start each game with a fresh cache. The earliest planner has no cache. Complete each game without sharing search results. Version numbers describe snapshots, never points in a ranking. The work per decision can differ substantially. Report CPU separately. This test makes no claim about who wins on an equal clock.

The **same** v124story game runs every deal. Only a player's public observation crosses into its planning function. No seed, hidden pressure or hidden queue. This gives an older guest access to a current warning even if its own app had no button for that schedule. An older prediction about a kick or spin can disagree with today's judge. Give it the first of its own proposed targets that can pass the current route proof, record any second choices and count any fully rejected proposal as invalid. Do not let the newer planner substitute one of its own moves. Require a second, independent grid check on every accepted command sequence, the real game's result on every lock, and a replay that opens to the same final board. If any of those checks fail, investigate the checker and keep the case. Keep a recording for every game.

## Four schedules

Use 192 new deals in each schedule, all starts inclusive. Before measuring, run short compatibility checks on 2829001 and 2829002 in each mode. Repeat the first two measured deals in each mode with the player order reversed. Repeats do not count in the estimates.

| Schedule | First deal | Cap | Measure |
|---|---:|---:|---|
| Blind | 2830001 | 1,600 | Placements through the last piece, incl. a loss |
| Torrent | 2831001 | 1,200 | Same measure. Five rows every nine placements |
| Climb | 2832001 | 272 | Same measure. Two to seven rows every eight placements |
| Dig 16 | 2833001 | 128 | Pieces to remove all gray rows. Charge the cap for any failure |

Take turns starting first within each set of deals. For a survival game with no legal proposal, count just the verified placements toward its mean and no finish. A legal death on the last piece earns the maximum length but no finish. In Dig lower is better. For survival report the mean of each player's shortest 48 runs. In Dig use the longest 48. Record the counts of better, worse and tied outcomes, the two extreme individual changes, cap or finish rates and the reasons for losing.

## What counts

The primary comparison is **v124story against v2 in Blind**, by change in mean capped lifetime, plus a sensitivity test giving each invalid v2 game the full 1,600 placements. Repeat the latter treating a secondary choice as an invalid, giving v124story zero for any such choice in that sensitivity test. Use a paired 95% percentile interval from 20,000 whole-deal bootstrap samples, seed 71942. Require both the main comparison and these sensitivity intervals to be above zero and all current player's responses valid to call the measured gain convincing. Other schedules, controls and intermediate versions are descriptive. No multiple comparison claims.

Report one example without searching for a hero. Use the first deal where v124story reaches the Blind cap and v2 loses legally before it. If there is a reversal, use the first such reversal too. Show the first disagreement, the final warning or public field and how to load both games. A first disagreement alone cannot tell us whether a move caused the whole result.

