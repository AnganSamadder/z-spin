# Rechecking the Blind experiment

Start with [the plan](PLAN.md). The original trials kept the training and selection workloads separate from the final comparison. The independent unit for uncertainty is a starting deal. Waves in a long game often overlap and do not count as independent games.

## Is the player allowed to know that?

In Blind, a wave can arrive after 5 through 15 placements. Its size ranges from 1 through 7. The player sees the result of the previous wave and the number of placements since. It cannot see the next amount, time or holes. An age of four means the next placement could receive a wave with probability 1 in 11. An age of fourteen means it has to get one. A board that is already full up to the top loses to any of the seven possible sizes. If the highest row has exactly enough space, it matters whether the next piece can still spawn.

[The simulator](simulation.rs) deals the pieces and rolls the garbage separately. The player uses a table of prices, indexed by free rows. We add the prices across the seven possible sizes, adjust for a known blocked spawn and divide by the number of arrival times left. The result is a relative charge in the engine's own scoring units. It can influence the search before a rise without claiming to know which wave will occur.

## How the table was fitted

[The native script](develop.py) uses one row for every survived rise, provided enough pieces remain before the cap. Five and 30 pieces give separate targets. Count how often the run ends by that target. When a bin with more free rows has a higher observed loss rate than a neighbor with fewer free rows, pool them, adding both their loss counts and their sample sizes. Repeat until the estimated risk decreases or stays level with more room. Treat eight or more rows as one group. The player charges for the excess over the fitted rate of that group.

Eight price settings and two controls played the same 96 fresh games each. The best qualifying new table considered the next **five** pieces. A fatal size cost at least 600. For a survived size the charge was 3,200 times the excess loss rate, rounded to the nearest integer. The costs are frozen before the unseen comparison. The label `h5l600u3200` identifies that setting.

| After a rise | Ends within 5 | Ends within 30 |
|---|---:|---:|
| 0 free rows | 3 / 27 | 5 / 26 |
| 1 | 3 / 89 | 23 / 89 |
| 2 | 5 / 199 | 33 / 196 |
| 3 | 6 / 301 | 29 / 300 |
| 4 | 3 / 464 | 26 / 456 |
| 5 | 2 / 753 | 31 / 748 |
| 6 | 3 / 1,032 | 19 / 1,020 |
| 7 | 0 / 1,580 | 20 / 1,571 |
| 8 or more | 0 / 40,922 | 71 / 40,653 |

The 30-piece estimates pool the two highest stacks, 28 endings in 115 observations. A game that nearly reaches the ceiling often has other problems already. These frequencies describe the training player's own positions. They cannot tell us how much an intervention will help.

## Reproduction

Use a fresh directory on disk for each invocation. Use Python 3.11 or later, Node 24, GNU tar, the Cargo packages in the project's lock and the [version archive](../../../history/README.md). The two compiled snapshots need the matching JavaScript dependencies in their respective `tetris/node_modules` directories.

```sh
sha256sum --check --quiet SHA256SUMS
export ZSPIN_VERSIONS=/absolute/path/to/versions
bash repeat-risk.sh ./review
NATIVE=1 GAMES=1 JOBS=1 bash repeat-risk.sh ./from-scratch
```

The [first pass](repeat-risk.sh) extracts the [native results](native.tar.gz), checks block hashes, refits both tables and repeats selection. It compares the sampled native traces to the real WebAssembly player and recomputes the final report from the saved games. Each trace covers ordered moves, rises and landing positions. The special native driver is used only to develop a candidate.

The second pass also rebuilds the native simulator, compares game records and waves, and replays the saved schedules with the TypeScript host. It uses three native jobs in the development step and one WASM job per `JOBS` in the final step. Timings will vary. [The comparison](analyze.py) resamples paired deals together and sorts each player's games again inside each sample to check the early losses.
