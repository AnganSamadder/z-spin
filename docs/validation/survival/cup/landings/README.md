# Could I have saved this piece?

Open **Replays → Blind · All 26 landings → Show setup**, or start the game with `#all-landings`. Look at the board on the left first. A move can land quite high and still be the best choice if it removes the rows underneath it. The board on the right shows the result of the clear, the rise and the next spawn.

On piece 55, try **Safe only**. Step through the list. How many choices actually remove a line? Which ones let you play without the piece from Hold? **Try piece 55** gives you an empty set of inputs at that turn. **Play on from here** plays the displayed route for you and starts at the next piece. **R** starts over at the position you chose. **Pause → Back to replay** takes you back to the original setup. You can also open your own recordings, press **J** or tap the turn counter, enter a piece number and choose **Compare landings**.

## What counts as one landing?

* Start at the beginning of the turn on the recording. Restore the field, current piece, reserve, queue, random streams and scheduled waves. A partial last turn, even one that failed on hold, still has a starting position.
* Consider each possible resting place using either the active piece or a legal hold. Different turn directions that fill the same four squares count once. Keeping or spending Hold changes the queue or reserve and counts separately.
* For each set of squares, find a route from the actual spawn. A piece has to reach those squares through a sequence of legal inputs, including any tuck or wall kick. Count only the placements the ordinary game can execute. The route shown for the recorded landing may differ from the original inputs and therefore score differently.
* After the clear, apply the wave and try the next spawn. A landing succeeds if the game can continue or the rescue is complete. That says nothing about the next turn. The filter groups successful choices. Within each group the list favors more space overhead and fewer inputs, keeping the recorded landing first when available.
* Verify the placement and the resulting game fingerprint again on the practice branch. The original recording stays intact. Branches from old recording formats apply the current movement rules from the moment you take control.

This is hindsight. We can see the exact wave, future draw and hole positions after the fact. The live engine doesn't get that information in Blind. For advice under the public rules, use **Find a save** instead.

## Check the claim

Only **one** of the fifteen ways out on 55 clears a line. It drops the I low before turning it into column seven. Six other I landings leave one empty row on top, and one leaves two. Nine upright I choices go over the top.

Hold gives you the O. Seven positions survive. The other two fit under the ceiling but block the next piece. In two of the successful positions the stack also reaches the very top. Counting empty rows alone can't distinguish them. The next shape has to fit.

| Recording on seed 1276136 | Surviving placements | Reason the chosen move loses |
|---|---:|---|
| Survival | 15 of 26 | The upright I on the right goes over by one cell. |
| Versus | 0 of 51 | The wave already covers every legal landing. |
| Cold Clear | 0 of 51 | Same wave, a different board with no way out. |
| Cold Clear 2 | 0 of 51 | The last chance came on an earlier turn. |

[Open the two saves](../exits/README.md) for a comparison beyond the wave. These four runs were selected because of a shared loss. See [the full trial](../README.md) for the game's rules and other outcomes.

## Verification

The [independent check](oracle.cjs) enumerates reachable poses with the test suite's grid traversal. It compares each footprint, hold, clear, wave, next spawn and resulting field. It then replays the actual commands and reloads a sample of branches. Its [result](oracle-full.json) includes the recorded solutions and every landing from piece 55 and the Flood drill. The three replays of piece 55 agree on every route even though they recorded different moves.

I checked 41,211 landings over 869 turns in 28 recordings. The checker replayed 138,418 commands, opened 2,885 branches and found six positions with no save. Counts include repeated positions in the example games. There were 547 locks above the visible field, 788 overflows and 285 blocked spawns. Those are three distinct reasons to lose.

Run from the built `tetris` directory.

```sh
study=../docs/validation/survival/cup
d="$study/landings"
work=$(mktemp -d "$HOME/.cache/zspin-landings.XXXXXXXX")
node "$d/oracle.cjs" "$study/examples/first" > "$work/check.json"
cmp "$work/check.json" "$d/oracle-full.json"
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node "$d/layouts.cjs" > "$work/$browser.json"
done
```

The checks use [Chromium](layout/chromium.json), [Firefox](layout/firefox.json) and [WebKit](layout/webkit.json) on desktop. Each tested 80 offline views. The timing includes the browser test click and wait. Physical mobile performance will vary.
