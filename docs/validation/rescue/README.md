# Can you leave room for the next piece?

Open **Modes → Last chance → 12. Double tuck** in the game. Four rows will rise after the second placement. There are 43 distinct first landings when you count a swap and a direct play separately. Only one leaves a way out.

Try the position without a timer. The hint shows both landing pictures under **Move analysis**. The engine checks the second move from the actual position again after you lock the first one. If you follow a different line you can undo the piece. Progress records a solo solve separately from a solve with assistance.

<details>
<summary>Show the solution to Double tuck</summary>

Soft drop the T, turn it clockwise, move left once and lock. Soft drop the J, slide all the way right, turn it clockwise and lock. Each clears one line. The four new rows fit and an S can spawn. Either piece would lose its chance to slide if you locked as soon as it reached the stack.

You can also open [double-tuck.zspin](double-tuck.zspin) under **Replays**. The file contains all eight commands and two lock checks. Step through them or choose **Play from here** before the second move.

</details>

Try the [four bonus puzzles](only/README.md) at the end. The first two share a queue and a wave, yet need different pieces on opposite sides.

## How the first twelve were made

The first puzzle comes from the original [Survival case](../../research/roadmap.md) on seed 160048. For the other eleven I ran 1,400 Blind games, seeds 277001 through 278400, through 350 turns or defeat. I varied styles and used Quick with five previews. The player could see gray rows on the board but could not see the wave schedule. A separate observer marked close calls one or two moves before a rise. I replayed the openings under Survival with the warning visible and kept a range of techniques. Several source games escaped on their own.

| Puzzle | Seed | First turn | Rows coming | First landings | Replies checked |
|---|---:|---:|---:|---:|---:|
| 2. Make way | 277358 | 70 | 5 | 34 | — |
| 3. The spare key | 277641 | 36 | 7 | 51 | — |
| 4. Under the lip | 277135 | 33 | 7 | 51 | — |
| 5. Change direction | 277411 | 68 | 7 | 34 | — |
| 6. The twist | 277714 | 342 | 6 | 46 | — |
| 7. Five in two | 277010 | 306 | 5 | 51 | 1,183 |
| 8. Save the I | 277307 | 112 | 6 | 26 | 760 |
| 9. Two trades | 277027 | 206 | 7 | 34 | 900 |
| 10. The side door | 277028 | 42 | 3 | 51 | 1,259 |
| 11. Turnaround | 277808 | 26 | 7 | 34 | 1,772 |
| 12. Double tuck | 277015 | 124 | 4 | 43 | 1,993 |

## What the tests establish

[The archived commands](../../../tetris/test/fixtures/rescue-openings.json) reproduce the original visible stack, gray rows, active piece, hold, queue, bag remainder and warning. After both runs take the same solution, the risen gaps and next spawn match too.

The [independent movement check](../../../tetris/test/oracle/reference.cjs) counts each distinct set of four occupied cells once for each hold choice. It tests 455 first landings across the new drills and 7,868 replies. Every one of the eleven has a single saving first landing under this definition. A piece that locks above the field, a stack pushed over the line and a blocked spawn all lose. The count says nothing about how many button sequences reach that landing.

The [drill tests](../../../tetris/test/rescues.test.cjs) check Quick, Strong and Max, the replay after each solution, and incomplete information in Board lab. The named puzzles show all five previews. With a custom board, proving a two-move rescue needs the next two previews, plus another if hold is empty. Otherwise the engine can suggest a move without promising the two-move result.

From `tetris`, after building, run

```sh
node --require ./test/register.cjs --test test/rescues.test.cjs test/pressure-review.test.cjs
node --test --test-name-pattern='Last chance|archived crisis' test/browser.cjs
```
## Find a save

Open **Replays → Try a highlight → Escape a 7-row wave**. On piece 45, the original field has six rows free before seven rows rise. A hold, descent and half turn buy the missing row. Try it yourself, or pick **Study the move** to watch through piece 53. The game keeps the original replay. [Open the original recording](../../../tetris/public/runs/save.zspin).

After losing in a survival mode, choose **Find a save**. The same option is available in Move analysis on a losing replay. The engine changes a landing and has to stay alive for eight pieces beyond the original loss. It tries the last 16 turns first, then considers several lines at once, rewinding up to 80 turns. If that fails, choose **Try more routes** for a [wider search](retry/README.md) over as many as 144 turns. A shorter solution could exist. A miss means the coach ran out of alternatives within those limits.

The search knows the ending because it’s reviewing a recording. Each individual decision sees the public board and the selected number of previews. The built-in example sets that to one for the lesson only. The engine plays inputs on a synthetic clock. You can use the resulting line to practice a recovery. It does not establish that you would pick it live or that you could input the moves in time.

### The first 432 starts

At v44 I kept the first 48 seeds from 246001 through 246048 in each of nine conditions, with an 800-piece cap. The original setups repeat Survival Strong, Survival Quick, Survival Fast and Balanced Quick in a four-seed cycle. The same seeds recur across conditions, so these are counts of attempts, not independent estimates of overall skill.

