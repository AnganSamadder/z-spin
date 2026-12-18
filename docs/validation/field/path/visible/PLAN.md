# The visible wave, at a longer limit

I set this plan at 18:15 UTC on 14 December after reading the [original Strong test](../README.md) and the [224 earlier Max pairs](../widest/README.md). The earlier results are suggestive. Strong with five previews on ordinary Survival gained 78 placements on average, and Max with five previews on Torrent gained 77. Both intervals included zero. Neither preset changed. The fitted Max search did cut measured CPU. This is a new test using longer games than the Max trial, with enough deals to tell a stronger effect from the shorter samples. We will publish the result whether or not it changes a preset.

All decisions use the integrated v121sprint host and WebAssembly. The player is Survival with five previews and a filled reserve when available. Keep empty hold legal from the start. Set the time budget to zero so the amount of work is reproducible. Keep every failed seed. Check target, route, spin, points, row clears, rise schedule and attack with a second grid. Use the real public information. No hidden future gaps or wave data. The runner may change only the current evaluation ID from 18 to 21. That ID selects the fitted weights, their Hold value and the one-twelfth price of earlier boards on the path. The public warning and every other parameter must match.

## Ordinary Survival · Strong

The starting hypothesis is that fitted costs help mostly when a field is crowded or a large wave is about to rise. Try these six fixed settings on 192 starts, 2660001–2660192, with 3,200 placements allowed. Consider the warning near if it is at most six placements away. Add its rows to both current height and count of garbage when near. All triggers are recalculated at every decision.

1. **Stock** uses 18 throughout.
2. **Always** uses 21 throughout.
3. **Pressure** uses 21 if the adjusted height is at least ten or there are at least five adjusted rows of garbage. These are the player's normal conditions for widening the search.
4. **High** uses 21 when adjusted height is at least thirteen.
5. **Rush** uses 21 when there are at least eight adjusted garbage rows.
6. **Soon** uses 21 only when the next rise is near.

Choose the candidate with the largest sum of the change in mean and the change in mean of the shortest quarter, subject to both changes being positive, and no more than 10% more CPU or fresh evaluations per lock. Ties go to the earlier candidate. If there is no qualifier keep the preset. If there is a qualifier save the choice before running the validation. Use 768 new pairs 2661001–2661768, then another 512 pairs 2662001–2662512, both capped at 4,000. Do not switch to a runner-up or change any thresholds based on the results.

## Torrent · Max

Test the same fitted cost used in the original comparison with no variants or development. Use 512 fresh pairs on 2670001–2670512. Set the cap to 4,200 to give a strong player more room before the limit. Keep the original 112-wide search and the full continuation vote. No other styles, modes, preview counts or strengths are candidates here.

## Before changing the game

Treat Survival and Torrent as distinct decisions. Require a gain in mean lifetime of at least one percent, a two-sided 95% percentile interval above zero and a positive gain in the shortest quarter in **each** required validation set. Use 20,000 paired resamples of whole seeds, recalculating the shortest quarter on every draw. Keep all capped games. Count the losing placement in the duration. Report wins, ties, losses and average time, cap counts, action counts, mean fresh evaluations and individual regressions. Require all games legal without substitution, no interrupted searches, and per-lock CPU and fresh evaluations each at most 110% of stock. The earlier inconclusive trials stay separate. These intervals apply per comparison.

An offline pass earns a test in the actual game. Check a failing old placement where available and its corrected inputs. Confirm that the new host emits the tested search, including cache reuse. Test against the older player at 30 pieces a second under an ordinary browser clock and a fourfold CPU slowdown. Require no invalid commands or stale replies. Fraction of full answers must not fall by more than two percentage points on either schedule. Record the cost of the other choices. If accepted, change only this preset, keep the fixtures and rerun all affected release checks.
