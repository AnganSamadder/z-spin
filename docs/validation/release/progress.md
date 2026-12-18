# Where the seven proposals landed

**Play first.** Open the standalone game, press **Hint** and look at **Move analysis**. The placement at the front of the line is one the game can execute. The pieces behind it describe what the engine would like to do if the field stays as it expects. Play one yourself and ask again. The advice changes with your move.

The [original roadmap](../../research/roadmap.md) describes the code at `f384b59`. Its links point to that commit. The links below point to the rebuild.

| Proposal | What reached the game | How to check it |
|---|---|---|
| 1. Get to the first piece | A clean build produces a web app and a separate HTML file you can copy. Both include the worker. | The [start test](../../../tetris/test/browser.cjs) visits the server root, runs the engine through 40 placements, pauses, retries and hands control back. The [offline test](../../../tetris/test/offline-browser.cjs) opens a copy with no server. |
| 2. Get the field right | Classic counts height from the floor and reads rows from the top of the array. Its four-row 9–0 stack now has zero holes. | [Grid comparisons](../../../engine/src/evaluation.rs) include a buried cell, a raised stack, a supporting line clear and wells that end early. [Board tests](../../../engine/src/board.rs) check the lock itself. |
| 3. Prove the move | A target needs a legal sequence of inputs. The game simulates that sequence and checks the live piece again as it plays. A blocked move or another player's input can invalidate the sequence. | [Route finder](../../../tetris/src/modules/wasm/Route.ts), [command checks](../../../tetris/src/modules/wasm/Proof.ts) and [stale answers](../../../tetris/test/regressions.test.cjs). [Scoring cases](../../../tetris/test/physics.test.cjs) cover zero-distance drops, back-to-back clears and loss before a hidden row can clear. |
| 4. Share the right information | Rust sees an observation with the public field, reserve, allowed queue, remaining shapes and visible pressure. With previews off, six different draws still determine the seventh. | Compare [what leaves the host](../../../tetris/src/modules/wasm/Planner.ts) with [what Rust accepts](../../../engine/src/planner/wire.rs). Try the [hidden queue tests](../../../tetris/test/visibility.test.cjs) and [deductions](../../../tetris/test/deduction.test.cjs). |
| 5. Bound the search | The live worker can supply a shallow answer while more work is under way. A warm worker can finish sooner on the next piece. On a slow machine a move can still miss its ideal time. | [What arrives in time](../latency/README.md) and the [runner](../../../tetris/bench/live.cjs) distinguish first answer, chosen answer and actual lock. The offline planner can run without a clock. |
| 6. Let the player choose | Fifteen [styles](../../../tetris/STRATEGIES.md) include the five repaired Classic players. Survival, well setups, spins, low inputs and speed value different things. | [Two styles on one seed](../styles/lab/README.md) lets you take over after a specific lock. The [recovery experiment](../styles/revision.md) shows what happens when a specialist spends longer on the setup. |
| 7. Measure strength | The local arena, the offline opponent and the independent referee cover different parts of this question. A move that earns a spin here can lose a game elsewhere. | Compare [common rules](../arena/README.md), [independent adjudication](../arena/independent/README.md) and [Otto's rules](../otto/strata/README.md). Keep the opponent, clock and rules beside every result. |

## What would disprove a claim?

* A growth in attack by itself tells us very little about who wins. Inspect losses, capped draws and unexpected invalids. Score a swapped pair together. A forfeit can hide a rules disagreement.
* A million pieces against [one regular pressure schedule](../endurance/million/README.md) answer a question about endurance. [The live run](clocked/README.md) repeated it with real deadlines. The [irregular schedule](../survival/cup/README.md) can knock out the same style on piece 55. Increasing the search budget can still pick a losing move.
* Browser games include the cost of getting the answer to the field. A fast time reported from inside the worker can coexist with a missed deadline. Desktop slowdown and touch emulation leave physical phones unmeasured.

For a direct comparison, [move the finish line](targets/README.md). At the 272-piece limit in Climb, both searches scored zero completions. At 200 pieces the same recordings tell a very different story.

These limits are why there is no world rank here. A claim about another arena would need that arena's actual rules, hardware and clock, repeated matches and a field of current opponents.
