# Two moves changed under slowdown

I checked the 15 December run after the deadline trial. Only one of the solo games used moves different from fixed work. The browser put two pieces elsewhere on **Blind 2610001 at Max with five previews**. The recorded game reached its 180-piece stopping point. We know its overall number of provisional choices (two), but the timing file does not pair those choices to individual turns.

I wrote down this follow-up at 08:17 UTC. Find the two pieces by solving the recorded positions again with no clock. Start each experiment just before one difference. Play the browser's choice on one copy and the untimed choice on a second copy. Reset the search cache at the fork. Then play the same fixed-work Max policy for both, until a loss or 1,500 more pieces after that choice. Preserve the actual piece and gap sequence. Keep each policy blind to the schedule and future pieces outside the five previews.

Report both first moves, the immediate visible geometry, the next wave, the first point when either line hits trouble, and both results. Check the four recordings against the separate grid. This example was selected because the routes differed. It does not estimate the general cost of slowdown.

## All four branches reached the cap

The changed moves were **131** and **138**. Each came just before a hidden rise. In each experiment one line first got down to three spare rows or fewer over a thousand pieces before the other. Which player encountered that pressure first changed between the two experiments.

| Piece | First move | Lines | Wave | Empty rows left | First turn with fewer than four | Last turn |
|---|---|---:|---:|---:|---:|---:|
| 131 · [Browser](two-forks/131-actual.zspin) | Turn the L halfway around, then drop | 0 | 2 | 16 | 1,538 | 1,631 |
| 131 · [Untimed](two-forks/131-expected.zspin) | Swap for S, descend, slide right to the wall and drop | 0 | 2 | 15 | 305 | 1,631 |
| 138 · [Browser](two-forks/138-actual.zspin) | Right wall, turn the S clockwise, drop | 1 | 3 | 15 | 271 | 1,638 |
| 138 · [Untimed](two-forks/138-expected.zspin) | Right wall, clockwise, descend, turn again, drop | 1 | 3 | 16 | 1,538 | 1,638 |

The two rows that first got down to two empty rows on 1,538 actually describe the same game up to 1,631. After the first browser move, letting Max play from 132 makes the untimed choice on 138. The 5,328 inputs through 1,631 and their board digests match. The replays use different clocks because each switches from actual browser time to a four-pieces-per-second playback pace where it branches.

To try the second move yourself, open [the browser download](runs/slow-03/game.zspin), press **J**, enter **138** and select **Before**. Both moves fit. Watch what happens to the right edge.

See the [four results](two-forks/results.json). To repeat with the shipped WASM and recordings, run this in `tetris/`. Each replay includes the position's real history.

```sh
set -eu
out=$(mktemp -d "$HOME/z-spin-choice.XXXXXXXX")
node ../docs/validation/release/two.cjs "$out/branches"
diff -r "$out/branches" ../docs/validation/release/two-forks
```

The [script](two.cjs) also requires the untimed choice at the start of each branch to agree with the earlier full solve. The replay check uses a separate grid and reconstructs the hidden waves after play.
