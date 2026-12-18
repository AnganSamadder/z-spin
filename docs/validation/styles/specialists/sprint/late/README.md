# Setting up piece 100

**Sprint finished in 100 pieces on 9,804 of 10,000 new deals.** The earlier player did it 9,504 times. Both finished all 10,000. In the game, select **40 lines**, **Sprint**, **Strong** and **five previews**. To try a finish yourself, go to **Replays → Two ways to play → 40 lines · Save the T?** and choose **Watch both**. [Play the last eight pieces](../lesson/README.md).

## Why think about the end at piece 88?

A piece has four squares and a row has ten. Forty empty rows need 400 squares. At 100 placements every square must count. One buried hole, a piece you can't reach or even one block left after a clear rules out the minimum.

On piece 95 the last six pieces seem like the natural place to start. The active piece and the five previews finally cover the whole finish. But on every one of the first 117 development misses, the position was already unsolvable by then. Undo one more piece and 90 were still beyond saving given the next draw.

The new planner starts arranging the ending on piece 88. Here is the important part of the calculation on piece 93.

1. Pick a landing using the field, hold and visible queue. In a typical full-hold setup, six pieces in this bag are still hidden. The first two can arrive in 30 orders.
2. After landing, the player sees one more piece. For each of those six possible reveals, compare the replies on piece 94. Pick **one** reply that handles as many as possible of the five second reveals. The reply has to be chosen before that second reveal.
3. Add the six counts. Prefer a first move that leaves more ways to finish. A fit on paper can require moving through a wall, so spend part of the search checking real rotations and sideways entries. Play a move only after checking its route.

