# What ended my game?

Two stacks, six incoming rows each. In the first one **the O can't enter**. In the second one **there is never an O, or any other next piece**. You can see the difference in the recording.

1. Save the [857-piece game](../../../history/generations/examples/blind-2830005-v124story.zspin) from the Time Machine examples. Open the file from Replays. Press **J** to open Move analysis, enter 857, choose **After** and press **J** again.
2. Open **Blocked at spawn**. Six rows have risen. The square needs the two marked cells in columns 5 and 6. Take away a row and it fits. Put the row back and add one more. Now the stack itself would overflow. Reset.
3. Choose **Compare landings on 857**. There were **13 ways out of 51** to survive this turn. None of them even cleared a line. Try one. The next piece needs room in a particular place.
4. On [the second board](../../../history/generations/examples/blind-2830002-v2.zspin), jump to **After 561**. Open **Overflow**. The squares above the red line would cross the ceiling. The round ends before a draw. Compare landings. All 26 lose on that turn. Try taking over one or two pieces earlier.

The [full comparison](../../../history/generations/README.md) explains how we found both games. Open the panel in any solo pressure recording after a completed piece. For a hidden lock, play ends before the rise, so there is no spawn test. With live hints, only public information is available. In a recording you can see the next piece that actually tried to enter. You can also test any piece the bag allowed at the time. In **Four doors** the test leaves the next piece unmarked so you can work it out.

What if you see **No visible landing**? The shape got in, but some part of it has to stick out when you drop. Check the previous move and remember to try Hold. [See a J with exactly that problem](../entry/README.md).

## Why gray rows move

The replay seeks to just before the recorded lock. That covers the actual hold, kick, drop and timer decisions. The game's own replay referee checks the next action, including line clears and garbage rise. Then the diagram reverses that rise on a private board, keeping any cells temporarily above the ceiling and setting aside the new garbage. That gives the stack and the older gray cells **after clearing, before rising**. Changing a number in this diagram never changes a replay, your score, the next draw or a saved game.

## Evidence

The [field check](field-check.cjs) uses a separate movement and line-clear implementation. It compares every occupied cell and the whole garbage mask at the selected turns. It shifts the grid directly and tries all seven entry poses for every rise from zero through seven. Finally it checks the outcome for the recorded piece and verifies the recording again.

| Sample | Locks in source | Diagrams | Shift and shape checks | Turns with clears | Gray cells moved on a rise |
|---|---:|---:|---:|---:|---:|
| [396 Blind, Torrent and Climb games](games.json) | 261,129 | 18,161 | 1,017,016 | 10,386 turns | 638 turns |
| [One Flood game](flood.json) | 1,000,000 | 202 | 11,312 | 124 turns | 91 turns |

The sample covers every sixteenth seed (remainder five on division by sixteen) in the three pressure schedules, across all eleven players. It tests each of the first three, last five and every seventeenth turn. Another 26 hidden locks correctly produced no diagram. The Flood check samples 201 evenly distributed turns and piece 614,696. The latency figures in those files include the local seek and reconstruction. They exclude loading and painting. A million-piece game still takes time to read.

The first three checks for the missing feature failed on v129lesson. After the [update](update.patch), all 505 Node checks passed. All 16 targeted site and file cases passed in each of three browsers. The offline [browser check](review.cjs) opens both games in six window sizes, changes the rise, checks accessible descriptions, compares the landings and returns to the same piece. See [Chromium](chromium.json), [Firefox](firefox.json) and [WebKit](webkit.json). Small screens use emulation.

## Recheck

Use the v130recorded sources and built game. The [Time Machine protocol](../../../history/generations/REPLAY.md) describes how to unpack the full recordings. Set `MAIN` to the directory of compressed main games and `FLOOD` to the path of the million-piece replay. Run in `tetris` from the project root with development dependencies installed. Set `OUT` to a fresh directory on disk and install the browsers first.

```bash
p="$PWD/../docs/validation/guide/spawn/recorded"
node --require ./test/register.cjs "$p/field-check.cjs" "$MAIN"
node --require ./test/register.cjs "$p/field-check.cjs" "$FLOOD"
for b in chromium firefox webkit; do
  ZSPIN_BROWSER="$b" node "$p/review.cjs" "$p/../../../history/generations/examples" "$OUT"
done
```
