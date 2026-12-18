# What if the player prices risk over several turns?

A rigid one-turn safety check can force an expensive move even when a seven-row packet has only a small chance of arriving. Test a softer rule during search. This plan comes after the loss analysis, the eight control checks and a short safety pilot. The [one-turn check](reserve-plan.md) is still running. No results from the new streams were used to pick costs.

Use the standard irregular scenario, public bag tracking, first fitted costs, depth six when possible and a width of 24. Use 256 new seeds, 180,001–180,256, up to 2,000 locks. No use of unrevealed arrivals. Run the control and three prices with the same piece and rise streams. Keep the forecast of the next unknown piece in all four.

Let `a` count the turns since the last observed rise, including the current decision. It starts at one. The first new packet is equally likely at each integer from `max(a,5)` through 15, inclusive. The amount is uniformly one through seven. At each step of a candidate line that could get that **first** packet, test the post-clear board against all seven amounts. Charge the expected cost of the lifts that immediately overflow or block the next spawn. If the next spawn is unknown, average over the public remaining bag. Accumulate the charges over the visible placements, including in the final comparison after the extra draw. Use the same cost unit as the field evaluator.

- Control pays nothing.
- **Primary** pays eight times the linear cost of one player-created hole for a certain death.
- Two and 32 times that cost are secondary sensitivity checks.

The penalty units express a preference. They are not a calibrated value of a life. The model stops at the next packet. It omits the effect of nonfatal rises on later play and any subsequent packet. The usual policy resumes with an updated snapshot on every real turn.

The primary result is the mean gain in capped duration versus control with the same paired interval as in [methods](methods.md). Include completion, losses by type, workload and execution agreement. Check the penalty against an independent implementation over varied boards, spawns and packet ages. Verify control fingerprints against earlier 5,000-piece games. This study is supplementary. Leave the main archive unchanged.

## Longer follow-up selected after the first test

The eight-hole price did not clear the uncertainty test. The exploratory two-hole rate had the largest positive observed change, +49.6 locks, with a paired interval from −6.5 to +107.7. Its performance on those streams now counts as selection evidence.

Freeze the two-hole setting at 2,176. Compare just that setting with zero in 512 new pairs, seeds 200,001–200,512, irregular arrivals with a 5,000-lock limit and all other settings unchanged. The primary outcome is paired capped duration at this longer limit. Report milestone survival, including the cap, and the cause of each death. Do not pool results across the limits. Require the lower limit for the mean gain to exceed zero before recommending the additional computation for this objective. If it does not, retain the earlier baseline. Do not choose another value on these follow-up seeds.
