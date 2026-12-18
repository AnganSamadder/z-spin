# If streaks stop paying, can the player change its mind?

Written on 15 December 2026, 01:57 UTC, before building or running these players. The [previous comparison](../bonus/README.md) removed the bonus from the referee and left all planners alone. The third consecutive clear paid nothing extra, but Z-Spin kept planning for extra attack. Run a new experiment under the rule with no streak bonus. Keep all other scoring, movement, hold, visibility and cancellation rules. This is an offline arena experiment. Leave the game unchanged.

## Four versions of the same player

1. **Stock** uses the original Versus at Max from v121sprint. This is the same setup as the previous series without the bonus.
2. **Rows** expects no attack for a streak during search. The board price still gives 20 units for each link of a streak up to six.
3. **Aligned** expects no extra rows and also stops giving the streak any value on the last board. This is the primary comparison with Stock. Removing the bonus twice is deliberate. One use affects rewards for placements and cancellation. The other is an estimate of how good the position will be in the future.
4. **Chains** starts with Aligned and tries to improve back-to-back play. Put more value on keeping a difficult clear chain, preparing T slots and leaving a well with an I in reach. Increase the reward for a quad. Reduce the cost of spending a line. The changes are 11 → 32 for back-to-back, 132 → 166 for setup, 6 → 12 per unit of well depth, 14 → 23 for a quad and 31 → 23 per line spent. All are guesses. Forty units are worth a row sent today.

For the last three, apply a literal edit to a disposable Rust tree. Rebuild Stock too, require identical WebAssembly to the previous study and keep the bindings identical. Run the same independent referee and smoke controls against each player. Use the previous referee that pays no streak bonuses on both boards. Do not change the opponents or tell them the new scoring rule. Only Z-Spin gets to adapt here.

## Games

Use the same two native builds, clocks and retained arena as the [bonus study](../bonus/PLAN.md). A four ms cooperative budget, 80 positions per layer, six layers, five previews, hidden meters, delays of 2,700 and 2,890 microseconds for the original Cold Clear and Cold Clear 2 on logical CPU 17. Every seed gets both seats and both opponents. Test the machinery once on 2839001 and 2839002. Run 160 unseen seeds 2840001 through 2840160 in chunks of eight. Each version plays 320 games against each opponent with a cap of 350 placements per board. Cycle the order of the four versions, reverse every four chunks and alternate which opponent plays first. Keep timeouts, invalid games, any partial files and every result. No tuning, extensions or substitutions based on the score.

## What counts as a recovery

Compare Aligned with Stock on the point score for each opponent, a win worth one point and a draw worth half a point. For each comparison, exclude entire deals with any invalid game in those two versions. Report invalid-game bounds on the difference, counting all games and assigning missing scores either way. Bootstrap whole deals 20,000 times with the same random seed 2847001. For the two primary tests take central 97.5% intervals. Call it a measurable gain only when the lower limit and the worst assignment are both above zero and both clocks pass the original study's checks. Report separately whether the score even reaches parity. The other versions and comparisons are exploratory. Give their 95% intervals. Report the number of games with each outcome, each decision clock, plus attack by source, canceled and sent rows. Use the referee on each compact match, cross-check against traces and protocol records, and account for all attempts.

These are real clock measurements. A repeated seed can play differently even with identical builds. The units are deals against fixed opponents under specific rules on this machine.
