# Would Z-Spin still win without the combo bonus?

I set this follow-up at 19:32 UTC on 14 December, after tallying the [previous games](../tables.md#where-the-attack-came-from). Against Cold Clear 2, the difference in rows credited to combos in the repeat was greater than the difference in total attacks. That tally cannot tell us who would have won if those rows had never entered the game.

## Change one rule for both players

Use exactly the v121sprint engine in both versions. Keep the scoring display, clear streak, difficult-clear bonus, spin rules, perfect clear, pending rows, cancellation order, garbage cap, protection on a clear and piece sequences. In one version the referee gives both players the ordinary combo bonus. In the other, remove the extra attack rows for consecutive clears on both sides. Keep paying score points. Update the independent replay checker separately. The two search programs use their existing evaluations and assumptions. This tests how much the existing players depend on that rule. Either might play differently after retuning.

Run Z-Spin Versus at Max, width 80, depth six, five previews, 4 ms cooperative. Use the [same native binaries](../PLAN.md), retained search, one thread on CPU 17 and the same 2,700 µs and 2,890 µs delays as the v121sprint repeat. Hide the meter from both programs. Report CPU and elapsed ratios, including any misses of the original windows. No mid-test adjustments. Swap seats. Stop on a loss or after 350 moves per player. On seeds 2740001 to 2740256, play both settings and both opponents in each block of eight seeds. Reverse that four-part order every other block.

## Measure

Report raw wins, losses, draws and invalid games. Compare only seeds with four legal games against a given opponent for the change in score. Give a win one point and a draw half a point. Compute a 95% percentile interval from 10,000 resamples of whole paired seeds. Also show the extreme possible differences if each invalid went against or in favor of Z-Spin. Inspect all disputes. Give both opponents their own result. Do not pool these games with the preceding series.

Cross-check the rule change on ordinary locks and actual attacks. Use one process per seat. Record the protocol transcript and trace, check every accepted lock independently and replay the valid games. Check that no combo bonus was paid in the modified arm and that its players still formed combos. Keep these records separate from ordinary replays, since their attacks are incompatible with the game. The normal app remains unchanged.
