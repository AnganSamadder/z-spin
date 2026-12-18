# What if the wave were smaller?

**Open Replays → Try a highlight → Blind · All 26 landings.** Pick **6 rows** in the menu next to Piece 55. The starred I at the right wall survives. Increase the wave to seven. The I stays in exactly the same place and its top cell goes over the ceiling.

With seven rows selected, press **Try 7 rows**. You have one move. For a harder exercise, save the board without clearing a line. **R** lets you try again. Use **Pause → Back to replay** to return to the same point in the original game. [Two solutions](../exits/README.md) · [Why the deeper search missed both](../../../guide/decision/README.md)

## How much did the wave decide?

Four players lost together on the same deal. Could they have lived through a smaller wave? I tried every legal landing on their four boards at the start of piece 55.

| Player | Choices | +1 | +2 | +3 | +4 | +5 | +6 | +7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Survival | 26 | 26 | 26 | 26 | 26 | 25 | 23 | 15 |
| Versus | 51 | 49 | 45 | 37 | 19 | 1 | 0 | 0 |
| Cold Clear | 51 | 50 | 46 | 36 | 17 | 1 | 0 | 0 |
| Cold Clear 2 | 51 | 49 | 42 | 22 | 6 | 1 | 0 | 0 |

All three other players have exactly one save against five rows. Six rows leave them none. Try this on the [Flood drill](../../../endurance/million/README.md) from piece 614,696 as well. The wave in the recording has four rows, leaving 30 ways out. At six only one remains.

## What the controls do

* **Test wave** starts from the [recorded landing list](../landings/README.md). Pick any number of rows from one to seven. The board, held piece, visible queue and legal routes stay the same. Changing the size keeps the selected landing, even if it would now lose. **Safe only** resets so you can still inspect it.
* The new drill starts at piece one in Board lab with fresh gaps. The engine knows the size and timing in the drill. Only the height of this wave and the next spawn matter for surviving this move. Reaching the ceiling can be safe when the next shape still fits.
* **Recording** restores the original wave and gaps. **Play on from here** follows a surviving landing into a continuing game where available. An altered wave is a one-drop exercise, so this button disappears. The original game, its counters and its recording stay intact.

## Checks

The [independent traversal](oracle.cjs) covered 869 turns from 28 recordings, including the four original players, an unfinished turn, the built-in rescues and several branches of the same game. Those paralleled positions are useful for finding discrepancies. Counting them as independent games would distort estimates of strength.

Across 6,083 altered waves it checked 288,477 placements and 968,926 commands against the real host. An independent grid model checked the lines, position of the old cells after the lift, loss above the ceiling, overflow and next spawn. The set of possible first moves stayed fixed through every resize. Larger waves never increased the number of saves. At 286 of the 6,083 settings there was no save. We saved and reopened 2,286 exercise branches, including every option on piece 55 across all seven heights. [Counts and cases](oracle-full.json) · [Change from v114drops](drill.patch)

The first browser check caught a stale **Play on** button. After fixing it I trimmed ten pixels of overflow by reserving more room for the text above the boards. Chromium, Firefox and WebKit each passed eight focused browser tests and 128 layout checks. In 96 changes per browser, the slowest synchronous update took at most 5 ms on this desktop, excluding painting. [Chromium](layout/chromium.json) · [Firefox](layout/firefox.json) · [WebKit](layout/webkit.json). Small viewports used emulated touch.

After building, run from the game’s `tetris` directory with the three Playwright browsers installed.

```sh
d=../docs/validation/survival/cup/waves
node "$d/oracle.cjs" "$d/../examples/first"
node --require ./test/register.cjs --test test/landings.test.cjs
for engine in chromium firefox webkit
do
  ZSPIN_BROWSER="$engine" node --require ./test/register.cjs --test --test-concurrency=1 test/play/landings.cjs
  ZSPIN_BROWSER="$engine" node "$d/layouts.cjs"
done
```
