# Z-Spin engine research

**Give Z-Spin a reliable first move, then let it plan through the five pieces the player can already see.** On a pressure test that the strongest stock control completed 16 times in 256 games, a small search completed all 256. On a harder test, spending roughly the same work on five placements instead of three raised completions from zero to 222. The biggest cheap fix took one row conversion.

This study covers [AnganSamadder/z-spin at f384b59](https://github.com/AnganSamadder/z-spin/tree/f384b59830e983bf8e849475981af387430aedcb). All new behavior lives in offline research builds. The application, its saved settings and the audited source files are unchanged. [Open the interactive comparisons](findings.html) or start with the [implementation plan](roadmap.md).

## The engine you may remember

**Cold Clear** is the strongest clue. Your [strategy guide](../../tetris/STRATEGIES.md) credits it for Cheese. In [the original implementation](https://github.com/MinusKelvin/cold-clear/blob/279edd7c3177ff8077f6a930193397814b281f27/bot/src/dag.rs#L163-L218), different sequences that lead to the same future can share work. When another piece is unknown, the [search compares the best reply for each possible draw](engines.md#original-cold-clear) and combines them. The distinction is important. A player can choose what to do with the next piece once it appears. They cannot select which piece will appear.

I also studied Cold Clear 2, Sold Slear, Otto, Cobra, Attax, Clys, Lemon Tea 2, MisaMino and Zetris. [The engine comparison](engines.md) separates published claims from code and from the five external engines I built and ran. Z-Spin benefits from their ideas even when their movement and scoring rules disagree.

## What I would change, in order

1. **Get a clean checkout to launch.** The bundle builds, but the server returns 404 at `/`. A temporary page restored the canvas and the bot. [Launch evidence](z-spin.md#launching-a-clean-checkout).
2. **Fix the board reads and prove the inputs.** Defensive counted 36 cavities in four clean rows with a right well. Correcting one lookup raised ten-row dig completions from **1 to 253 out of 256**. A separate route check took Balanced from **825 wrong landings in 127,892 locks to zero in 127,776**. [Reproduction cases](z-spin.md) and [matched results](results.md).
3. **Make survival explicit.** The shipped Rust evaluator scores one placement, including hold. It can choose a line clear that the host calls a loss before clearing. Test the actual lock, clear and next spawn in that order. Start with a verified three-piece fallback. Then try keeping twelve alternatives per layer for five locks. [How search works](search.md).
4. **Separate survival from style.** Offer Survival, 9-0, 6-3 and Spin. Give them the same safety checks and different rewards. In a steady-pressure test a more permissive return to 9-0 increased the share of lines from four-line clears from **2.7% to 25.8%**, with all 128 games completed both ways. [Style designs and history](styles.md).
5. **Train match play against other bots.** The small Survival prototype won only four of 128 early games against the original Cold Clear. A separate attack search with fitted costs won 146, lost 95 and drew 14 against a tougher configuration, with one invalid game. It earned **60.2% of points** on complete pairs. It still lost more games than it won against the tougher Lemon Tea 2 and Sold Slear configurations. [Match results and limitations](versus.md#a-harder-external-test).
6. **Keep the game responsive.** In a Chrome test near the ceiling, the 95th percentile for one wide search fell from **53.3 to 4.6 ms** with a more compact movement generator. The paired outputs matched. A worker also kept most computation off the main thread. [Timings and cancellation tests](speed.md).

## What the results mean

The two-row test adds two garbage rows every ten placements for 350 placements. The depth comparison uses four rows every ten for 1,000. Each has 256 paired seeds. Digging starts with ten garbage rows and allows 150 placements. A completed run must survive the next spawn. Garbage is the gray stack with one open cell per row. A lock is a piece coming to rest.

The hardest long test exposed a different problem. With irregular bursts of one to seven rows and a 5,000-piece target, averaging one possible future draw from the remaining bag added **309 pieces on average** over using only the public queue. Just **4 of 128** reached the limit. Among the 124 losses, we could rescue 51 by changing one or two decisions with hindsight. The median rescue lasted nine extra pieces. One lasted 4,089. [Inspect that decision](spawn-check.html) or [read the sequence of moves](search.md#a-decision-you-can-inspect).

**I would offer two distinct survival modes.** In blind pressure, always reserving seven rows cost 142 pieces per game. A softer risk estimate [failed to improve average lifetime in a longer check](search.md#a-longer-check-on-the-most-promising-price). In a separate challenge where the next packet was visible, a last-turn check extended 40 games and shortened none. A warning one turn earlier raised completions from 102 to 115 out of 256 compared with no warning. [Why the distinction matters](search.md#what-changes-with-a-visible-garbage-meter).

The match tests use a local referee, simulated rounds and a scoring experiment. The opponents had different budgets, adapters and abilities to reuse their search. Timing, rotation rules and failed suggestions affect the result. These games establish promising directions for Z-Spin. A world ranking would require [a different test](roadmap.md#what-would-justify-calling-it-one-of-the-best).

## Read or reproduce the work

| Question | Best starting point |
|---|---|
| How does my game choose and execute one move? | [Call path, board coordinates and six failure cases](z-spin.md) |
| How do strong engines allocate effort? | [Annotated upstream sources and research](engines.md) |
| What fixes worked on the original game? | [Confirmation results](results.md) |
| How much can deeper search, learning and prediction buy? | [Survival experiments](search.md) |
| How do I keep the original personality of a style? | [Style controllers](styles.md) |
| Can it play an adversary? | [Referee, training, invalid moves and stronger opponents](versus.md) |
| How much time does the browser have? | [Movement generation, timing and workers](speed.md) |
| Where do I start implementing? | [Suggested changes and acceptance tests](roadmap.md) |
| How can I check a number or rerun a game? | [Methods, commands, seeds and archive guide](methods.md) |

The main archive contains **91,264 solo games** and **23,168 two-player games** across 393 solo groups and 83 match series. Together that is **114,432 game executions and 37,833,406 locked pieces**, counting both sides, repeated controls and 117 invalid match attempts. These counts describe workload. The evidence for a given comparison comes from its matched seeds. The main total excludes training, diagnostics, browser probes, interventions and the four supplementary burst tests. Those add 3,840 games and 5,343,935 locks with separate seeds and controls. Across both sets the total is **118,272 game executions and 43,177,341 locks**.

An [independent aggregation](scripts/independent.py) checked the principal summary fields against the recorded games. Clean rebuilds reproduced the eight main and three supplementary WASM variants byte for byte. Replaying one seed from each of 383 local solo cases and 35 local match cases in both seats reproduced all 453 game outcomes and fingerprints. A separate rebuild reproduced the 13 games on the first seed from each supplementary test, the full lift calculation and the worked position. The external opponents have different timing and reproducibility constraints. The [methods](methods.md) include separate instructions for them.

### Research contributors

I coordinated the study, checked the sources and built the comparisons. Three GPT-6.3-Astra subagents investigated competitors, movement and replay, and survival search. The other three research assignments covered recovery and styles, adversarial testing, and learned evaluation. The first two requested Claude Opus 5.5 and Grok 4.7 through Cursor. Cursor did not report an independent execution model identifier for those runs. The third provider reported `gemini-4-hydrogen-high`. Suggestions were checked against the code or tested separately before becoming recommendations. The primary evidence is the linked source and replay data.
