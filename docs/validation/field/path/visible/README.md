# 4,200 pieces on one deal. Just 229 on another.

On **Torrent 2670129**, one player died on piece 378. The other reached 4,200. Load [the old choice](examples/torrent/2670129-stock.zspin) and [the proposed change](examples/torrent/2670129-always.zspin) in **Replays → Two ways to play → Compare two files**. Choose **Split** to see the first disagreement.

Keep the players, the pressure and the limit. Change the seed to **2670313**. The [current player](examples/torrent/2670313-stock.zspin) reached 4,200. The [challenger](examples/torrent/2670313-always.zspin) lasted 229 pieces.

**I kept the current player for both modes.** The challenger was cheaper and survived more often to the cap. I couldn't establish that it lasted longer on average in all the required tests.

## One change to the search

A field looks promising if a few more pieces will uncover its garbage. A route to that field can still be dangerous. The [earlier experiment](../README.md) charged for some of that risk. The fitted version changes the value of Hold and a handful of field features too. It works in Blind. What if we already know when the next rise will happen?

In ordinary Survival with five previews, I tried five ways to apply those prices. [The 192 practice deals](results/development.json) favored switching when the stack is ten rows high or there are five garbage rows. Include the next wave in those counts when it comes within six moves. That rule added 170.30 pieces on average and 519.60 among the shortest quarter. I froze the rule before the next set.

For Torrent, Max search already spends more on the same field. I tested the earlier proposal to use the fitted prices on every move. Both comparisons used the same [v121sprint](../../../history/README.md) WebAssembly for both players, with the evaluator selected through a single input. They could see the warning and the pieces on screen. They had no advance access to the holes in the new rows.

## Where it held up

Each row is a separate set of deals. Average lifetime counts the final piece and stops at the cap. The shortest quarter is computed separately for each player. The last column is the change in CPU per move on this machine. The two Survival sets stop at 4,000, Torrent at 4,200.

| Mode and run | Pairs | Mean, current → proposed | Change, paired 95% interval | Shortest quarter, change | CPU per move |
|---|---:|---:|---:|---:|---:|
| [Survival, Strong](results/validation.json) | 768 | 3,212.97 → 3,256.38 | +43.42 [−34.25, +120.17] | −2.99 | −5.1% |
| [Survival repeat](results/repeat.json) | 512 | 3,051.16 → 3,183.17 | +132.02 [+34.57, +229.45] | +186.36 | −5.3% |
| [Torrent, Max](results/torrent.json) | 512 | 3,630.28 → 3,683.66 | +53.38 [−68.51, +174.54] | +156.34 | −13.2% |

| Run | Longer games | Same length | Shorter games | Reached cap, current → proposed |
|---|---:|---:|---:|---:|
| Survival | 170 | 474 | 124 | 475 → 513 |
| Survival repeat | 143 | 286 | 83 | 298 → 319 |
| Torrent | 127 | 279 | 106 | 358 → 383 |

The repeat alone cleared the [decision rule](PLAN.md). We needed both Survival runs. In Torrent the proposed player reached the limit on 25 more deals, but a few early losses were expensive. The interval runs from nearly 69 fewer pieces to 175 extra. No preset earned the [live test](CLOCK.md). These measurements cover search without a deadline.

The records include both the largest improvement and the largest setback for [Survival](examples/validation/examples.json), [its repeat](examples/repeat/examples.json) and [Torrent](examples/torrent/examples.json). The positions that split two games are worth trying. A first disagreement can be hundreds of moves away from the mistake that ends the game.

## Recovery

After a pause I checked each of the 80 completed Torrent games against [the list made before continuing](before-pause.sha256). Their original bytes match the corresponding rows in the final tables. I then replayed both sides of each example twice, from the initial spawn, including the six example runs that reached their cap. In all the main trials, including the early selection games, 4,736 runs produced 15,061,928 verified placements and 49,363,794 inputs. The [audit](audit.json) covers all runs, with the short smoke tests listed separately. [Repeat the checks](REPLAY.md).
