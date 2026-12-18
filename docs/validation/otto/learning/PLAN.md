# How much is a safe board worth in a duel?

On December 14 at 22:32 UTC I set up a follow-up to [Strata](../strata/README.md). This is a test of the offline player on Otto's own field. The game in the browser has other rules. Keep its planner and its scoring separate.

One ongoing problem is the price of an unfinished attack. Z-Spin can keep a chain going, break it to send a big packet or get stuck waiting for the right piece. The [earlier experiments](../strata/JOURNAL.md) showed that simply paying for more canceled rows didn't work. What if the price of a board came from what that player could actually do with it in the next few turns?

## Fixed controls

Use the same source and WASM as Strata, the same unmodified offline referee and driver, both hand and neural opponents, five visible previews, 350 locks a side, 15 frames per piece and sampler 79313. Keep Max, the original 80-wide guest beam, opponent width 96, the original forecast, candidate order, referee's route finder and no live clock limit. No weight fitting, search changes or suggestions from either opponent are allowed inside a game. Every proposal must go through the same referee as before. Never import the opponent's weights, code or observations into the learner.

Use separate stages, one at a time. During development either a score of one for a win and half for a draw or the equivalent score out of two is fine. Keep losses and invalids with zero points. Rejudge the full input files. Require zero invalids to recommend a player. The result of a particular seed can in principle change even after a better fit on future points.

## Learning

Use Strata's own public observations before each move on **2800001 through 2800048**. Each seed has four games, with both seats and both opponents. The first 36 deals train a linear correction. The other twelve measure prediction on unseen games and never update the coefficients. Compress the field into public features already used to judge a landing, such as cover, material, pressure, reserve, charge and clear streak. Count holes in ordinary cells separately from gray rows. Don't use the shapes or locations of unseen rows, the seed, the name of the opponent or their next move. Timing of the arriving pressure is public.

For each position compare the existing value with the player's subsequent returns. The target is discounted attack plus the old value at the end of the window. Include a loss penalty and a win credit if the game ends early. Ignore a target that would extend past a cap. A draw still has all its earlier turns. Fit a regularized correction on the training starts. Center any per-turn baseline on training data alone. Use a short horizon, a longer one and a variant that discounts cancellation further. Apply the estimates conservatively and at full strength. No model inference across machines or servers is required. All fitted prices become short sums of integers. Record both predictive error and how often alternatives actually change a placement. Prediction alone cannot win this test.

## Play for points

* Use **2801001–2801016** for an initial screen. Give all six versions and the old player both seats against both opponents. Rank by points after excluding any invalid or a mean CPU over 115% of the old guest per decision. Break ties by the weaker of the two opponent scores, then by lower CPU, then by name.
* Send at most the best three eligible players to **2802001–2802032** against a fresh control. Choose by combined score across the two sets, subject to zero invalids, at least parity against the combined control in the second set and at most 110% of control CPU overall. Use the same tie rules. Require a positive combined score difference to continue. If none qualify, keep the old guest.
* Freeze one patch and WASM hash before opening **2810001–2810192**. Play both engines on every deal in both seats against both opponents. Do not adjust anything based on these runs. Repeat the first two deals to check event digests. The score difference is the mean of the four paired outcomes on each seed, averaged over seeds. Use a percentile interval with 20,000 resamples of whole seeds with replacement and random seed 6417. Report both opponent splits, wins, losses, caps, invalids, timing per player and legal input totals. Retain any forfeits. Do not count repeats in the estimate.

The new challenger earns a recommendation only if the combined score improves by at least three percentage points, its paired 95% interval excludes zero on the favorable side, neither opponent split declines by more than two percentage points, all histories pass independent verification, and measured guest CPU per decision stays within 110% of control. State the time ratios against each opponent separately. This is a fixed-work experiment. Even a win here would leave questions about ranking against a wider field and performance on other clocks.

## Recovery

Keep a record for each completed game. When a run stops, check every preserved observation and key trace before playing missing games on the same build and seeds. Store the raw material and all generated output on disk. Do not restart a paused batch without the owner's go-ahead.
