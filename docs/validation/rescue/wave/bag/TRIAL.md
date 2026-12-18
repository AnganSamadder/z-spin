# When the last spawn is uncertain

I wrote this rule at 00:07 UTC on December 15 after the [pilot](pilot/pilot.json). It found seven regular answers with no way through the wave even under a favorable next draw. Six were Quick, one Strong. The separate first answers included four apparent misses where the player still had a chance. Those four are an important control. Leave the first move alone even if another landing would work for more pieces.

## Fixed rule

Keep every existing limitation on the [earlier rescue](../README.md) except for the required length of the queue. Require enough pieces to place through the wave under either hold choice. For the newly eligible requests, first search from the chosen landing. Accept a line through the wave if it fits every possible spawn. When no such line exists but *some* legal continuation lets one piece in, keep the original answer. If none of the endings permit even one draw, look for another first move admitting a complete line and every remaining draw. The piece that might arrive comes only from the public bag. There is no adjustment to any board price, width or time budget.

This also covers a one-piece bag. It does not let the player move an unknown piece or assume the result of a future reveal. A line can spend one more known piece filling an empty hold. When it leaves that hold empty, we can still have a fully known spawn. Use the ordinary check in that case. An interruption keeps the last completed answer.

## Verification

Use [the original schedule](PLAN.md) and v124story for every challenge. On each board matching the old course, replay the new response alongside the reference. Compare first commands on regular decisions as well as early answers. A failed rescue may report extra work. Keep its choice, cost, depth and alternatives intact. For a changed choice, enumerate the original's continuations with the independent test grid. Require zero possible spawns. Check every step in the new witness with just the public queue and bag. Play it on the actual game too. Then play a separate full game with the challenger, letting it replan normally after each lock. Require no shorter run, some longer and the original CPU thresholds. Use three browsers for the changed regular answers, testing Hint and autoplay at 30 pieces per second. Use ordinary clock and 4× CPU slowdown on Chromium. Record differences even when a faster answer is legal.

The request applies to Survival including when called by a specialist's existing emergency switch. Check direct requests by the other styles and five-preview play separately. The two builds must agree on the controls. Do not fit a strength estimate from a small number of turnarounds.
