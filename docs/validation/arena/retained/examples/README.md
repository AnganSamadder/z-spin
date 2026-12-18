# Three rows coming, two rows free

**Can you save the left side?** Open **Replays → Try a highlight → Duel · Cold Clear → Show setup**. Turn 26 is over. Z-Spin is on the left. Cold Clear has just sent three gray rows. There is space for two.

**Open in Replays → Play from here** gives you the left board. The right board switches to your local opponent. The original opponents are present only in the recordings. Press **J → Watch both boards** inside any turn-based Duel replay to inspect its exchanges.

<details>
<summary>The next five placements</summary>

On the default keys, press **C, ←, ↓, Z, ↑**. Swap for the T, move left, descend, rotate counterclockwise and lock. A T-spin single erases two incoming rows. One new row crosses from the right on the same turn.

| Turn | Z-Spin plays | Canceled | Sent to Cold Clear | New rows from Cold Clear | Left waiting |
|---:|---|---:|---:|---:|---:|
| 27 | T-spin single | 2 | 0 | 1 | 2 |
| 28 | T double | 1 | 0 | 1 | 2 |
| 29 | Z single | 1 | 0 | 0 | 1 |
| 30 | I single | 1 | 0 | 0 | 0 |
| 31 | L single | 0 | 2 | 1 | 1 |

For four placements, Z-Spin sent nothing. All five attack rows went into defense. Use **Swap seats** for the return game. This time Cold Clear is on the left and gets down to two free rows. Its J clears three on turn 59.

</details>

## Try the other comeback

**Duel · Cold Clear 2** opens after 50 turns. Both players have an I. One field has 16 rows free, the other just one. In the return game, Cold Clear 2 goes all the way to the ceiling on turn 100. A stack touching the top still leaves room to play if the next shape can spawn.

| Seed | Z-Spin seat | Other player | Turns | What ended the game |
|---|---|---|---:|---|
| 1291479 | [Left](../../../../../tetris/public/runs/cc1-left.zspin) | Cold Clear | 53 | Cold Clear locked above the visible board. |
| 1291479 | [Right](../../../../../tetris/public/runs/cc1-right.zspin) | Cold Clear | 76 | Z-Spin overflowed. |
| 1291197 | [Left](../../../../../tetris/public/runs/cc2-left.zspin) | Cold Clear 2 | 66 | Z-Spin overflowed. |
| 1291197 | [Right](../../../../../tetris/public/runs/cc2-right.zspin) | Cold Clear 2 | 109 | Cold Clear 2 could no longer spawn. |

## How I picked the games

The [main study](../PLAN.md) used the same deal twice, swapping the seats. The primary CPU budgets missed the target. A change in search time can change the result even if the pieces and seats stay fixed. These games illustrate play on Z-Spin’s rules. They cannot establish a ranking or a seat advantage.

Of the pairs with two valid games, only 29 of 1,067 against Cold Clear and 55 of 1,062 against Cold Clear 2 had one win for each player. I deliberately looked there for short games where the winner had to recover from a high stack. The [selection script](duels.cjs) gives preference to pairs that finish within 140 turns and include a close call, a recovery or a large cancellation. The [index](main/main-index.json) lists the exact files and their hashes.

The source is the archived command stream. Playback spreads each exchange over a quarter of a second so both boards can be read together. The viewer lets you change this speed. It never asks either search to repeat a timed answer.

From the built `tetris` directory, reproduce the selection in a fresh working directory.

```sh
study=../docs/validation/arena/retained
out=$(mktemp -d)
node "$study/examples/duels.cjs" main "$study" "$out"
cmp "$out/main-index.json" "$study/examples/main/main-index.json"
for file in "$out"/*.jsonl
do
  cmp "$file" "$study/examples/main/${file##*/}"
done
cmp "$out/main-cc1-1291479-zspin-left.zspin" public/runs/cc1-left.zspin
ZSPIN_BROWSER=chromium node "$study/examples/layouts.cjs" "$out"
```


## What the player sees

The first two-player view let the close button overlap the right player's name at 320 × 568. I moved the heading up and left more space below it. A focused test now checks the actual text bounds. The original replay tests also check that switching back to a solo comparison clears the guest controls.

[Chromium](layout/chromium.json), [Firefox](layout/firefox.json) and [WebKit](layout/webkit.json) each replayed the 304 exchanges. For each engine the test compared the counters with the archived command streams and checked 128 layouts. Those include the original and return games, at the selected turns and at the end, across 16 screen sizes. It ran offline on desktop. A small simulated viewport can't establish how a specific phone will perform.
