# We won at home. Otto won away.

[The next visitor](strata/README.md) played 1,024 games against the two Otto opponents on fresh deals. Its score rose from 15.04% to 37.30% of match points. I then tried learning the value of a board from [what happened 18 turns later](learning/README.md). See every one of those 1,536 matches in **Away.html** in the offline kit. The earlier compatibility study follows.

Z-Spin won 121 of 128 games in a version of Duel with matching half turns. On [Otto's field](https://github.com/cosmiolotl/otto/tree/74852b4d9dbc279728882735dfe1a2140738d904/crates/sim), our first fully compatible player lost 120 and drew eight. Same 32 seeds, both seats, two evaluators. Swapping the referee changed the incentives, legal routes and even what counted as a spin.

**The strongest visitor in this test scored 6 wins, 31 draws and 91 losses on fresh deals.** The new forecast and attack model helped. The work per move roughly tripled. Otto still had the advantage.

## Seven comparisons

All results are from Z-Spin's side. Each row has 32 deals × two seats × two versions of Otto. Play stops at a loss or 350 turns per player. The last two columns show measured search CPU in milliseconds per accepted piece. These are fixed search settings with different costs. The match clock advances four pieces per second, independent of how long a calculation takes.

| Host and Z-Spin build | Win | Draw | Loss | Invalid | Z-Spin ms | Otto ms |
|---|---:|---:|---:|---:|---:|---:|
| [Duel](data/home.jsonl.gz), v45i | 107 | 0 | 6 | 15 | 4.81 | 13.13 |
| Duel, matching half turns | 121 | 0 | 7 | 0 | 4.76 | 13.21 |
| [Otto](data/travel.jsonl.gz), v45i | 1 | 0 | 39 | 88 | 4.63 | 12.65 |
| Otto, matching half turns | 1 | 3 | 71 | 53 | 4.48 | 12.83 |
| Otto, compatible visitor A | 0 | 8 | 120 | 0 | 4.96 | 13.19 |
| [Otto on new deals](data/confirm.jsonl.gz), A | 2 | 10 | 116 | 0 | 4.50 | 12.45 |
| Otto on new deals, K | 6 | 31 | 91 | 0 | 14.21 | 12.78 |

The first five rows use seeds 249001–249032. The last two use 249101–249132. Giving half a point for a draw, A scored 5.47% and K 16.80% in that last comparison. The improvement was 11.33 percentage points. A paired bootstrap interval was +6.25 to +16.02 points, resampling all four games from a seed together 20,000 times. The two opponents share the same search. Each seat swap is another trial on the same deal. Treat the result as a small transfer test.

In the first home series the two referees disagreed on twelve routes and three T-spin routes. On the first visit, 57 losses of compatibility involved landings. Another 31 were positions with occupied hidden rows. All 53 failures after the half-turn change involved those rows. We stopped there and retained the exact decision. Counting every failure for or against Z-Spin puts the first home score between 83.59% and 95.31%. The first away score could be anywhere from 0.78% to 69.53%.

### What traveled

- [Matching half turns](players/v45ih.patch) changes kick order and offsets. The game and solver have to agree. Altering just the final coordinates could let the engine teleport through a block.
- [A](players/v50a.patch) allows occupied rows above the visible field, models the visitor's spawn, hold and drop, and searches using those positions.
- [K](players/v50k.patch) also changes the attack and back-to-back calculations, values immobile pieces, checks more routes and models groups of rising rows. It estimates shared gaps in groups of up to four. It cannot see where the next gap will be. When the solver requests an ordinary landing, the referee prefers a non-spin path to those cells if one exists. That can spoil a predicted bonus.

These are historical research builds. They stay out of the game. Local records still use Z-Spin's own rules.

### What each player saw

Both players see five previews, their current piece, hold, field, chain and public pressure. The two seats share a deal. One player can be ahead by taking empty hold. The [home driver](drivers/duel.cjs) and [away driver](drivers/away.rs) reconstruct Otto's opponent view from visible draws. If that would give Otto an extra unknown piece, the driver fills the missing place from the remaining public bag. Z-Spin plans from its own field. The away driver gives it due and scheduled amounts without garbage columns. The deal seed belongs to the referee. Both Otto evaluators use a separate sampler seed of 79313.

Z-Spin runs Versus (Tempo in the benchmark) at Max through WASM. Otto uses the pinned [observation interface](https://github.com/cosmiolotl/otto/blob/74852b4d9dbc279728882735dfe1a2140738d904/crates/bot/src/obs.rs) and a native search, width 96. The [bridge](drivers/bridge.rs) selects the hand evaluator with four extra plies and one continuation, or the neural evaluator with its default continuation settings. See the original [engine choices](https://github.com/cosmiolotl/otto/blob/74852b4d9dbc279728882735dfe1a2140738d904/web/engine/src/lib.rs#L387-L465) and [web worker](https://github.com/cosmiolotl/otto/blob/74852b4d9dbc279728882735dfe1a2140738d904/web/src/worker.ts#L11-L13). We used the stored v5s1 network. No weights or opponent source are redistributed here.

Both sides must play real inputs. At home, the [independent grid](../../../tetris/test/oracle/reference.cjs) checks the route and Duel settles simultaneous locks. Away, Otto resolves the requested cells to legal keys and compares playing them to the direct placement. Its clock can end a game between locks. Match outcomes include observed bad recommendations. They do not establish a global ranking, equal processing budgets or tournament performance.

## Reproduce the checks

[report.py](report.py) needs only Python 3. It prints both opponent breakdowns, invalid-game bounds and the paired interval. Each compressed line contains a result and its replay or key trace. [verify.sh](verify.sh) checks the input archives, runs [the home replay reader](drivers/rejudge.cjs) and replays both away archives through [the native referee without a search](drivers/rejudge.rs). The archives cover **896 games, 205,397 accepted locks and 727,278 keys**.

Build in a new location outside the checkout using the [historical source](../interior/controls/v45i-source.tar.gz), Rust with wasm32, wasm-bindgen 0.2.100, Node 24, npm, Git and Python. From this folder, with an existing Otto clone containing commit `74852b4d9dbc279728882735dfe1a2140738d904`, run the following.

```bash
python3 report.py
bash rebuild.sh /path/to/new-study /path/to/otto
bash verify.sh /path/to/new-study
```

To make new decisions with both brains, download [the pinned network](https://media.githubusercontent.com/media/cosmiolotl/otto/74852b4d9dbc279728882735dfe1a2140738d904/web/public/nets/v5s1.nnue.gzip). The compressed SHA-256 is `9c4fe89c63040d39ab43b8bea1b1e70a92da317fb6369811a3f080b18efe8109`. Decompress it with gzip. [matches.sh](matches.sh) checks the decompressed hash and runs the six adapter tests before each series. The final argument selects the number of paired seeds from each row.

```bash
bash matches.sh /path/to/new-study /path/to/v5s1.nnue 1
bash matches.sh /path/to/new-study /path/to/v5s1.nnue 32
```

I rebuilt all four WASM files from the archive, verified every stored game, then repeated the one-seed command. Those 28 games reproduced the original inputs and results across 4,828 locks. [compare.py](compare.py) ignores elapsed and CPU clock readings. The full second search run is optional and wasn't used to calculate the table.
