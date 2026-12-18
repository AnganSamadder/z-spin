# Two ways to get out of trouble

If you haven't tried [the challenge](../README.md), start there. One piece, three buttons. No stopwatch.

**In Replays, choose Two ways to play → Blind · Two ways out → Watch both.** You can also open `Z-Spin.html#two-escapes`. Step forward once and look at the ceiling. The two boards have just as much space. Only one player cleared a line.

| On piece 55 | Default keys | Lines | Free rows after seven rise | Free rows on 63 |
|---|---|---:|---:|---:|
| A · Quick | ↓, X, ↑ | 1 | 1 | 3 |
| B · Strong | C, ←, ↑ | 0 | 1 | 6 |

A drops the I under the lip and turns it. B holds the I and slides the O left. Both clear with Z on the next piece. Two moves later, B spends the I. Try calling the winner at piece 57, when A still leads by a row.

Choose **Try piece 55 → Play piece 55** to take over against the actual player who lost. Or open A or B and play from any point on the way to 63. You can retrace either path and change your mind halfway through.

## What happened to Max?

This test used a historical build. The [newer Blind player](../../../field/path/max/README.md) at Max with five previews now plays the O on this position. Switch between them in [the replay of the decision](../../../guide/decision/piece-55.html).

With five previews, Max stood the I against the right wall. It repeated the losing move exactly. None of the players could see the incoming rows. In these builds Max kept more possible continuations than Strong, and they valued the boards differently. This one move leaves those two effects tangled.

These are two versions of the engine playing the **same deal**. Counting the number of successful replays would give a misleading estimate of how often a player wins. Even starting a fresh game and playing from piece one, Quick and Strong with five previews reached 800 on this seed. Max lost at 55. This example prompted a wider test.

## What I checked

I replayed the first 54 moves of [the original run](../examples/first/Survival/blind/1276136.json.gz). I reset the search and tried three budgets, each with zero through five previews. Everyone except Max at five previews got through 63. I also ran all 18 from the start. From piece one the limit was 63, extended to 800 for the three full-preview settings.

I ran that test against [the original engine](v77c.jsonl) and [a later build](v109race.jsonl). The referee played 5,432 new placements. All 18 retries from piece 55 were byte-identical between the two builds. From piece one, 16 matched exactly. Both versions reached the same limits on the two remaining runs, Strong with four and five previews, via different moves.

The checker tested actual inputs, final cells, rows, points, spins and perfect clears and reopened every file to compare its final position. The solver saw the current board and public pieces. The referee kept the seed and the next wave private. These runs used fixed search work without a wall clock.

[All 72 recordings](games.tar.gz) · [Old hashes](v77c.sha256) · [New hashes](v109race.sha256) · [Checker](rematch.cjs)

To reproduce either run, point `version` at the corresponding [historical source](../../../history/README.md) with dependencies available, then run from the repository root.

```bash
d="$PWD/docs/validation/survival/cup/exits"
out=$(mktemp -d)
cd "$version/tetris"
node "$d/rematch.cjs" "$d/../examples/first/Survival/blind/1276136.json.gz" "$out" >"$out/results.jsonl"
cd "$out"
cmp results.jsonl "$d/v109race.jsonl"
sha256sum -c "$d/v109race.sha256"
```

Use `v77c` for both expected files when testing the original. Both recordings in the lesson come from v109race, with five previews. The losing recording comes from the earlier cup.

## Checking the lesson

The [lesson patch](lesson.patch) applies to v109race. After building the standalone file, run [sizes.cjs](sizes.cjs) with Node from `tetris/`. I tried six points in the lesson in 16 window sizes in each browser. All 288 combinations kept the guide visible and passed the overlap checks. The [Chromium](chromium.json), [Firefox](firefox.json) and [WebKit](webkit.json) records give the dimensions.

The lesson tests go through Replays and the direct link. They play C, left, drop via the equivalent touch controls, check the result against the real losing ghost, pause and return to the same recording. I used emulated touch in desktop browsers.
