# How to find time for deeper search

**Keep reachability exact when the stack is high. Make its inner loop cheaper.** On 64 positions near the ceiling, the 95th percentile for a wide Tempo decision fell from **53.3 to 4.6 ms** in Chrome. That is about 11.6 times as fast at this percentile for the same policy and input set. On a larger set with easier openings, the change was 14.4 to 3.5 ms. No paired input sequence changed.

Those results are for the prototypes. They say how much work might fit in a planning budget. The actual game still needs time for input, animations and rendering.

## Where the time went

Z-Spin already keeps compact row masks. The [ordinary placement generator](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L494-L580) maintains a hash set of visited poses and a double-ended queue. [Mask lookup and rotation](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/pieces.rs#L96-L153) look up a tuple for each collision check and construct strings such as `0->1` for rotation tests. These costs multiply when searches try a piece, a reserve and many hypothetical successors.

The [compact version](scripts/compact.rs) changes three things together.

1. Build the shape masks and kick lists once from the engine's own tables. Look up a mask by piece, rotation and shifted x coordinate. Keep invalid offsets absent.
2. For each possible anchor row, keep a 64-bit visited set. Sixteen possible x offsets times four orientations fit in that word. The piece type is fixed for a traversal. Append new poses to a vector and advance a read index.
3. Test the same moves in the same order. At a rotation, stop at the **first legal kick** even when that result has already been visited. Trying another kick in that situation invents a move. Output a landing whenever the piece cannot move down, and continue exploring sideways moves and turns.

This test measures the bundle of changes. It cannot tell us the contribution of each one. There is a second, independent shortcut in [both versions of the planner](scripts/beam.rs). On ordinary low boards it generates drops directly and can miss tucks. At high stacks it falls back to the full movement graph. That is why the speedup is largest near the ceiling.

### Did the cheaper implementation lose moves?

| Comparison | What actually matched |
|---|---|
| [Generator against generator](evidence/checkmoves.jsonl) | The ordered lists of **343,947 landings** on 15,800 attempts. Includes 4,704 boundary cases, 7,000 high-stack spawns and 4,096 random cases. |
| [Entire games](evidence/equivalence.csv) | Every recorded non-timing field across 80 pairs and 29,329 locks per implementation, including trajectory digests. |
| [Browser actions](scripts/timing.js) | Every output string in nine generator pairs and the separate logging control, across both position sets. |
| [Host against simulator](evidence/differential.jsonl) | On a separate set of boards, Rust and TypeScript agreed on 648,877 resting poses and 3,207,701 next-spawn checks. |

Equal engines can share a bug. The 80 pairs include 22 wrong targets in stock Balanced and one in Cheese. Both implementations made the same mistakes. The experimental policies in that check had zero missing or different targets. The [path repair](results.md#the-solver-can-be-right-while-the-piece-is-wrong) addresses a separate decision after generation.

## Browser results

Milliseconds per decision. Each entry is the median of three runs' nearest-rank 95th percentiles. Width is the number of surviving states retained at each layer, depth the maximum known locks considered. The forecast rows add a possible next draw after the public queue runs out. A blank means no paired measurement was made.

| Policy | Mixed, ordinary | Mixed, compact | High, ordinary | High, compact | High, compact p99 |
|---|---:|---:|---:|---:|---:|
| Survival 6 × 3 | 0.8 | 0.3 | 5.3 | 0.4 | 0.6 |
| Survival 6 × 5 | 0.9 | 0.4 | 6.6 | 0.6 | 0.8 |
| Survival 12 × 6 | 2.4 | 0.8 | 15.8 | 1.3 | 1.4 |
| Tempo 12 × 5 | 1.7 | 0.7 | 12.8 | 1.1 | 1.5 |
| Tempo 48 × 6 | 14.4 | 3.5 | 53.3 | 4.6 | 6.0 |
| Tempo 96 × 6 | 24.9 | 7.4 | 99.0 | 9.2 | 10.2 |
| Fitted Survival 24 × 6 + forecast | 12.6 | 2.0 | 37.1 | 3.4 | 3.8 |
| Fitted Survival 48 × 6 + forecast | | 4.4 | | 6.8 | 7.6 |
| Fitted Survival 96 × 6 + forecast | | 8.9 | | 13.6 | 14.9 |

Wide Tempo originally exceeded 16 ms **205 times in 384** high-stack calls. The compact version never exceeded 8 ms there. The high-stack p95 ranged from 52.6 to 54.5 ms in the first version and from 4.6 to 5.0 ms in the second. At width 96, compact Tempo exceeded 8 ms on 10.2% of those calls. Fitted Survival at width 96 with the forecast exceeded 8 ms on 59.9%. [Full timing table](evidence/browser.csv) · [high-stack observations](evidence/danger.jsonl) · [mixed observations](evidence/mixed.jsonl).

The strongest practical survival candidate at the moment is width 24 with the forecast. In the [paired survival study](search.md), doubling width provided little additional evidence of longer life. In this browser test it doubled the high-stack p95. The [learned reranker](search.md) ran quickly too, but speed could not compensate for weaker decisions.

### A cheap improvement in the current game

Respect the debug flag in [the active sequence request](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/engine.rs#L219-L240). With logging disabled at the API, the current code still attempted about 337 log calls per mixed plan and 331 on high boards. [Changing just the flag](scripts/variant.py) brought these to about three and four, respectively. Mixed mean time went from 0.832 to 0.712 ms and high-stack mean from 0.490 to 0.375 ms. The timing page replaced `console.log` with a counter. It does not estimate what an open console will do with hundreds of strings.

## What the clock includes

The [corpus builder](scripts/corpus.cjs) took positions from ordinary Survival 6 × 3. The mixed set uses 512 early turns from 16 seeds each in clean, ten-row, sixteen-row and storm games. The other set takes the first 64 irregular-pressure positions with height at least 17, at most eight from any one seed, searching seeds 71–100. The same positions are reused. The measurements describe these workloads, not thousands of independent game situations.

[The runner](scripts/browser.py) used release web WASM in headless Google Chrome 158.0.8127.107 on Linux, AMD Ryzen 9 7900X3D. Other low-priority tests shared the host. Each of 25 methods had 64 warm-ups, then two passes per run in changing order, in three fresh browser sessions per corpus. That is **86,400 timed calls** plus warm-ups. Browser clock granularity matters below one millisecond.

- The stock call receives a previously flattened field. It returns an input sequence without the rest of the controller.
- Experimental rows above include reading game state, the WASM decision and the TypeScript search for an input path. The `choose3` diagnostic times only the prepacked call and is excluded from the table above.
- None includes first-time WASM compilation, worker transfer, queueing, animation, gravity, rendering or a delayed input. The available game thread time depends on the actual device.

## How to use this budget

First publish a checked, inexpensive move. Improve it one completed layer at a time on a worker. Stop before a measured deadline and keep the last legal option for the same state. Leave enough time to send and verify the path. A deadline that only polls between entire wide layers can still be missed badly on a high board.

Before selecting any default, instrument request, first legal response, final response, input, lock and the next frame. Track their p50, p95, p99, missed decisions, invalidations and stale executions, broken out by height and device. Record cold starts as well. The [three launch traces](evidence/boot.txt) exercise the current controller with a temporary entry page. They do not establish these latency distributions for a worker or a mobile browser.

## A worker prototype

I tested the first part of that design in a [separate experiment](worker-plan.md). The [worker](scripts/worker.js) receives a compact observation and returns the WASM choice. The host still packs the board and finds a path. I timed one outstanding decision at a time, including the message round trip and the path. The main-thread column sums only the synchronous portions before submitting and after receiving the result. This approximates time unavailable to the rest of the app. It excludes unrelated event-loop work.

| Planner | Positions | All on main, p95 | Worker, elapsed p95 | Worker, time on main p95 |
|---|---|---:|---:|---:|
| Survival 12 × 5 | Mixed | 1.4 ms | 1.5 ms | 1.1 ms |
| Fitted + forecast 24 × 6 | Mixed | 2.6 ms | 2.6 ms | 1.1 ms |
| Trained attack 48 × 6 | Mixed | 3.7 ms | 3.7 ms | 1.2 ms |
| Survival 12 × 5 | High | 1.5 ms | 1.6 ms | 1.1 ms |
| Fitted + forecast 24 × 6 | High | 3.4 ms | 3.6 ms | 1.2 ms |
| Trained attack 48 × 6 | High | 4.4 ms | 4.5 ms | 1.0 ms |

The clearest reason to use a worker is to **free the game thread**. In the trained attack example near the ceiling, that thread spent 1.0 ms at p95 instead of 4.4 ms, while the whole operation took 4.5 ms. For cheap searches, the route can account for much of the remaining cost. Include the verified path in the reply if that becomes the next bottleneck.

The six new Chrome sessions ran 20,736 timed decisions. Each mode and position was run four times per session, twice each way. All 15,552 comparisons to the first output matched the entire choice vector and action string. No timed decision exceeded 8 ms. The median worker startup was **26.2 ms**, range 25.4–32.4, measured from creation of the embedded worker source URL to the ready message. Initialize it during loading. The page already had the WASM bytes. Download and game startup are outside this measurement.

For a separate test, ten requests arrived in a single burst, followed after settling by one request with immediate cancellation. Over 60 repetitions the scheduler replaced 480 waiting requests, discarded 120 obsolete replies and delivered exactly the 60 newest valid moves. It did not interrupt the old search. In game code a generation must also advance on an unexpected pose, hold, reset, rise, pause or mode change. The test covered message replacement only. It did not simulate those Phaser events or a worker missing a live lock deadline.

[Worker summary](evidence/worker.csv) · [per-call samples](evidence/worker.jsonl.gz) · [local runner](scripts/worker.py). Each sample records elapsed time, main-thread time and search time in microseconds, rounded from the browser clock. As above, the displayed percentiles are medians over the three runs of each set.
