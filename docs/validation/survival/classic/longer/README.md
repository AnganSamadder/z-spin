# The 5,000-piece rematch

**The new Survival player went farther on 67 deals and lost ground on 58.** It reached the limit 121 times, up from 102. On another start it lost 4,780 pieces, almost as many as it gained against [the one exception](../README.md#the-one-deal-where-cheese-beat-survival). In this follow-up its shortest quarter did worse.

## Blind survival, five previews, Strong

| Sample | Old → current mean | Change, paired 95% interval | Mean of shortest quarter | Change, paired 95% interval |
|---|---:|---:|---:|---:|
| 256 pairs | 3,317.81 → 3,438.35 | +120.54 [−55.89, +301.38] | 928.19 → 833.78 | −94.41 [−277.66, +106.34] |
| Omit 2301144 | 3,330.70 → 3,432.23 | +101.53 [−74.77, +277.84] | 942.44 → 818.62 | −123.83 [−301.40, +68.60] |

All four intervals include zero. I used 20,000 paired resamples, taking the shortest 64 (or 63) games of each player in each draw. A limit counts as 5,000. Beyond that we have no measurement. The two [earlier tests](../../../field/path/aftermath/README.md) used separate sets of 512 deals and a cap of 4,000. Their shortest quarters both improved. I kept the player selected there. This [later test](PLAN.md) started after seeing the result of the unusual game on 2301144.

The engine changed its first move or a later placement on 251 deals. **131** lifetimes tied. The old player ran out of room under an incoming wave 100 times, blocked the next piece 47 times and locked above the field seven times. The new totals are 94, 39 and two. Against the old Cheese player, current Survival went farther 255 times, tied once and never lost. That includes the large regressions against its own predecessor.

What if we swap only one move? I [replayed the first disagreement on every one of those 251 deals](forks/README.md). Try [The next wave](forks/the-next-wave.html) to see how the same pair of moves can switch places when the pieces you couldn't see arrive.

## Check it

The [runner](check.cjs) sends exactly the public position from the game. With the estimate off, it drops the elapsed count of pieces since the last wave and selects request layout 4. The response differs in format only by the version tag, which it checks and translates for the new host. The [records](trials.jsonl.gz) match **all 256** historical v97check controls on the 16 selected fields, including work counters and command, clear and rise digests. Every command sequence was also played on a separate grid. In total the two current runs covered 1,729,577 pieces and 5,614,086 commands.

To repeat the [analysis](results.py) and the games, use the same setup as [the parent study](../README.md). Start here. The final argument to `repeat.py` selects one to three workers. The files on disk use eight seeds per checkpoint. Repeat into a fresh directory to compare the uncompressed rows and the [full results](comparison.json).

```sh
set -eu
p=$PWD
python3 -B results.py | cmp comparison.json -
cd "$ZSPIN_VERSIONS/v121sprint/tetris"
python3 -B "$p/repeat.py" "$WORK/longer" 1
```

## Play the losses

Load two recordings in **Replays → Two ways to play → Compare two files**. Choose **Split**. On a single recording, press **J**, enter the final piece and choose **Compare landings**. The numbers below count landings with a particular choice about Hold. A landing can have several input routes. This check uses the actual arrival on the recording. Neither player saw it coming.

* **2301236 · 5,000 → 220.** [Before](replays/blind-2301236-Survival-strong-v97check.zspin) and [after](replays/blind-2301236-Survival-strong-v121sprint.zspin) agree on the first 185 moves. On 186 both swap to a J. The old choice goes farther right and turns counterclockwise. The new one turns clockwise. Much later, three waves add 20 rows in 18 placements. The last wave sends seven when there is room for four. None of 26 landings saves this field. **Find a save** gets through 228 by [going back to 177](replays/blind-2301236-Survival-strong-v121sprint-save.zspin), before the first different move.
* **2301107 · 5,000 → 256.** [Before](replays/blind-2301107-Survival-strong-v97check.zspin) and [after](replays/blind-2301107-Survival-strong-v121sprint.zspin) part ways on 30. Here the last stack has exactly enough space to take the wave. The horizontal I blocks the next piece. Just two of 34 landings get through. Try turning the I clockwise and moving to the left wall. Here is [a longer recovery](replays/blind-2301107-Survival-strong-v121sprint-save.zspin).
* **2301180 · 452 → 5,000.** This was the next largest gain after the known outlier. The [first player](replays/blind-2301180-Survival-strong-v97check.zspin) keeps the I on 134. The [second](replays/blind-2301180-Survival-strong-v121sprint.zspin) swaps to a J. Six of 68 final landings save the losing field. [A double with the T](replays/blind-2301180-Survival-strong-v97check-save.zspin) leaves two rows.
* **2301111 · 49 → 49.** [Survival](replays/blind-2301111-Survival-strong-v121sprint.zspin) and [Cheese](replays/blind-2301111-Cheese-strong-v97check.zspin) tie on this one start. Cheese has nowhere left to go. Survival can play 49 of 68 landings safely but swaps for a T and leaves too little room. Only four placements had passed since the last wave. A seven-row rise on the fifth is one outcome in 77 under the generator's uniform draws. [Try the L](replays/blind-2301111-Survival-strong-v121sprint-save.zspin).

The [last-move counts](replays/cases.jsonl) and [alternative routes](replays/rescues.jsonl) show what was still possible on each recording. They cannot tell us whether the player should have preferred a different move when it first diverged. The [branch experiment](forks/PLAN.md) asks that question directly.

To reproduce these four examples, keep the variables and working directory from the last command above.

```sh
out="$WORK/regressions"
node "$p/../one-loss.cjs" "$out" --tails > "$WORK/tails.jsonl"
mv "$WORK/tails.jsonl" "$out/cases.jsonl"
node "$p/../../../field/path/aftermath/rescue.cjs" "$out" > "$out/rescues.jsonl"
diff -qr "$p/replays" "$out"
```
