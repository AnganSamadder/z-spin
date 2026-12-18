# What should a player do with just two previews?

Plan written 14 December, 06:59 UTC, before running these builds. The starting version is v104save. It uses the same Survival player as v101wide. The [first width study](../width/README.md) leaves two previews alone.

## Two changes that might help

**More boards.** The search usually carries 24 boards. Increase this to 64 only when five garbage rows or a stack ten cells high are present or due. Count public warnings within six placements. Blind does not send warnings.

**More ways to answer a reveal.** Suppose the computer is deciding between two first moves. It can play either one now. Before it has to play the second move, a piece that was beyond the preview will come into view. The current forecast chooses a line through the visible queue and only then asks what it can do with the extra piece. Try letting each possible new piece choose its best continuation among lines sharing *the same first move*. This is already useful for [digging](../../../dig/forecast/README.md).

The information boundary matters. Cowling, Powley and Whitehouse describe how a search can [overrate a move by allowing different decisions in indistinguishable states](https://eprints.whiterose.ac.uk/id/eprint/75048/1/CowlingPowleyWhitehouse2012.pdf#page=2). Here the set of allowed first moves, their ordering, and the public bag remain fixed until the next draw. The first move includes the hold choice. The usual sampled follow-ups still estimate distant play, so the result applies to this single forecast.

## Selection and verification

Test both changes separately and together in Strong Survival with two previews, on Survival, Blind and Torrent. Recovery, rescue probes, other modes, preview lengths and qualities are outside the proposed change. Use the real host and release WASM without deadlines. Preserve the decision digests and all ordinary counters.

* Development uses seeds 2510001 through 2510096, with a limit of 750 placements in Torrent and 1,500 in Survival and Blind. Compare each variant to the same v104save starts. For each mode select at most one variant. Require more placements on average, no decrease in the mean of the shortest quarter, and at most 2.25 times the control's total expanded placements per lock. Rank eligible variants by gain in the capped mean plus a quarter of the gain in the shortest quarter. Break ties by lower work.
* Hold out 2511001 through 2511512. Use a 1,250-piece limit on Torrent and 3,000 on both others. Select and record the builds before starting. Require a positive lower bound on the mean paired gain at 98⅓% confidence, resampling the 512 seed differences 24,000 times. Allow three comparisons even if fewer modes qualify. Require no decrease in the mean of the shortest quarter, and the same work limit. Report the worst regression in each comparison.
* An invalid action, substituted target, interruption or incomplete confirmation blocks a positive finding. Compare a narrower production patch with the selected configurations under identical public observations, including the cases that stay unchanged. Check web worker delivery separately before shipping. Do not treat a fixed amount of search as a fixed time.
