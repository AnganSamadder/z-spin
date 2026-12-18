# What changes if neither player can turn 180° in one input?

Plan from 13:39 UTC on 14 December. This is a follow-up to the [retained series](PLAN.md), separate from every score in it. I had seen the primary matchup scores and tried the substitution checker on its first three pairs per opponent. Those pairs included both trivial replacements and rotations that reached otherwise impossible cells. I hadn't run the full substitution count or played a new game under the restricted rules.

## Hold each game fixed first

Replay all complete pairs from the main, balance, head start and finished-game series. Exclude the mate of an invalid game as well as the invalid game. For each saved 180° input, first try two clockwise or two counterclockwise taps. If neither works, walk the entire graph of left, right, descent and quarter turns. Preserve the choice of hold, four occupied cells and spin credit, including on a perfect clear. A spin credited on an empty field may affect points while leaving attack unchanged. If the quarters miss, run the same walk with half turns allowed and require a positive result.

Count locks requiring the missing edge separately from locks that fit but cannot reproduce the same spin label. Replay each substitute through Z-Spin and check every exchange. On a failure to substitute, play the recorded move and continue. This gives an exact count on these trajectories. It cannot tell us the outcome of a different game.

## Start again with the restriction

Use Z-Spin v79w and the same opponent builds as the main series. Use the larger 9,000 µs allowance from the head start series for both opponents, with the original cooperative 4 ms target on the home side. Pin to the same CPU as before, run one game at a time and keep settings, scoring and information as in the main test.

Remove direct half turns from the home player's exact graph and T forecast for this comparison. Also remove them from the TypeScript route finder for **both** sides. Only the two quarter turns can appear in a verified command stream. The imported programs continue to choose their own moves by their own rules. If either side proposes an unreachable landing, mark the game invalid as usual and retain it. Record excess invalids, clock differences and ways the visitors might still be at a disadvantage. Leave the original comparison unchanged.

Use seeds 2630001 through 2630128. Alternate order over blocks of eight paired deals per matchup. Play both seats against CC1 and CC2 with both rotation settings. This gives 1,024 games. Record the score across complete pairs in each matchup. For the difference keep only seeds with all four games complete for that opponent. Use 10,000 bootstrap resamples of whole deals, with paired outcomes per seat and ties worth half. Report extreme bounds assigning each invalid game zero or one. Separate CPU times from reply times and count over-budget moves. Treat this as a sensitivity check using one deadline per side. Neither build gets chosen on the results.
