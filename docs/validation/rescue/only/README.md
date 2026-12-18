# Same six pieces, opposite walls

**Try puzzles 13 and 14 back to back.** Open **Modes → Last chance → 13. The last column** or load `Z-Spin.html#only-move`. There's no gravity. You have an I, five rows on their way and the same five pieces on the right of the board in each puzzle.

If you need a hand, choose **Hint**. The game remembers which ones you solved without help. You can always replay an assisted puzzle solo. After you lock, try **Review run** and **J → Compare landings** to find out what would have happened elsewhere.

<details>
<summary>What changes between the two boards?</summary>

The I fits up against the right wall on board 13. One line disappears and the wave leaves a single row free. The other board is taller. You have a J in reserve. Send it to the left instead. The top row fills, but the next Z still fits.

The menu groups physically identical placements. A hold counts separately because it changes which piece you keep. There can be more than one sequence of keys to reach the one safe landing.

</details>

<details>
<summary>All four solutions, with the default keys</summary>

**C** swaps in the reserve. **X** turns clockwise, **Z** turns the other way. **↓** takes a piece to the surface and leaves it movable. **↑** locks it. For a wall, hold the arrow until the piece stops.

| Puzzle | One way to play | Lines | Empty rows above the stack |
|---|---|---:|---:|
| 13. The last column | **X**, right wall, **↑** | 1 | 1 |
| 14. Same six pieces | **C X**, left wall, **↑** | 1 | 0 |
| 15. High water | **C**, right wall, **Z ↑** | 1 | 0 |
| 16. Two landings | **C ↓ X ← ↓ X ↑** | 2 | 0 |

In 16, the first **↓** puts the T on a ledge. Turn once and move one cell left. Now **↓** goes lower. Turn again before locking. The first time you land you still have work to do.

</details>

## Why the games didn’t end this way

The two first boards come from the [same Blind deal](../../survival/cup/README.md) at turn 55. The players had no warning in those games. The real wave had seven rows, and neither board had a way out. For the puzzle you see the smaller wave before committing. The third is from [piece 614,696 of Flood](../../endurance/million/README.md). The fourth borrows an earlier moment of the second game, with no rise in the original.

| Puzzle | Source before the drop | Actual rise | Puzzle rise | Choices | Safe with one fewer row | Safe in puzzle |
|---|---|---:|---:|---:|---:|---:|
| 13 | [Cold Clear, 55](../../survival/cup/examples/first/CC1/blind/1276136.json.gz) | 7 | 5 | 51 | 17 | 1 |
| 14 | [Cold Clear 2, 55](../../survival/cup/examples/first/CC2/blind/1276136.json.gz) | 7 | 5 | 51 | 6 | 1 |
| 15 | [Flood, drill](../../../../tetris/public/runs/flood.zspin) | 4 | 6 | 51 | 20 | 1 |
| 16 | [Cold Clear 2, 46](../../survival/cup/examples/first/CC2/blind/1276136.json.gz) | 0 | 7 | 54 | 5 | 1 |

Each board keeps the cells, garbage markers, reserve, active shape and visible queue. The exercise has its own seed, fresh garbage gaps, score and one-move finish. These positions don't reveal future gaps in a running game. The [first twelve](../README.md) still restore their own piece and garbage streams.

## Check the puzzles

I [sampled all 221 positions](discover.cjs) in the four short games and the Flood drill. I tested every [wave size from one to seven](../../survival/cup/waves/README.md). Across 74,158 choices the game's landing list and independent grid agreed. The [full list](discover.json) has 15 cases with only one save. In [the selection](choices.json) I skipped some duplicates, including an I on the same wall at turn 55 of the Versus game.

[The fixtures](../../../../tetris/test/fixtures/only-move.json) come from the recordings. The [test](../../../../tetris/test/only-move.test.cjs) plays every legal landing through the replay tool, checks that exactly one of each set lives through the rise and the next spawn, and solves all four at Quick, Strong and Max. The independent grid checks a wave one row higher as well. That includes an eight-row stress case outside the game's seven-row selector. [The browser test](../../../../tetris/test/play/moments.cjs) opens the direct link, plays by keyboard and checks progress.

The [touch check](touch.cjs) opens the actual offline file with touch emulation. Every layout has eight inputs to reach with a tap. Each of [Chromium](chromium.json), [Firefox](firefox.json) and [WebKit](webkit.json) has 96 observations across 12 screen sizes, four puzzles and both sides of the drop. The smallest screen is 320 × 568. These are desktop browser engines.

To repeat after building the game with the project’s browser dependencies, from the root run `bash docs/validation/rescue/only/rebuild.sh "$HOME/.cache/zspin-puzzle-check"`. Choose a fresh output directory for each run. [Changes since the wave selector](only.patch) include the tests.