On [one board](../lesson/README.md#did-b-just-get-lucky), the old first move led to a finish on 22 of 30 draw pairs. The new one worked on 28. We played all 720 full orders after each choice with each of two continuation policies. Neither policy found a 100-piece finish after S then Z or Z then S.

Earlier positions have more possible futures. At 88, four unknown pieces left in a bag give 24 orders, followed by 210 ways to start the next bag. The search uses a limited number of setups to keep that 5,040-way calculation cheap. It does not solve every such position. An [earlier experiment](DEVELOPMENT.md) that checked far more moves needed around 71 ms at the 99th percentile on piece 93.

## Fixed amount of search

We [froze the program and criteria](results/freeze.json) before opening seeds 2140001–2150000. Each game started empty, used the same seed as its counterpart and started with an empty planner cache. The player could take all the time it needed for the chosen work. The [individual records](results/primary.jsonl.gz) and [summary](results/primary.summary.json) include game fingerprints and a separate check of each route.

| Finish | v86pre | New setup |
|---|---:|---:|
| 100 pieces | 9,504 | 9,804 |
| 101 | 481 | 189 |
| 102 | 13 | 7 |
| 103 | 2 | 0 |
| Mean pieces | 100.0513 | 100.0203 |
| Mean commands | 239.72 | 239.28 |
| Mean planner CPU per game | 49.30 ms | 58.62 ms |
| Search time, 99th percentile on piece 93 | 2.71 ms | 7.99 ms |

The new player saved **426** minimum finishes and lost **126** that the old player made. The gain was 3.00 percentage points, with a paired 95% interval from 2.54 to 3.46. The Wilson interval on the new rate was 97.75% to 98.29%. Mean commands fell by 0.44, with a paired interval of 0.38 to 0.51 fewer. All 2,000,716 locks passed the host and independent command checks. No second-choice rescue was needed.

The gain cost **18.9% more planner CPU** and 40,552 bytes of uncompressed WASM on this build. Search time at the 99th percentile across all moves rose from 3.47 to 4.74 ms. Outliers matter. The longest new search took 77.75 ms on the seventh piece of seed 2141532, before the ending code can run. The browser may use an earlier verified answer while a long search is in progress.

## How to check it

* [The Rust change](sprint.patch), [development decisions](DEVELOPMENT.md), [working log](process.log) and [reproduction instructions](REPRODUCE.md).
* [Fixed-work driver](tools/fixed.cjs), [movement checks](tools/host.cjs), [worker clock](tools/worker.cjs) and [statistics](tools/report.py).

The first server restart left 1,573 complete records plus part of a pair. The restart check reproduced every visible game and decision hash for that pair. The memory pause came after 454 more complete records. We checked both saved blocks and continued from seed 2142028 on the SSD, keeping all complete lines byte for byte. The timings therefore include multiple process starts. See the [recovery files](results/recovery.tar.gz).

## Can the answer arrive on time?

The worker has **33⅓ milliseconds** between pieces at 30 pieces per second. On the 200 matched starts, the new program's 99th percentile for getting the chosen answer was 5.39 ms overall and 8.86 ms on piece 93. The corresponding values were 3.83 and 3.48 ms for the previous player. All 40,022 routes matched the full search. We also ran the worker more slowly and under intentional CPU contention. Neither test lost a move to the clock.

| Conditions | Paired starts | v86pre at 100 | New at 100 | New routes matching the full search |
|---|---:|---:|---:|---:|
| [Node worker, 30 pieces/s](results/worker30.summary.json) | 200 | 183 | 195 | 20,005 / 20,005 |
| [Node worker, 8 pieces/s](results/worker8.summary.json) | 8 | 8 | 7 | 801 / 801 |
| [Busy CPU, 30 pieces/s](results/workerBusy.summary.json) | 12 | 12 | 12 | 1,200 / 1,200 |
| [Chromium, 30 pieces/s](results/live.jsonl) | 16 | 16 | 15 | 1,599 / 1,601 |
| [Chromium, fourfold CPU slowdown](results/live-slow.jsonl) | 4 | 4 | 3 | 396 / 401 |

Each row uses different starts. The small timing sets measure delivery, and their finish percentages can vary a lot with the deals. The Chromium games include the cost of drawing the board. The median speed was 29.99 pieces per second on the new player and 29.98 on the old one, falling to 29.96 for both under slowdown. On pieces 91 and later, all 161 new routes agreed with offline play at normal CPU speed, and 40 of 41 under slowdown. [All 40 replays](results/pages.tar.gz) are included.

The miss at eight pieces per second also happened without a clock. In **Replays → Two ways to play → Compare two files**, load [recording A](release/sprint-2160207-A.zspin) and [recording B](release/sprint-2160207-B.zspin) from seed 2160207. On piece 91, A plays the O on the right. B uses Hold to play the J. Both made the same choices as their offline versions. These demonstration recordings use steady playback timing. [The worker measurements](results/worker8.jsonl.gz) keep the actual timings, and [the comparison](release/miss.json) lists the closing moves.


[Rechecking each downloaded game](release/pages.jsonl) separated two kinds of miss. Seed 2160310 also needed 101 pieces from a fresh start without a clock. Under fourfold slowdown on 2160403, the live and offline choices first diverged on piece 88. The live placement went straight to the right wall. The full search used Hold, went to the right wall, came back one column and locked. From the beginning, the untimed player took 100 pieces. A live replay shows which answer played, but the same machine need not repeat its timing.

## What remains just out of reach?

[Replay every miss](tools/diagnostics.rs) from the last three positions with hidden draws. For each legal landing at 93, try each of the six draws. Pick one reply per draw on 94, then count which of the five remaining reveals allow a six-piece clear. Only then look at the draw that actually appeared. The totals below describe the different sets of misses each program made. They are not comparisons on identical boards.

| Among the misses | [Earlier](results/control.csv.gz) | [New](results/candidate.csv.gz) |
|---|---:|---:|
| Misses | 496 | 196 |
| Still had a 100-piece finish at 95 | 0 | 0 |
| No move on 94 could handle the actual final draw | 399 | 146 |
| A move on 94 covered more possible draws | 27 | 3 |
| A different move on 93 could cover more pairs using the player's own reply | 235 | 79 |
| A choice at 93 with some legal reply for every draw pair | 67 | 23 |

Even with the new player, 23 of the 196 missed endings still had a route for every possible draw on 93. That suggests a place to spend more search time if the clock permits. Knowing after the game that one move would work on a specific hidden draw is weaker evidence. The player has to choose before it can see that draw.

The [cross-checks](results/audit.json) cover all 23 other combinations of Sprint quality and preview count on 736 games. All 74,612 paired decisions matched. A further 15,388 choices on other settings and 624 changes to hidden information matched too.

## Did this transfer to the newer game?

Yes on the [2,000 fresh pairs](release/fixed.summary.json) from seeds 2500001–2502000. On v104save the earlier plan reached 100 pieces **1,900** times. On v106sprint the new one did it **1,963** times. It gained 86 ideal finishes and gave up 23. The 3.15 percentage point gain has a paired 95% interval of 2.14 to 4.16. All 400,141 placements passed the checks. Each new race needed 0.535 fewer commands on average. Mean planner CPU per race increased from 48.54 to 57.18 milliseconds. [Every paired game](release/fixed.jsonl.gz) and the [build hashes](release/releases.sha256) are included.

The [separate 32 timed pairs](release/worker.summary.json), seeds 2502001–2502032, used the built worker in Node at 30 pieces per second. Both versions matched their full routes on every one of 6,401 placements. The older player took 100 pieces every time, the newer one 31 times. The exception on 2502016 needed 101 pieces even when there was time to finish the search. [Worker timings](release/worker.jsonl.gz)

### A player switch after the first disagreement

Which move mattered? For each of the 109 deals where the result changed, let each engine play through the first different decision. Then let each finish from each of those positions. The [436 continuations](release/switch.jsonl.gz) account for 5,005 more verified locks. Switching back to the original engine always reproduced the rest of that recording.

| What the winning player had to do | New player saved 100 | Earlier player saved 100 |
|---|---:|---:|
| Make the first different move | 28 | 9 |
| Take over after that move | 7 | 1 |
| Either worked | 51 | 13 |
| Needed both | 0 | 0 |

The first different move came on 88 or 89 in 86 cases. Nobody made the first different move on 94. That does not tell us whether 94 matters on a board where 88 already changed. [Full counts](release/switch.txt) · [Reconstruction](release/switch.cjs) · [Analysis](release/switch.py)

### The game that took 103

Load [the old player](release/sprint-2500360-A.zspin) and [the new player](release/sprint-2500360-B.zspin) into **Replays → Two ways to play → Compare two files**. On 2500360 the older player put down Z on 88. The new one swapped in L. Both players could finish in 100 from the Z. From the L, the old player could still finish in 100, but the new player needed 103.

What happened next is the interesting part. After the L, the two players agreed on 89, 90, 91 and 92. On 93 they had an I and an S in reserve. One left the I in hold and slid the S twice to the left. The other laid the I flat against the wall. [Inspect all four endings](release/longest.json).


We tried all 720 possible orders of the six pieces still hidden. We held the first choice fixed, then let either version finish the game. Putting the I in hold led to a 100-piece finish in **672 of 720** orders for both versions. Laying the I down gave **zero of 720** under either continuation. We checked all 23,040 locks. An unchanged public position always produced the same action within an arm. [Counts by draw pair](release/table.txt) · [Moves](release/orders.jsonl.gz)

A replay makes this mistake easy to see. After the flat I lands, four gaps sit under it against the left wall. Fitting a shape into them in a calculation and getting a piece there from the top of the board are different problems. This experiment tells us exactly what these two players did. It does not prove no legal continuation could rescue the I.

