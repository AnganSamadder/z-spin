# Can the piece actually get inside?

On the new player's board at 93 on deal 2500360, storing I gets 672 ideal finishes in 720 tries and covering four gaps with the I gives zero. The v106sprint comparison of endings estimates some placements geometrically. This study asks whether more accurate forecasts pay off when a placement closes a cavity. Even an optimistic forecast must give way to the ordinary proof at every actual lock.

## What to measure first

Use a private native build to log the geometric scores, early verification and ranking. Keep the unmodified options for Strong and five previews. Generate all legal moves at 93 on this board using the real first move generator. For each of six possible first reveals, choose one move on 94, independent of the second draw. Check all five remaining draws from there with the six-piece solver, rejecting any interrupted search. Count both the chosen action and the maximum. This checks legality under the Z-Spin rules. Never give the engine a peek at the actual hidden order.

## Development and decision

Reuse v106sprint comparisons only for development. Start with a study of the 37 failures from 2500001–2502000 and the 196 failures of the earlier experiment. Check for losses as well as gains on a mix of successes and failures from those same starts. Consider lowering a score when a projected placement would enter a closed pocket, and rechecking the most consequential uncertain forecasts. Keep any new work inside the existing interruptible search. No filters that could eliminate a legal placement in the real game.

Only consider a candidate that addresses the motivating example, has a positive net effect in development and retains other settings. Compare costs starting at the same board. Select the simplest method within a tenth of a percentage point of the best success rate that costs at most 15 percent extra CPU for the full game and has a 99th percentile under 16 ms on 93. Disclose changes to architecture, tradeoffs and methods discarded.

Freeze a single change and its checksums before using **2530001–2540000** for a paired test of Strong Sprint with five previews on the integrated player. Budget zero gives a fixed amount of search. Warm up both sides. Retain all deals, alternate order and count any deviation from a legal lock, interruption, or failure to clear 40 lines as a failed trial. Require a gain in the share reaching 100 placements with a two-sided exact McNemar p below 0.05, no increase in the mean number of placements, at most one more command per race and the same two timing gates as development. Verify selected changes with the normal live host as well. If support remains weak, retain the previous behavior. The one troublesome example is no reason to change everyone's game.

