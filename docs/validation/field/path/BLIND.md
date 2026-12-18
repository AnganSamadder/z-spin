# Can elapsed time help in Blind survival?

Frozen on 13 December 2026 at 22:21 UTC, before the new deals. This test only matters if charging for the route passes the [earlier test](PLAN.md) in Blind survival.

A rise occurs every five to fifteen completed moves, with one to seven rows. After seeing ten quiet moves the timing is still uncertain, but only five intervals remain possible. At each step of the search, if the next rise could occur then, count how many sizes would overflow the board or prevent a known spawn. Add 600 times that number divided by the count of intervals still possible **at the start of the search**, rounded down. No move receives a warning. Recompute this price on cache hits.

I compared ten variants on 64 earlier starts, then checked a three-step and a six-step version against the unmodified route price on another 256 deals. The six-step version averaged 254 more placements before the 4,500 limit. Those games helped me choose. I used the first four for a cross-check with the actual game.

Compare [v84clock](quiet.patch) with v81pace in the real game using 768 unseen seeds, 1582001–1582768. Count placements through 5,000. Hold Strong, Survival, five previews, reuse and the search budget fixed. No clock cutoff. Use 20,000 paired resamples of whole games. Adopt only if the 95% interval for the change in mean excludes zero in the positive direction and the shortest quarter of games does at least as well on average. Reject any substitution, invalid result or interruption, and check how many reached the cap on both sides. Report regressions too. No claim about other preview counts or time-limited play follows from this test.

## Correction before starting the new deals, 22:25 UTC

The initial [port](lab/horizon/tail.patch) also charged for steps past the sixth. The simulator stops at six. The first four games matched on totals but I found [six different placements](lab/horizon/mismatch.json) at the end of seed 1282103. A regression expecting zero got 381 on the seventh step. I corrected the horizon and changed the candidate label from v84quiet to v84clock. The original weights, route costs, rules for accepting the change and 768 deals are unchanged. No new deals had been run.
