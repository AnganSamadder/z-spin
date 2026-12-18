# Move the finish line

**How many of the same 192 games are still going after 200 pieces?** In Climb, the early engine made it 33 times. The release made it 140 times. On six deals the earlier player held on and the new one lost. In **Notes.html**, choose **Climb**, select one of those deals and open **Watch both** to see the move.

## Why the target matters

Each game here already ran as part of [the nine-generation comparison](../../history/generations/README.md). We put two of those players on the same axes. **v2** is the first measured Survival search after the initial repairs. **Release** is the last one in that comparison, v124story. The [shipped player](../../history/generations/shipped.json) reproduced all 768 of its recordings across these four modes. Both saw five previews, used Strong and had no deadline.

| Target | Both | v2 only | Release only | Neither |
|---|---:|---:|---:|---:|
| Blind after 400 | 165 | 3 | 12 | 12 |
| Blind after 1,600 | 92 | 5 | 53 | 42 |
| Torrent after 400 | 11 | 0 | 177 | 4 |
| Torrent after 1,200 | 0 | 0 | 132 | 60 |
| Climb after 200 | 27 | 6 | 113 | 46 |
| Dig 16 cleared by 21 | 2 | 3 | 2 | 185 |
| Dig 16 cleared by 29 | 78 | 7 | 80 | 27 |

The newer player tied or led on the **number of games still running** at every whole-piece target in Blind, Torrent and Climb. That includes a tie at the end of Climb. Neither player survived the full 272 pieces. A result at that limit alone would miss the difference on piece 200.

In Dig the goal reverses. Earlier is better. All 384 games finished by piece 44. At exactly **21**, v2 finished five games and the release finished four. One more piece and that lead disappeared. It was the only Dig target where v2 led.

### Try a reversal

In **Blind**, select **1,600** and look for **2830005** on the list. Time Machine opens one move before the newer player's loss. Step forward once. The stack fits, but the next square can't enter. [What else would have worked?](../../history/generations/README.md#two-endings-worth-playing)

Move the target back to **856**. The deal vanishes from the list. Both players were alive then. Changing the target changes which results qualify. It leaves every move in the two recordings alone.

## How to count a game

A run that ends on piece 200 fails the test “still playing after 200.” A game stopped by the experiment while still alive on piece 200 passes. We don't infer anything about survival beyond the limit. A Dig game that removes the final gray row on 21 meets the 21-piece target.

I inspected these targets after the games finished. Points on each curve reuse the same games, so each mode still has only 192 matched deals. The headline test in the [study plan](../../history/generations/PLAN.md) was mean capped length in Blind. The curves help explain it. They give no new independent estimate of strength.

[Recount the games](audit.py) from the [original records](../../history/generations/tables/main.jsonl.gz). The script checks the source hash and the combined replay digest. It counts deals twice, by moving them between categories at each event and by asking every game directly. It also checks that the area under each survival curve equals the total capped pieces played. In the [report](report.json), each pair gives the first loss or the Dig completion, in seed order. A null means still playing at the limit.

From this folder with Python 3, run the following. Use the [reader tests](../reader/README.md) to check what the browser shows.

```sh
python3 -B test_goals.py
python3 -B audit.py | cmp - report.json
```


## Check the controls

[Chromium](chromium-targets.json), [Firefox](firefox-targets.json) and [WebKit](webkit-targets.json) checked all 3,204 slider positions. That includes zero in each mode. The plotted steps, both totals, all four groups of deals and every menu entry matched the counts. Each browser also opened eight deals in Time Machine and stepped through the first ending. The layout checks cover widths from 320 to 1,280 pixels.

