# The board in 65th place

[Try the decision](piece-55.html). It works offline. Switch between **Old Max** and **New Max**, then try **Quick** and **Strong**. The game has already placed 54 pieces. You have an I, an O in reserve and five visible pieces. A seven-row wave will arrive as soon as you lock. Only the replay viewer knows that.

Quick turns the I into column seven. Strong puts the O in columns four and five. Each survives with one free row. Old Max stands the I in column ten and loses by one cell. New Max puts the O in the middle and survives. The search below traces the original loss. [Play both escapes](../../survival/cup/exits/README.md) or [change the wave](../../survival/cup/waves/README.md).

## One extra spot

I kept Max’s scoring and reduced the search width to 64. Now it saves the game. Increasing the width to **65** brings the loss back.

Z-Spin looks at all the legal first moves, keeps a list of promising positions, then repeats from those positions. We call the list a beam. Width is its maximum size. Each entry has a cost. Low is good. When positions tie, the [insertion rule](../../../../engine/src/planner/mod.rs) preserves the order in which they arrived.

Here’s the route that wins the vote at 65. These ranks trace the **exact sequence of moves**, including swaps. Other paths with the same first move can have better ranks earlier in the search.

| Lock | Move | Empty rows overhead if nothing rises | Rank at 64 | Rank at 65 | Rank at 80 |
|---|---|---:|---:|---:|---:|
| 55 | I at the right wall | 6 | 5 | 5 | 5 |
| 56 | Turn the Z under the lip | 7 | 6 | 6 | 6 |
| 57 | Hold J, play O | 7 | 40 | 40 | 40 |
| 58 | T clears one | 8 | Out | **65** | 66 |
| 59 | Hold L, play J | 9 | Out | 25 | 26 |
| 60 | I clears two | 11 | Out | **1** | **1** |

At step four the [first 64 entries](cut.json) are identical at widths 64 and 65, including their commands’ target poses and costs. The last retained entry at 64 started with O over columns nine and ten. It costs 6,039. The extra entry at 65 also costs 6,039. It starts with the I on the right. Two moves later, it’s first. The game never gets to play the Z because seven rows arrive with room for six.

Position 64 at the tie and the eventual winner at width 64 are different plans. Once an I on the right has fallen out, the best remaining six-lock board favors the O at the right edge. After the hypothetical draws, an O farther left wins.

### Why a stronger search can make a weaker move

