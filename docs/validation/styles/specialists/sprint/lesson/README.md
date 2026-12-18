# Save the T?

Both players have 36 lines, an L in play and a T in hold. There are eight pieces left if you want to finish in 100. The T clears a row immediately. Should you use it?

Open **Replays → Two ways to play → 40 lines · Save the T? → Watch both**. You start just before piece 93. The outlines show two legal choices. Step one piece at a time. **Beat A from piece 93** gives you nine seconds to beat the original player. Both recordings assign one second per piece for practice. The clock is a teaching aid. For actual search times and the 10,000-pair test, see [Setting up piece 100](../late/README.md).

<details>
<summary>See the ending and try the controls</summary>

Player A spends the T for a single. Player B keeps it and slides the L along the floor to the left. The first 92 placements were identical. After the next drop A leads by a line.

```text
A plays T       B plays L
                ...L......
#.....T...      #LLL......
#####TTT##      #####...##
```

B needs three more rows after piece 98. Hold brings the T back into play. Turn it into the slot on the right. One line disappears and leaves an exact fit for the O.

```text
99              100
#######T..
######TT..      ########OO
#######T##      ########OO
```

With the default keys, tap the following. Each ↑ locks one piece. Use repeated taps toward the wall or hold that direction. On 99 the T has to move one column back from the wall after dropping.

| Piece | Keys |
|---|---|
| 93 · L | ↓, all the way left, ↑ |
| 94 · J | All the way left, ↑ |
| 95 · I | All the way right, ↑ |
| 96 · Z | ↓, X, X, ↑ |
| 97 · S | →, ↑ |
| 98 · I | ←, ←, ↑ |
| 99 · T | C, all the way right, ↓, ←, Z, ↑ |
| 100 · O | All the way right, ↑ |

B clears 40 lines in the fewest possible placements. A needs one more piece and finishes with four blocks left. **R** returns you to the same decision. To slow the ghost down, choose **Back to replay**, change the speed and select **Race → From piece 93**.

</details>

## Did B just get lucky?

The O was invisible at the start. The five previews showed J, I, Z, S and I. There were six pieces still hidden in the bag. Their first two could arrive in 30 orders. The player had to choose before seeing either.

I tried all 720 orders of those six pieces. For each order I played the first move with either version of Sprint and then handed the next seven moves to either version. The four combinations used the same five-preview limit. Only a copy of the recording's unrevealed bag changed. The game drew the pieces one by one. The test checked that swapping pieces still hidden at any decision could not change the observation or the command.

| Piece 93 | Play 94–100 with the earlier player | Play 94–100 with the later player |
|---|---:|---:|
| A · Spend T | 528 of 720 | 528 of 720 |
| B · Keep T | 672 of 720 | 672 of 720 |

On this board, **the first choice accounts for the entire difference**. Saving the T helped on 144 orders. Spending it never did better. Results were identical for all 24 ways to order the last four pieces after each pair. A finished on 22 of 30 pairs. B finished on 28. Both missed on S then Z and Z then S. This tests what both policies found. It does not establish whether some other route could have solved those two pairs.

I picked this position after inspecting all 552 deals that changed the 100-piece result in the 10,000-deal Sprint comparison. On 426 deals the later player succeeded where the earlier one missed. On 126 the reverse happened. Five of the gains shared the first 92 placements. Seed 2140109 illustrates the decision particularly well. Use the full set of 10,000 deals to estimate the average gain.

## Reproduce the exercise

[The 2,880 endings](orders.jsonl.gz) include the commands. [The check](orders.py) reproduces the [counts and missed pairs](summary.txt). [The original example](chosen.jsonl) lists both trajectories from their first difference. The two recordings in the game are [A](../../../../../../tetris/public/runs/spend.zspin) and [B](../../../../../../tetris/public/runs/keep.zspin).

```sh
python3 orders.py orders.jsonl.gz | cmp - summary.txt
```

For a fresh simulation, set `HERE` to this directory and `LAB` to the prepared Sprint experiment containing the original v86pre player in `ref`, the revised player in `candidate` and the matched runs in `results`. Run in a new scratch directory.

```sh
node "$HERE/find.cjs" "$LAB/ref/tetris" "$LAB/candidate/tetris" \
  "$LAB/results/primary.jsonl.gz" 2140109 > chosen.jsonl
cmp chosen.jsonl "$HERE/chosen.jsonl"
node "$HERE/unseen.cjs" "$LAB/ref/tetris" "$LAB/candidate/tetris" \
  before.zspin after.zspin > orders.jsonl
gzip -cd "$HERE/orders.jsonl.gz" | cmp - orders.jsonl
```

[find.cjs](find.cjs) checks the original game digests and lock totals. Omit the seed to reconstruct all 552 changed outcomes into `all.jsonl` and run [lessons.py](lessons.py) to inspect the examples. [unseen.cjs](unseen.cjs) verifies all 23,040 locks against the separate movement oracle, including spins and empty boards. Both unchanged combinations must replay the original deal command for command.

## Browser checks

[The game change](lesson.patch) applies to v103small. It includes the two replays and a test that plays B's ending with normal key presses. From the updated `tetris` directory after building, use the following with the matching browsers installed.

```sh
for browser in chromium firefox webkit
do
  export ZSPIN_BROWSER=$browser
  node --test --test-name-pattern='Save the T on 93|timed split|turns of a T on 94' test/play-browser.cjs
  STORY=keep node "$HERE/compare-sizes.cjs"
  STORY=turn node "$HERE/compare-sizes.cjs"
done
```

[The layout check](compare-sizes.cjs) measures painted text, control bounds, results, and whether the lesson remains visible. All 16 sizes passed at four points in the [Sprint game](layout/keep.jsonl) and three points in the [Blind game](layout/turn.jsonl) in each browser. This used desktop browser engines and touch emulation.