| Visible pieces ahead | Starts | Lost before cap | Verified saves | New locks checked | New commands |
|---|---:|---:|---:|---:|---:|
| 0 | 96 | 91 | 89 | 1,641 | 5,334 |
| 1 | 96 | 82 | 81 | 1,603 | 5,200 |
| 5 | 240 | 192 | 183 | 3,957 | 12,898 |
| Total | 432 | 365 | 353 | 7,201 | 23,432 |

The median attempt took 103 ms in Node. The 95th percentile took 2.59 seconds and the slowest took 5.69. This excludes browser rendering. Nine of the twelve misses were in Climb. Two of the successes needed a change more than 40 turns back. The test reloaded every branch and checked all new commands against [independent rules](../../../tetris/test/oracle/reference.cjs), including occupied cells, original row numbers, spins, perfect clears, attack and hard-drop scoring. It also checked that the original recording exported identically.

For a new run from `tetris`, use `node ../docs/validation/rescue/check-saves.cjs 246001 48`. Compare it with the [original per-attempt measurements](saves.jsonl.gz). Later search improvements can change both the initial loss and the rescue, so check the original digest before comparing branches.

### Play through the escape

Choose **Show setup** and **Try piece 45**. The cyan outline shows where to land the piece. Press **Next** for one input at a time, or follow the outline with your own controls. Each new piece gets a fresh check. If you play a different line, the guide steps aside. You can retry the original position.

The guide shows just the one preview the recorded solution used. If you've chosen zero previews, you can try the position without the guide. Leaving the lesson restores your usual queue.

### Why the original scan waited for a frame

One difficult [Climb recording](climb-246004.zspin) took 9.51 seconds in WebKit and 11.03 seconds in Firefox. Running a timer during each search helped the finish time but left Firefox waiting up to 89 ms for a frame. That version gave the search about 11 ms at a time and yielded to the browser. In this example it finished in 5.70 and 6.40 seconds, respectively. The 95th percentile frame gap in both was 18 ms. The number of changes to the progress message dropped from 70 and 73 to 14 and 15.

These are [individual observations](scan.jsonl) from offline headless browsers with touch emulation at 390 × 844. Updates to the engine can change the search. To measure the current offline build, run `node ../docs/validation/rescue/scan.cjs` from `tetris`, selecting a browser through `ZSPIN_BROWSER`. The script also tries a [recording where a save was found](../../../tetris/public/runs/second.zspin).

### A coach that can change its mind

The first coach tried a different move and followed the engine’s first choice from there. That was enough for 353 of the original 365 losses. The same approach [with a newer player](recovery68.jsonl.gz) saved 355. Letting several routes compete after the first change [rescued all 365](confirm75.jsonl.gz), with 9,534 new placements and 31,047 inputs checked. Those were familiar games.

Then I froze 768 new starts. Each used Strong Survival in v68z with a cap of 800. Both coaches reviewed the exact same losses. I checked the source digests, the first move where the recordings differed and the inputs, score, attack, occupied cells and clear results of every new placement. I also stepped through each lesson as a player and compared it with the recorded engine moves.

| 192 starts each | Ended before 800 | [v68z](v68z.jsonl.gz) | [v76c](v76c.jsonl.gz) |
|---|---:|---:|---:|
| Climb, 5 previews | 192 | 71 | 159 |
| Torrent, 5 | 42 | 42 | 42 |
| Survival, 0 | 144 | 137 | 143 |
| Blind survival, 1 | 95 | 90 | 95 |
| **Total** | **473** | **340** | **439** |

All 340 previously rescued endings still had a solution. The newer run checked 21,913 changed placements and 72,211 commands. These releases also differ in their Climb player. Compare the two packages as a whole.

The tradeoff is a longer practice line. The median rewind for a successful search went from 17 to 37 pieces. In Climb it reached 75. After watching the comparison you can start practice near the loss to try just the ending.

| Original | Change | Rows free before the rise | Verified ending |
|---|---|---:|---|
| [Survival, out at 64](../../../tetris/public/runs/first.zspin) | Turn 28, stand an I up on the right | 6 → 7 for a rise of 7 | [72](first-saved.zspin) |
| [Survival, out at 86](../../../tetris/public/runs/second.zspin) | Turn 67, put the O against the right wall | 4 → 6 for a rise of 5 | [94](second-saved.zspin) |
| [Climb, out at 200](climb-246004.zspin) | Turn 128, slide the O left after descending | 3 → 11 for a rise of 6 | [208](climb-saved.zspin) |

[These three lines](branches.jsonl) used five previews. Recreate them with `node ../docs/validation/rescue/branches.cjs` from the v76c game directory. To try one, import the original in Replays. The saved alternate can be imported independently.

### Keep the game responsive

The [worker](../../../tetris/src/modules/wasm/SaveWorker.ts) receives batches of public positions. The page keeps the recording and generator, plays the returned moves and verifies the resulting game. Closing the dialog stops that worker. If it fails, the scan can still run in slices on the page.

In [offline checks](compare76.jsonl) on Chromium, Firefox and WebKit, the second example took 439–514 ms with v76c and 2,619–3,037 ms with v68z. The Climb save took 3,610–4,428 ms in six tries. The older coach missed it in all three. These were headless runs with phone-size viewports. Search time depends on the machine, load and recording.

For the wider retry, fresh games and instructions for reproducing both experiments, see [What if the first pass fails?](retry/README.md).

