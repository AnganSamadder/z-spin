# Could one hole switch the winning side?

Set at 18:40 UTC on 14 December 2026. This follows [The next wave](../EXPLORE.md). I know how the two recorded moves on piece 186 did with the original hidden pieces, a five-row first wave on 196 and the original sequence of holes. A, which turns the J to the left, survived 40 placements. B turned it right and overflowed at 220. I also know of a case in which B wins when the hidden pieces, holes and later waves change together.

## Change only one number

Stay on seed 2301236. Start just before 186, keep all public and hidden information identical and change the size of the first wave from four to five, just as in the viewer. Keep the displayed five pieces beyond the active one. Give the engine no warning. For each of those five incoming rows move the hole to every other column. The rest of the game uses the original sequence of holes, consuming each value once including the one we replace. Recheck all the later packets. Use both recorded moves and every other distinct reachable hold and footprint. After the first choice let the same current Strong player with five previews play from a cold cache. Use fixed work. Stop on a loss or after 40 total placements. Count all four pair outcomes for A and B. Include the unchanged arrangement as a control. These are 46 controlled schedules, not a random sample. No hypothetical arrangement is claimed to come from another game seed.

## Try a third move

Pick one alternative outside A and B by ranking all the other legal answers first by survival count over the 46 schedules, then total pieces placed. Break ties by shorter route, then by occupied squares in increasing order, then prefer the current piece. Freeze this answer before testing it away from those schedules. Only L or J can be played, so spin credit cannot alter the attack in this experiment. Confirm the independently enumerated squares with routes in the game.

Test A, B and the chosen third move together in each of two sets. Generate the hidden parts of the remaining bag, future bags, holes and later waves afresh. Keep all information common across the three choices within a test. Use the same mechanism as the [previous experiment](../forks.cjs) with disjoint draw keys starting with `one-gap/v1/`.

* On 512 new draws require a rise of five rows on 196.
* On 16 new draws for every possible arrival and size, average over 1,232 futures. Each of the 77 pairs of time and size receives equal weight.

Report survival through the first rise, through the 40th placement, and average length up to 40. Compare B and the selected alternative to A on each outcome. For each conditional draw sample use 20,000 paired bootstrap resamples. For the varied schedule resample within each of the 77 combinations. Include a confidence interval per comparison. This is an exercise on one position. It cannot choose a replacement for the game's policy.
