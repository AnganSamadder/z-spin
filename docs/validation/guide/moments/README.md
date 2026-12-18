# Play the scenes

Open **Z-Spin.html** in a browser. To go straight to one of the positions below, add its fragment to the end of the address and reload. For example, the ending of the address might read `Z-Spin.html#last-drop`. The same links work on the local site. No recording has to leave the computer.

| Add this to the address | Where you arrive | What to try |
|---|---|---|
| `#compare-styles` | The setup for two styles on the same seed | [Catch Combo at piece 25](../../styles/lab/README.md), or pick your own players. |
| `#only-move` | Last chance, puzzle 13 | Try the same queue on two boards. [Find each way out](../../rescue/only/README.md). |
| `#last-drop` | Blind survival at the start of piece 55 | Survive the next wave. [Why this position?](../../survival/cup/README.md) |
| `#cold-clear` | The match against Cold Clear on turn 26 | [Find room for the incoming rows](../../arena/retained/examples/README.md) or choose **Swap seats** for the return game. |
| `#cold-clear-2` | Cold Clear 2 with one row of space on one side | Can the same I piece help both players? |
| `#all-landings` | All 26 legal placements on piece 55 | Try **Safe only**. [What makes two O placements lose?](../../survival/cup/landings/README.md) [Change the size of the wave](../../survival/cup/waves/README.md). |
| `#no-way-down` | Blind before piece 337 | [Test a J on both fields](../spawn/entry/README.md). Turn it around and play it yourself. |
| `#four-doors` | Torrent before piece 71 | [Check the next spawn](../spawn/README.md) when five rows rise. Can all four pieces fit? |
| `#three-turns` | Climb before piece 166 | [Three pieces before six rows rise](../../rescue/wave/README.md). Step twice, then try to outlast A. |
| `#one-in-70` | Blind on piece 114 before six rows arrive | [Find the sole placement](../../field/path/aftermath/README.md) that leaves room for the next piece. |
| `#two-escapes` | Two saves from the same position | [Try the second escape](../../survival/cup/exits/README.md) against the original losing run. [How Max chose the wrong move](../decision/piece-55.html). |
| `#hold-on-42` | Two players with the same first 41 pieces | Find the one swap that buys 22 more pieces. |
| `#turn-on-94` | Two ways to clear the same row | Find the one with room for seven more rows on 102. |
| `#save-the-t` | A Sprint with four lines to go | [Finish in eight pieces.](../../styles/specialists/sprint/lesson/README.md) |
| `#same-cells` | [One T, two different scores](../../arena/retained/cells/README.md) | Stop on input 3. Can you still earn a spin? |
| `#t-spin` | A T ready for a triple | Check how the final turn changes the score. |
| `#z-spin` | A Z ready for a triple | Try **Play from here**. Drop low, then turn. |
| `#twists` | A run with triples from five shapes | Look for each piece in the highlights. |
| `#piece-614696` | [One piece from the million](../../endurance/million/README.md) | Choose **Play from here**. Survive the four rising rows with Z. |

The last scene is also available in **Replays → Try a highlight → Flood · Piece 614,696**. It's a one-move exercise. It recreates the public board and the next wave without loading the million-piece recording. To continue the original game, load the [full recording](../../../../dist/replays/one-million-flood.zspin) instead and press **J**.

## What a link can do

The game reads the fragment once on a fresh page. Changing it while you play leaves the current run alone. Each recognized name opens the style selector, an included recording, a ghost or a pair. Anything else leaves the normal starting screen. A link cannot load an arbitrary path or choose a saved personal best.

We held a response until the player had chosen something else. In the first implementation, a delayed Z-spin opened even after the user switched to a T-spin. The [fix](open.patch) checks the current selection after reading and throughout verification. Closing the dialog, reopening it, picking another highlight or starting another import cancels the old choice.

The original 42 focused checks and six more for the J on piece 114 passed on Linux with headless Chromium, Firefox and WebKit. Each engine opened the local site and the standalone file. The phone-sized check used an emulated touch screen. Run from the project's `tetris` directory after building.

```sh
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node --test --test-concurrency=1 \
    --test-name-pattern='shared position|million-piece escape|shared highlight|shared recording|Four engines|Save the T on|Same four cells|Blind 114|No way down' test/play-browser.cjs
done
```

