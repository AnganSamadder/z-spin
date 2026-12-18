# What one move is worth

**The new choice saved another five games per thousand at the next wave.** By piece 40 the evidence was much less clear. Try [The next wave](the-next-wave.html). On the first board, select **+5 on #196**. A lives. Change **Recorded** to **Redrawn**. Now B lives. Both games begin with the same tiles, the same five previews and a five-row rise on exactly the same turn.

We [moved one garbage hole at a time](hole/README.md) and tried all 69 first placements on that position. Just five of those 3,174 games survived 40 pieces. All five started with the same left turn. The two J placements came much closer on fresh draws.

## A difference between two players is rarely one move

On Blind deal 2301144, Z-Spin used to die at 30. The new player finished 5,000. The players agreed through turn 24. If we give them the same strategy again from 26 onward, **both** decisions on 25 get through the next 40 moves on this deal. It would be hard to credit that single swap for the whole gain.

We used the [256 earlier recordings](../README.md) to find 251 starts where the players' inputs diverge. We returned to the position immediately before the split in each game. We checked the prior inputs, visible state and actual piece and pressure streams. On each board we tried the two recorded moves.

* **A** uses the earlier player's first move.
* **B** uses the current player's first move. The new player considers the risk of dying in the five turns following a rise.
* After that opening, both use Strong Survival in v121sprint with five previews and a fresh search cache. We keep the elapsed count since the last wave. They cannot see the timing, size, holes or unrevealed pieces.

First we kept each actual future. Then we replayed the split across every size and time still possible for the next packet. We generated an unseen bag remainder in a new order, fresh bags after it, fresh holes and later waves. Within a pair they all match. The two sides can choose to use Hold differently, so the same piece can land on different turns. Across the pairs even the amount of time remaining before the floor rises can differ. [The plan](PLAN.md) predates these trials. This is a test of a decision on selected boards. The [policy evaluation](../../../../field/path/aftermath/README.md) follows every decision.

## Across 17,591 possible futures

Give every starting board the same weight, then give every combination of arrival time and packet size within it the same weight. The estimate on a board uses one fresh draw for each combination. There are seven to 77 combinations, depending on how long the board has been quiet. The intervals come from 20,000 resamples of entire boards. They describe this simulation.

| Measure from the split | A | B | Change, 95% interval | B alone does better · A alone does better |
|---|---:|---:|---:|---:|
| Alive after next rise | 98.84% | 99.39% | +0.54 points [0.34, 0.77] | 119 · 25 |
| Alive five placements later | 98.53% | 99.05% | +0.52 points [0.31, 0.76] | 132 · 42 |
| Alive after 40 placements | 96.37% | 96.58% | +0.21 points [−0.02, 0.45] | 181 · 145 |
| Pieces placed, up to 40 | 39.070 | 39.219 | +0.149 [0.080, 0.225] | 267 · 196 |

The last column counts unweighted pairs. Death on the 40th piece counts as placing 40 pieces and failing to survive 40. Boards with a longer wait have more possible combinations, so the raw counts need not give exactly the same effect as the weighted estimate. The two branches reached the same live public position again at least once in **4,010** cases. The comparison checks the queue, reserve, chain state and all other inputs passed to the planner. Even if those match, the accumulated scores can differ.

On the 251 **original** futures the two choices tie at 99.20% through the first rise. At 40 placements, A has 247 survivors to B's 243. They meet again on 57 games. The original sequence simply gives us one answer to a question that has many possible answers.

## The four starts in the viewer

For each start below I ran eight *additional* hidden draws for each of its 77 timing and size combinations. The sample of 616 below omits both the original future and the draws in the table above. These are deliberately extreme games from the [long comparison](../comparison.json). I chose them by the two largest gains and two largest losses.

| Seed | First difference | Full game A → B | Survived 40 with move A | With move B | Only A · only B |
|---|---:|---:|---:|---:|---:|
| 2301236 | 186 | 5,000 → 220 | 499 | 506 | 16 · 23 |
| 2301107 | 30 | 5,000 → 256 | 605 | 610 | 2 · 7 |
| 2301144 | 25 | 30 → 5,000 | 593 | 596 | 7 · 10 |
| 2301180 | 134 | 452 → 5,000 | 579 | 588 | 8 · 17 |

On 2301236 the ceiling is close and a J fits two ways. B loses on the real sequence even with the same continuation player. Keeping those later draws and changing only the first packet's timing and size, A makes 40 in **30** of 77 scenarios. B makes it in **two**. Fresh hidden draws give a completely different picture. I would keep both choices in a test set. I would be wary of changing the engine just to recover this one recording.

## Reproduce

Across the 251 actual continuations, 17,591 counterfactual pairs and 2,464 extra pairs, the game executed **1,584,629 placements and 5,225,548 inputs**. A separate grid simulator applied each command sequence to check cells, clears, perfect clears, points, spin and attack. These counts exclude the work of reproducing the position before the split and building the viewer.

[Frozen data](forks.jsonl.gz) · [Results](stats.json) · [How the interactive boards were made](EXPLORE.md). The data include the seed, turn, elapsed count, wave, draw index and outcomes on both branches. Draw −1 means the actual sequence, 0 the main experiment and 1–8 the extra draws. Every fresh draw uses separate SHA-256 derived seeds for the remaining bag, later bags, holes and later timing. After the fixed first wave, the ordinary game generator takes over.

From this folder, set `GAME` to the working `tetris` folder in the extracted [v121sprint](../../../../history/README.md) with Node dependencies. Use a new absolute path on disk for `OUT`. Python 3.13 and Node 24.19.0 were used here. The default is one process. The original measurement used three workers in one batch.

```sh
set -eu
study=$PWD
python3 -B analyze.py | cmp - stats.json
cd "$GAME"
python3 -B "$study/run.py" "$OUT"
cmp "$study/inputs" "$OUT/inputs"
python3 -B "$study/analyze.py" "$OUT/forks.jsonl.gz" | cmp - "$study/stats.json"
```

The [driver](run.py) checks the binary, verifies any partial block against the rerun, checks the requested draws and compares all records with the archive after decompression.
