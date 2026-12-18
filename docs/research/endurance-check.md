# Which parts still help over 5,000 pieces?

The [second fit](surge-fit-plan.md) selected the previous weights again. This makes its planned primary comparison a deterministic repeat. Leave those two runs unchanged. On a separate set, compare the **best genuinely different** candidate from validation (row 3, counting the incumbent as 0) with the earlier winner. Do this after seeing validation, with new test seeds and no further fitting.

Use 160,001–160,128, irregular arrivals, cap 5,000, width 24, depth 6, compact movement. All arms have the same public information. Keep the forecast and the weights separate. Test four variants.

- First fit, no extra draw.
- First fit, one extra draw uniformly over all seven pieces.
- First fit, one extra draw uniformly over the public remainder of the bag.
- Best alternate from the second validation, one extra draw uniformly over the public remainder.

The primary quantity is the per-seed gain in capped locks from the third over the first. Also compare the third with the second, and the fourth with the third. Record milestone survival, terminal cause, placement count per lock, and any target disagreement. Use paired bootstrap intervals as in [methods](methods.md). The same four-way comparison on a different opponent or attack queue would remain a separate test.
