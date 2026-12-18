# Can the field be emptied in six pieces?

The solver found **3,803 ways to finish** in 25,186 positions drawn from two styles of play. Every suggested line emptied the real board. The independent test grid agreed on the occupied cells, clears and spins for all 20,392 placements. All 3,803 branches reloaded with the correct result.

## Play one

Choose **Modes → Clear lab → 12. One last twist**. You have six pieces and no gravity timer. Try it first, or choose **Hint**. **Next** plays one input. **Move analysis** shows all six landings and the sequence of inputs. Each diagram shows the field just before those rows disappear. Undo returns to the current spawn if you've moved, or takes back the last placement if you haven't.

In one solution, bring the T to the bottom without locking it. Move one cell right and rotate 180°. The kick raises the pivot and shifts it right. Lock the T, then use J to clear one row. O, T and Z leave just enough space for a J to clear the last three.

[The original run](last-twist.zspin) includes the first four placements that built the puzzle. Load it in Replays and stop after piece four. The [recorded openings](../../../tetris/test/fixtures/clear-openings.json) also reproduce the other eleven puzzles from Free play. Clear lab starts at that point with a fresh score, the same held piece and all five previews visible. You can tackle the puzzles in any order. A hint, engine move or rewind counts as assistance. Solving a puzzle on your own takes precedence over a later assisted solve.

## What the engine sees

The field contains a certain number of filled cells. Each piece adds four. Each complete row removes ten. If there are 16 filled cells now, then only one or six more pieces can bring the total to a multiple of ten within this horizon. The solver tries the shorter finish first.

It rules out positions where too many distinct rows must clear. A column that's solid through the whole target band separates the gaps to either side. If the gaps on one side cannot be filled with whole pieces, the solver can stop there. It checks that the proposed shape fits somewhere in the gaps, then searches legal moves and rotations. It remembers only positions it has fully ruled out.

A second check plays every input on an independent copy of the public position. An empty hold consumes another known piece. The solver never spends a hidden draw. A known rise shortens the search, a pending packet stops it, and a timeout gives no partial solution. The **All clear** style looks again after each drop. Its line assumes a static field. An unseen attack or a wave in Blind can change what is possible.

## Measurements

I used the WebAssembly build that first integrated the practice set. On each Free play seed from 337201 to 338999 I checked spawn and the positions after pieces 4, 5, 6, 7, 8 and 9. I left the main run alone and tested each solution on a branch. The windows overlap. These counts describe opportunities on early boards, so they cannot measure how frequently a player will clear during a long game.

| Source of positions | Positions | Found at 1,000 nodes | With larger retries | End-to-end p95 |
|---|---:|---:|---:|---:|
| [Survival shallow search](pc-survival.json) | 12,593 | 2,266 | 2,267 | 2.88 ms |
| [Versus Strong](pc-tempo.json) | 12,593 | 1,536 | 1,536 | 2.64 ms |

The 1,000-node search ran out of work allowance four times. With a limit of 100,000, three proved impossible and one produced a solution at node 1,023. A node is a position expanded, possibly including a second move search for hold. More than 2,200 solutions placed a cell under an existing overhang. The [separate oracle check](oracle.json) compares 588 one- and two-piece cases with an unpruned grid search.

Both runs used Node 24.19.0 on the same machine. The WebAssembly SHA-256 was `71a7ba3abf5eb7a6d1c84fedb926754f28645a5ce312b7ac6e52cdf29bd46cfe`. Search times include the TypeScript check and exclude replay serialization. Real-time results can differ. The best way to check a later build is to rerun the scripts from the project root after building the game.

```sh
node docs/validation/clear/verify.cjs
node docs/validation/clear/study.cjs
node docs/validation/clear/study.cjs . --tempo
```

## Set up another finish

**The preparation policy found 3,030 more clears in the same 149,700 placements.** To see the difference, choose All clear in Free play on seed 342501, Strong with five previews. At the start the engine can only suggest a setup. Take four engine steps. On the tested build the next hint shows a verified six-piece finish.

Both players first ask the same exact solver. When that search has no proof, the earlier player uses Survival. The revision looks for a compact field with room for the next pieces. It considers potential draws from the remaining bag. A possible fit is only a reason to prefer a setup. It never earns a clear or appears as a proven route. The engine switches back to Survival when the field is too tall, garbage is present or a rise is expected.

I reserved seeds 342501–342999 for the comparison. Both versions played 300 pieces on every seed with the real host, deterministic Strong search, five visible previews and no deadline. Both finished every game. The setup version improved every pair. The mean paired gain was 2.02 clears per 100 scheduled pieces. The approximate 95% interval was 1.96–2.09 using the standard error of the 499 seed differences.

| Measurement | Earlier player | Preparation |
| --- | ---: | ---: |
| Empty fields | 10,845 | 13,875 |
| Clears per 100 pieces | 7.24 | 9.27 |
| Repeat within ten pieces | 5,565 / 10,457 | 11,472 / 13,398 |
| Repeat rate | 53.22% | 85.62% |
| Commands | 448,490 | 459,617 |
| Exact searches hitting the limit | 11 | 164 |

To give each repeat a full chance, count each empty field reached by piece 290. Count it again as a successful repeat if another clear followed within ten pieces. Unfinished waits stay in the denominator. The added setup work sometimes asks the exact solver a harder question. An interrupted search cannot announce a solution.

The [paired records](repeats.jsonl.gz) include clear turns, commands, limits and trajectory digests. Run `node docs/validation/clear/repeats.cjs` from the repository root to recompute the table. Add `--check` to replay the new policy on all 499 seeds with the current WASM. The first integrated build reproduced every candidate command digest and every clear turn. A different search may choose a different line. This test covers empty-board practice, with no opponent, gravity or garbage.