Sofia Lemons and colleagues studied [how to preserve solution cost when widening a beam](https://cdn.aaai.org/ojs/19805/19805-40-23818-1-2-20220613.pdf#page=3). Their first theorem uses an admissible heuristic, which means the estimate cannot overstate the cost of reaching the goal. Z-Spin’s learned board prices have no such guarantee. There’s another issue on this deal. The extra plan actually **improves** the predicted cost. The evaluation assumes no incoming rows in these six steps, and that assumption fails before step two.

[Blind survival](../../../../tetris/src/modules/logic/Pressure.ts) spaces the rises five to fifteen locks apart. Each can contain one to seven rows. At the start of piece 55, four locks have passed since the previous wave. A seven-row rise on this exact lock is one of 77 equally weighted combinations in a model that treats those two draws as uniform and independent. It is a possibility the player can allow for. Looking up the actual combination in the random stream would spoil the exercise.

## What did forecasting change?

After six locks, the next shape could be O or S. The [planner](../../../../engine/src/planner/mod.rs) evaluates both possibilities for each retained plan. For each draw it can choose whether to use the reserve. It keeps the best estimated plan for each first move. The best three first moves then face the same four imaginary continuations. Each continuation searches another four placements with eight slots per layer.

The [vote](../../../../engine/src/planner/rollout.rs) gives one part to the one-draw estimate and three parts to the average of those four trials. To keep whole numbers, Rust multiplies the first estimate by four and adds three times the sum of the four trials. These are costs inside one search, unrelated to the points on the scoreboard.

| Max at width 80 | One-draw estimate | Sum of four trials | Vote, lower wins |
|---|---:|---:|---:|
| I in 10 | 2,964 | 7,979 | **35,793** |
| O in 4–5 | 3,799 | 10,794 | 47,578 |
| O in 9–10 | 3,550 | 12,093 | 50,479 |

The guess about future pieces moved the O placements relative to each other. The I already led before the first guess. The error was possible because the wave was hidden and the best eventual field required surviving the first lock.

## Can we save Max with one change?

Choose **Old Max** and set **Path cost** to **Yes** in the [walkthrough](piece-55.html). The I stays in reserve. The O goes into columns four and five. The stack survives the wave.

In v114drops, Strong with five previews in Blind uses a [later set of field weights](../../field/path/README.md). It also charges a twelfth of the cost of each earlier field, discounts accessible gaps more heavily and changes how much it values each piece in reserve. I first treated those last three choices as one, because one Rust switch selected them together. To check what each did, I separated all four controls. For each combination I tried two widths and stopped at three points in the search.

Each row names the settings that changed from the original Max. **Path** charges for earlier boards, **gaps** changes tuck credit, **hold** changes the value of the reserve, and **field** selects the newer weights. The table shows the winner after all three stages. O 4 covers columns four and five. I 10 stands at the right wall and loses.

| Settings changed | Width 64 | Width 80 |
|---|---|---|
| None | O 4 | I 10 |
| Hold | I 10 | I 10 |
| Gaps | I 10 | I 10 |
| Path | O 4 | O 4 |
| Field | O 4 | I 10 |
| Gaps, hold | I 10 | I 10 |
| Path, hold | O 4 | I 10 |
| Path, gaps | O 4 | I 10 |
| Field, hold | I 10 | I 10 |
| Field, gaps | I 10 | I 10 |
| Field, path | O 4 | O 4 |
| Path, gaps, hold | O 4 | I 10 |
| Field, gaps, hold | I 10 | I 10 |
| Field, path, hold | O 4 | O 4 |
| Field, path, gaps | O 4 | O 4 |
| Field, path, gaps, hold | O 4 | O 4 |

At width 80, changing only the path cost works. Add just the new hold values or just the gap credit to that change and the engine loses again. With all four changes the O wins at every tested width from 64 through 80. Even the stage where the search stops can matter. With path cost alone, the leading first move goes from O 4 after six pieces to O 9 after the possible seventh piece, then back to O 4 after the trials.

I picked this position because Max lost. It tells us how the switches interact on this board. The [larger survival trials](../../survival/cup/README.md) answer a different question.

## Did changing Max help?

I kept the original width and tried all four changes, then tried charging for the path on its own. Both did better than Old Max in [games on fresh deals](../../field/path/max/README.md). The result with all four changes held up twice and is now the five-preview Max setting for Survival in Blind. The [public Torrent comparison](../../field/path/widest/README.md) was less conclusive.

From the updated `tetris` directory, run `node ../docs/validation/guide/decision/current.cjs` after building. This [check](current.cjs) matches the standard Max request against all 78 words of the recorded width-80 experiment, including the forecast and search counts. It plays the returned inputs and checks the [one free row](checks/current.json). The original decision below uses v114drops.

## Reproduce the decision

The [source manifest](v114drops.sha256) identifies the [original build](../../history/README.md). In a copy of v114drops with the dependencies installed, use the path to this folder as `GUIDE`. The output path must be new. The runner needs the release WebAssembly and the original sample. To build the page it also needs the three game fonts in `tetris/dist/fonts`.

```sh
GUIDE="$PWD/docs/validation/guide/decision"
OUT="$HOME/zspin-piece-55"
bash "$GUIDE/trace.sh" "$OUT"
python3 "$GUIDE/story.py" "$OUT" "$PWD"
cmp "$OUT/details.json" "$GUIDE/details.json"
cd tetris
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node "$GUIDE/story-check.cjs" "$OUT/piece-55.html"
done
```

* [Inputs](inputs.cjs) restore the recording and ask the game for its public observation. All 39 requests have zero in the incoming, warning-time and warning-size slots. They include repeated controls. Every answer starts from an empty cache and runs without a wall clock. The host checked every move in each visible line assuming no new rows arrive. It then played the first route against the real wave.
* [Instrumentation](inject.py) copies Rust into the new output directory and records each retained path. It checks every word of the 39 responses against [the release WASM results](wasm.json), including the moves, alternative first choices and search statistics. The extra 96 controlled searches run in that native copy. All 96 choices also matched with the evaluation cache disabled. [Decode the trace](decode.py) to check ancestry, tie costs and vote arithmetic.
* [All prices and counts](details.json) · [Short table](table.txt) · [Raw trace](search.log.gz) · [Native test](test.log). To replay just the analysis, copy `wasm.json` into an empty folder, unpack the raw trace there as `search.log`, then run `python3 decode.py /path/to/folder`.
* [Chromium](checks/chromium.json), [Firefox](checks/firefox.json) and [WebKit](checks/webkit.json) each checked four selections, the 96 controlled comparisons, the 34 width choices and 60 views. The browsers ran headless on Linux.
