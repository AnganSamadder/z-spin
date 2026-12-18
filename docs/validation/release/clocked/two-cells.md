# Leave just two squares

**Can you beat the engine in three moves?** Open [the ending](after.zspin), stop just **before piece 6** and choose **Play from here**. The L is in play. The J is in reserve. A T and a square come next. You’ve cleared a line on five consecutive pieces. Four gray rows are on their way.

First try to leave **14 rows free** when the wave arrives. Then go back to **piece 2** and try for **15**. The quick way to reach either position is chapter 11 of **Watch.html**.

## Three different finishes

| Recording | Change starts on | Lines cleared | Score | Empty rows after the wave |
|---|---:|---:|---:|---:|
| [What the engine played](after.zspin) | — | 7 | 1,579 | 13 |
| [Keep the streak](extra-row.zspin) | 6 | 7 | 2,002 | 14 |
| [Save the I](two-cells.zspin) | 2 | 8 | 1,492 | 15 |

The scores start at zero in this exercise. Each line above also works at the end of [the real game](README.md) with its original score, clock and bag. Only the first line was chosen by the live engine. I found the two alternatives by searching the exercise afterward.

## The three-move answer

The L can sit on top of the stack. The engine does that, breaks the streak, then clears a line with each of the other two pieces. With that exact L in place, no play can leave more than 13 rows free.

Try taking the J instead. The half turn puts its short leg into the gap. The T can then clear the seventh line in a row. The square has a flat landing.

| Piece | Default keys | What to watch |
|---|---|---|
| 6 | **C A Left Shift W** | Swap for J, move one left, turn halfway and drop. The sixth clear earns 386 points including the drop. |
| 7 | **D D D D Z W** | Move T to the right wall and turn left. The seventh clear earns another 436. |
| 8 | **D W** | One step right with the square. Lock it and let the four rows come in. |

[The grid search](last-three.cjs) follows the legal movement graph with the two visible next pieces. It counts each choice of hold and four occupied squares once at every step. Different inputs that reach those squares can score differently. They leave the same amount of space here.

Out of **216,587** three-piece endings, 52 leave 14 rows free. They start with ten of the 68 possible landings. No ending leaves 15. Some landings allow many more follow-ups than others. These counts alone can't tell you a player's odds. [Counts for each landing](measurements/last-three.json)

## The seven-move answer

After the first move, the square lies on the left. Take the S **right**. Keep the J in reserve for one more turn. On piece 3, a half turn under the ledge is the trick.

| Piece | Default keys | Move |
|---|---|---|
| 2 | **D W** | Shift S one right and drop. |
| 3 | **C S D Left Shift W** | Take J, descend without locking, shift right, turn halfway, then lock. |
| 4 | **A Z W** | Slide T left, turn left and clear two lines. |
| 5 | **C A A A X W** | Put I in reserve. Move Z to the left wall, turn right and clear one line. |
| 6 | **Z W** | Turn L left and clear one line. |
| 7 | **X A A A A W** | Turn T right and slide all the way left. |
| 8 | **C D D D X W** | Take I, slide it right, turn and drop. It clears three lines. |

At the start of piece 2 you can see S, Z, T, I, L and T. The last draw is still hidden. Holding the I on piece 5 lets you use it on piece 8 whatever turns up. [The checker](ceiling.cjs) repeated that last swap for each of the seven possible shapes.

## Why you can stop at 15

There are 50 filled squares to begin with. Eight pieces add 32. Clearing eight lines takes away 80, so at least two squares must remain. They need at least one row. Add four incoming rows and at most 15 of the 20 visible rows can stay empty. This solution puts the last two squares in columns 1 and 9 of the same row. You’ve reached the limit.

You really do need to rewind to piece 2 or earlier. After the engine's first two placements, all six remaining pieces are visible. I allowed **every** rotation and supported fit, even underneath a sealed roof. I kept both choices of hold. If the field needed more height than the remaining clears could remove, I ruled it out. A grounded piece can't add an empty row below it. Even if one piece clears three rows at once, that can lower the stack by at most three rows.

Even with those extra placements the [search](measurements/ceiling.json) found no 15-row finish from there. For the successful line I went back to the actual game. Each placement needed a legal route and the real controls had to reproduce the board. [Replay the checks](REPRODUCE.md).

A shorter stack on this wave is one goal. The live Survival player also has to prepare for the waves after it. This puzzle ends here.


## From the short exercise back to the real game

I loaded the original million-piece download and played beyond the recorded end. For the three-move finish I let the engine take five pieces, then sent the keys above. For the seven-move finish I let it take just the first piece. Both answers left the same occupied squares, garbage rows and free space as their short versions. The full game still had its original score and history.

| Finish | Score at 1,000,008 pieces | Total lines | Saved inputs in each browser |
|---|---:|---:|---|
| Engine | 181,280,161 | 850,002 | [Chromium](measurements/chromium.json) · [Firefox](measurements/firefox.json) · [WebKit](measurements/webkit.json) |
| Keep the streak | 181,280,584 | 850,002 | [Chromium](measurements/chromium-keys.json) · [Firefox](measurements/firefox-keys.json) · [WebKit](measurements/webkit-keys.json) |
| Save the I | 181,280,074 | 850,003 | [Chromium](measurements/chromium-fifteen.json) · [Firefox](measurements/firefox-fifteen.json) · [WebKit](measurements/webkit-fifteen.json) |

Each record contains the inputs added after piece 1,000,000. Joining them to the original and saving the result reproduced that browser’s download exactly. The original 3,291,285 inputs kept their timestamps and their player or engine labels. The shorter exercises also passed [forward and backward playback](measurements/exercises.jsonl) in all three browsers, alongside [eight earlier drills](measurements/regressions.jsonl).

