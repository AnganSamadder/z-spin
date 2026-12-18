# No way down

**There are no empty rows left. Both plays let the J into the game. Only one lets you put it down.**

Open **Replays → Two ways to play → Blind · No way down → Watch both** or go to `Z-Spin.html#no-way-down`. You have a T, a Z in reserve and six rows about to come up. The two games share the first 336 pieces.

1. Look at the two outlines. Where will the top left corner of a J go?
2. Step forward once. Open **Test the next piece** and switch between **A · Slide** and **B · Turn**. Each button restores the six rows and the J. The check marks count pieces that can enter.
3. Try reducing the wave by one row. Reset it, then see what happens if an I comes instead of a J. The controls change the diagram alone.
4. Choose **Beat A from piece 337** to play. Getting to 339 beats the original game. Try to reach 340.

<details>
<summary>Show the last three moves</summary>

On [A](../../../../../tetris/public/runs/ceiling-slide.zspin) the player drops the T to the stack and slides it as far right as it will go. The J sticks through the ceiling. There are 51 ways to finish placing a piece here if you include swapping for the Z. All 51 leave at least one cell above the line.

On [B](../../../../../tetris/public/runs/ceiling-turn.zspin) press **↓**, then **Z** to turn the T left. Hold **→** to slide it right until it stops. Press **↑**. The small change leaves the space below column six open.

Now press **Left Shift** once to turn the J halfway around. Drop with **↑**. Its long arm fills columns four through six. The fourth cell points down into that space. This clears a line. You can check the four cells just before they clear with **Show landing**.

Send the I to the right wall and drop. Even the best play from this fork ends on the next S. [All six positions](tree.json) account for 255 placements. The count groups inputs that reach the same four cells with the same Hold choice.

</details>

## Where it came from

[The original recording](../../../short/quick/clock/hidden/cases/count-4-2904010.zspin) is a loss from the Blind [timing experiment](../../../short/quick/clock/README.md), seed 2904010 with four previews. Count had a clock for the number of pieces since the last rise. It could not see the next rise or the holes in it. The two moves that save the J were chosen in hindsight. Strong Survival with five previews played the last [two pieces](continuation.json) of the alternate ending.

| Piece to play | Field | Placements | Leave the game running |
|---|---|---:|---:|
| 337 · T | Shared | 51 | 2 |
| 338 · J | A | 51 | 0 |
| 338 · J | B | 51 | 1 |
| 339 · I | B after the half turn | 34 | 2 |
| 340 · S | After the first I landing | 34 | 0 |
| 340 · S | After the other I landing | 34 | 0 |

**The diagram answers a smaller question.** Can this piece get completely below the ceiling without Hold? It uses the current game's moves. A piece can land in view and still block the next one. A player may also have another chance with Hold. To explore those cases, open either recording, press **J** and compare all the landings.

## What the game can prove

The spawn check shifts the occupied cells up and looks for collisions at entry. If that test passes, a second search starts at the entry pose. It tries taps, wall slides, rotation kicks, one row down and a full descent. The first time a pose can drop entirely below the line, the game has a way in. More downward movement can't put a cell back above the ceiling. If every reachable pose runs out of room first, the piece is trapped.

You can add up to seven rows in this test. They enter at the bottom. None can affect those first few moves above the line. A longer drop could depend on an unseen gap, so the game withholds the landing picture if it would need that information. The diagram only switches to the landing when it can show all four cells inside its seven visible rows, in a different place from where they started.

The search operates on a private board while the panel is open. The same check is available in [hint plans](../README.md) and on [recordings of pressure games](../recorded/README.md). Leaving a hint open cannot change the inputs in your game.

[Rebuild the example and check the geometry](REPLAY.md)

## Checks

| Positions | Tested | Blocked at spawn | Entered but trapped | Straight drop | Needed a move first |
|---|---:|---:|---:|---:|---:|
| Each top row, empty below | 57,344 | 47,616 | 0 | 7,680 | 2,048 |
| Each top row, irregular below | 57,344 | 47,616 | 2,746 | 1,894 | 5,088 |
| Piece that lost the game | 568 | 0 | 568 | 0 | 0 |
| Piece just before that | 568 | 0 | 64 | 357 | 147 |

Another 50,176 positions overflowed before an entry was possible. The grid and the hint agreed in all [166,000 checks](checks.json). On 6,905 the test can also show a different landing inside the diagram. The inputs were played to the floor 164,174 times including alternate holes.

The [control games](entry-result.json) used [258 settings](entry.json). The updated game gave the same answers as the previous game in 15,332 decisions, with 47,422 inputs. See the [source change](entry.patch).
