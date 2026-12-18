# Play the plan behind a hint

**Dig 16, seed 42** is a good first lesson. With Survival, Strong and five previews, choose **Hint → Move analysis**, then the fifth piece. The L needs to turn in after a drop. Select **After clear** to see the gap in column two. Choose **Practice 5 pieces** to play from the first diagram. Next sends one player input. The keys work too. A different landing leaves the guide, and any surprise rise stops it.

For a ready-made challenge, [start from a saved moment](moments/README.md).

[Follow the losing I](decision/README.md) through the same six steps. On this Blind board, the best visible line would clear five rows if the player could live through the first move.

## Where the diagrams come from

Each search node carries six small placement records. Together they occupy 24 bytes, the size of a single old action on wasm32. A hint requests the line behind the chosen move, up to the last completed layer or the next visible wave. Only the initial landing has that line. Choosing a different first move removes the preview. A worker can compare hypothetical draws past the queue, but none of those draws enters the diagrams.

The main thread rebuilds the field from the public observation. It plays every input in an isolated copy, including hold, tucks and spins. The line stops when it runs out of known pieces, clears the objective or cannot prove a lock. A player with previews off can still deduce the last piece of a bag after six distinct draws.

Starting practice issues no inputs. Each time the player moves, the guide checks the path again. Each time a piece lands, the guide checks the next field and proves the next route. The player can always leave. A new hint can change its mind as new pieces appear. Existing single-piece drills, the two-move escape, all-clear solutions and duels have their own stopping rules.

## What broke

- Using only the literal preview hid 192 possible two-piece plans in the development check. The seventh draw was certain.
- Some later Survival placements specify cells without asking for a spin. In 33 instances the actual controls earned one. Credit comes from the played route. The root and the separate pressure analysis still require exact agreement.
- Truncation removed 279 steps after the game had already been won. That affected 81 Dig plans and 41 Sprint plans. Pressure review can deliberately move a wave to a different turn. It needs its own stopping point.
- A browser check sometimes ran before the frame that displays the completion notice. It now waits for visible text. The diagrams themselves do not require a timer.

## Checks

| Question | Observed result |
| --- | --- |
| Did the first decision change? | [16,519 comparisons](pv-time-v1.jsonl), all ordered replies and work counts matched, across nine modes. |
| Did the line play? | [37,190 placements](pv-trace-v5.jsonl) in multi-piece predictions took 116,772 verified inputs. The only truncations were wins. |
| Did the guide lead the player through a whole game? | [1,524 new sessions](pv-practice-v2.jsonl), up to 136 pieces plus the last active plan. 23,949 plans, 148,244 locks, 459,715 player inputs, 5,967 rises during plans. Every recording loaded and reached its original final fingerprint. |
| Was there a speed cost? | The [first repeat](guide-timing-one.jsonl) took 1.3% less total search CPU. The [reverse-order repeat](guide-timing-two.jsonl) took 0.5% more. Each measured eight paired passes over 10,720 fixed-work requests. The machine was shared. Individual workloads varied more. |
| Did the controls work? | Six site and local-file checks passed in Chromium, Firefox and WebKit. The full release passed 414 Node checks, 175 Chromium checks and 131 native release tests, including the long test. I also ran the wasm32 release tests. |

The first two rows revisit the same positions. Their counts cannot be added. The practice test uses the actual match and control path but simulates input without a display clock. Browser checks used headless desktop engines, including touch emulation. They do not measure physical phone performance.

## Reproduce

The [patch](guide.patch) starts from the [v82r controls build](../endurance/controls/README.md). Keep the control's generated WASM directory before applying the patch to a disposable copy. Use the matching bindings and binary. The recorded SHA-256 hashes of `z_spin_engine_bg.wasm` are `80eafb04abc1f0f56b1cd9a37c91690be2c6677e8f85cdc7bab6ce3a6afb905f` before and `bc46d4ac2aab179cbbbcfa425e4123de74b96fc6d38c82e84b1eaded0f48da92` after. [Source and binding hashes](v83line.sha256) identify the snapshot. Later policy changes may change the sequence and counts.

From the candidate's `tetris` directory, with `GUIDE` pointing to this directory and `BEFORE` to the absolute path of the original WASM directory, run the following.

```sh
node "$GUIDE/parity.cjs" "$BEFORE"
node "$GUIDE/trace.cjs"
node "$GUIDE/practice.cjs" 12 1558001
node "$GUIDE/timing.cjs" "$BEFORE" normal
node "$GUIDE/timing.cjs" "$BEFORE" reverse
node -r ./test/register.cjs --test test/variation.test.cjs test/pressure-review.test.cjs
node --test --test-name-pattern='Plan preview|different hint landing|A Dig preview' test/play-browser.cjs
```

The two practice and projection scripts reproduce the archived cumulative records byte for byte with the tested build. Timing scripts emit microseconds of Node thread CPU. The player tests use the release site and the standalone file. Build both before the browser check.
