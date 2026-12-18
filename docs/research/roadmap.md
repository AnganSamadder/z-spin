# What I would build next

**Start by making a wrong lock impossible to mistake for a good decision. Then use the five previews the game already has.** The first release should be useful on its own. It should boot from a clean checkout, play a full game, recover when a plan becomes invalid, and let a developer replay any discrepancy. Keep the current solver selectable until the replacement passes the same tests.

The items below are proposals. The research directory contains working experiments and evidence. The application at the audited commit remains unchanged.

## Suggested implementation order

| Change | Principal location | What would let it ship |
|---|---|---|
| 1. Make the game available | [Rollup build](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/rollup.config.mjs#L5-L19), [server](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/server.js#L20-L35) | A clean install produces an entry point. HTTP 200 at `/`. Canvas, engine toggle, forty actual locks, pause, reset, toggle back, no missing assets or page exceptions. |
| 2. Correct the evaluator | [Evaluation](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L430-L490), [board](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L164-L220) | Clean solids have no cavities. Measure holes, cover and row transitions against a simple reference grid. The [Defensive regression](results.md) stays fixed. |
| 3. Make the selected action executable | [Generation](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L494-L605), [execution](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L488-L503), [physics](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L301-L335) | The predicted cells, line count, spin, loss and next spawn match the host. A canceled plan can never lock another piece. |
| 4. Pass public state through WASM | [Game state](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/state/GameState.ts#L4-L30), [planner call](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L763-L807), [entry point](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/engine.rs#L219-L240) | Verify hold, queue length, public bag reconstruction and garbage metadata on every step of a seeded replay. |
| 5. Introduce bounded search | [Research planner](scripts/beam.rs), [compact generator](scripts/compact.rs), [worker trial](scripts/worker.js) | A verified shallow answer is ready before optional work begins. Deeper search extends it without exceeding the input deadline. |
| 6. Add styles and pressure modes | [Style controllers](scripts/beam.cjs), [scoring experiment](scripts/matches.cjs) | Each style survives pressure, shows measurable preferences and returns to its preferred plan after danger passes. |
| 7. Earn a strength claim | [Common match protocol](versus-plan.md), [rule variations](transfer-plan.md) | Publish reproducible settings and results when ready, with cross-engine compatibility and equal-budget comparisons established first. |

### First change I would review

Make the vertical coordinate system explicit. Use `row` for top-origin indices in the 40-row array. Use `level` for height above the floor, starting at zero. Permit only one conversion, `row = 39 - level`. Document which arguments refer to a piece's anchor and which refer to occupied cells.

Use the smallest possible tests. Put four rows of `0b0111111111` at the bottom. Expect nine columns of height four, one empty right column and **zero holes**. Remove one block under a roof and verify exactly which metrics increase. Shift the same shape up one row and check its new holes. Clear the supporting row, then repeat. Add the exact [tuck, hold, spin and ceiling cases](scripts/witnesses.cjs). The existing first-pass [source audit](scripts/audit.py) can seed those tests. Keep a simple grid reference independent of the production mask code.

There are two decisions to make explicit in the game's rules. I would keep today's hidden-cell loss before clears for compatibility, and preserve a valid rotation across a hard drop of distance zero. Give any changed scoring behavior its own rules version. Keep an old replay tied to its original version. Review the current first back-to-back bonus separately so a spin fix does not quietly change unrelated scores.

## One decision from observation to lock

The current controller serializes the visible board and one preview, and receives a string. Extend the interface alongside it. The [original field model](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/state/GameState.ts#L4-L30) contains the data needed for a first version. The live host should own this sequence.

1. **Observe.** Snapshot all logical occupancy rows, the actual falling piece, hold and permission, the permitted preview, revealed bag remainder, input and lock state, previous successful rotation, chain, rules version and style. When pressure exists, include only visible pending amounts and timing. Preserve garbage identity independently of cell color. A contiguous gray-row count works only for the simple lab format.
2. **Request.** Send a monotonic revision, a deadline and the compact snapshot. The controller retains one running request and at most one replacement. If a reset, direct player command, hold, rise, spawn or rules change invalidates a plan, advance the revision. Reject an old reply before it issues any input.
3. **Propose.** For each surviving first action return its hold decision, piece, four cells, final pose, spin proof, input path, predicted lock event, next public state and cost breakdown. Send the best legal answer first. Allow later refinements only before execution commits. Distinguish no legal move, time exhausted, path failed and a verified hard drop from the current pose.
4. **Execute.** Before each command check the execution token and expected pose. At most one callback owns the piece. Treat a verified hold as an expected state change that consumes the old token. If the predicted held spawn matches, authorize its continuation under a new token. Otherwise abandon the old path and request a new one. A replan must return from the old caller, cancel its timer and prevent it from scheduling further work.
5. **Confirm.** Compare actual occupied cells **before clearing**, then the cleared rows, spin award, score, chain, risen garbage and next active pose. On any disagreement save the public input and command sequence, invalidate the tree, and rebuild from the host. Record a completed turn only from the real lock event.

A small types sketch shows the boundary. The board representation should use typed arrays in the hot path. Names and version numbers here are illustrative.

```ts
type Pose = { kind: number, x: number, y: number, rotation: number }
type Snapshot = {
  rules: number, revision: number, pieceId: number, levelTimeMs: number,
  rows: Uint16Array, garbage: Uint16Array, active: Pose,
  hold: number | null, canHold: boolean, previews: Uint8Array,
  remainingBag: number | null, combo: number, backToBack: number,
  lastTurn: { from: number, to: number, kick: number } | null,
  handling: { gravityMs: number, lockLeftMs: number, resetsLeft: number },
  pending: ReadonlyArray<{ amount: number, readyMs: number | null }>,
  style: string
}

type Plan = {
  revision: number, pieceId: number, useHold: boolean, final: Pose,
  beforeClear: [number, number, number, number], commands: Uint8Array,
  clearedRows: number[], spin: string, nextStateHash: string | null,
  completedDepth: number, examined: number, costTerms: Int32Array
}
```

Unknowns must remain unknown. If a session begins in the middle of a bag and its history is missing, keep a distribution over compatible remainders or use the uniform forecast. Never read the private bag order. A hash of the expected next state can cover only information known at decision time. Check the newly revealed pieces separately.

## The search I would try first

**Keep the Rust board and introduce a bounded beam.** It is small enough to inspect and outperformed several more complicated experiments here. Retain the exact placement traversal near obstructions. At the root verify the planned path against the real physics, including hold and final rotation. For an unusual active pose, disable spawn shortcuts. If the cheap generator cannot find a safe move, retry the full root traversal before reporting a forced loss.

| Situation | First setting to test | Reason |
|---|---|---|
| Immediate fallback | Width 6, depth 3 | Cheap and reliable on the standard short pressure tests. Fails much harder workloads. |
| Routine or practice | Width 12, depth 5 | Leaves a known spawn in the common case, good timing and strong style recovery. |
| Dedicated survival | Width 24, full visible queue, public-bag average | Stronger on irregular pressure. Use the [first fitted costs](search.md#would-training-directly-on-bursts-beat-the-old-weights) as the initial baseline. |
| Head-to-head | Width 48, full visible queue, trained match costs | Tested against five external engines across the project, with the trained weights checked against three. Use the local deadline on slower devices. |

Advance only after completing a layer. Keep one verified root action while the next layer is incomplete. Budget **time to return the answer**, including any remaining input, message and verification costs. Check the clock between small batches of expansions. A synchronous WASM call that ignores cancellation will still occupy its worker until it returns. Bound the memory arena and stop deepening when it fills. Prefer a reproducible node limit in development and a measured wall deadline in live play.

While improving the next search, keep a counter for each rejected action. Separate hidden locks, blocked holds, blocked next spawns, unsupported spin routes and deadlines. Preserve the earliest known loss in a branch. For an unavoidable loss, prefer the longest verified continuation and label it as such. A large best-looking score on a dead board should never displace an available living move.

### When a persistent graph earns its complexity

A persistent graph is useful when positions survive across calls. Measure **how many expanded states remain valid and are actually visited** on the next turn. Track full resets, exact matches, partial reuse, bytes held and how often reuse changes the move. Test a retained search against the same algorithm restarted under equal elapsed time. In the [short-queue match](versus.md#sold-slear-14), an engine designed for reuse sometimes retained little work. A cache hit counter alone is an unreliable success measure.

For a first implementation, share equivalent states only within a layer. At a decision boundary the key needs occupancy, garbage identity, queue cursor and sequence, reserve and permission, public bag remainder, relevant chain and scoring state, pending queue and time, and rules version. Include active pose, kick provenance and remaining movement budget if the search can resume mid-piece. Keep style and evaluator version in any cached value. Only share geometry across evaluators when its meaning is independent of those values.

Compare full keys on hash collisions. Keep the best earned reward for a shared future only when all remaining costs and rewards are interchangeable. For a chance node, retain distinct outcomes and their probabilities. A known piece permits a choice. An unseen piece permits an expectation over choices **after** seeing it. On a real reveal discard incompatible edges. After a rise, changed movement, divergent score, missed hold or rule change, restart until a reuse test proves an exact match. Never reuse a value if its parent assumed a different clock.

Once that is working, compare two alternatives with the same number of expansions and again under the same wall time.

- **Diverse first actions.** Reserve a few frontier slots for distinct first landings or hold choices, then allow the rest to compete by cost. Count distinct root moves and unresolved dangers as well as wins. The [pure voting experiment](versus.md#ideas-that-did-not-win-their-tests) made play worse, which argues for testing diversity before simply rewarding popular branches.
- **A graph across reveals.** Retain useful descendants on a confirmed move, advance the public bag and use freed time to evaluate another unknown draw or an incoming distribution. Measure the win rate versus the cost of invalidation on messy boards. Keep the bounded beam as the control.

## Turn survival into a product

Build two separate pressure tracks. In **steady digging**, show the rows cleared, remaining gray depth and turns to expose the next gap. In **burst survival**, show headroom before each wave, the largest safe burst and whether the next spawn fits. A cheap robustness check raises a candidate by each plausible pending amount and tests its top boundary and next spawn before deciding whether to build higher. When the meter is visible, test the actual packet first. The [one-turn check](search.md#what-changes-with-a-visible-garbage-meter) kept the standard move unless it would lose, a useful starting point for a practice mode. Without a visible meter, keep future packets private. [Reserving seven rows by default](search.md#does-a-simple-safety-rule-save-games) made survival worse. Even the softer approach [failed the long test](search.md#a-longer-check-on-the-most-promising-price). Leave it off by default.

The [last-chance analysis](search.md#could-the-bot-have-saved-itself-at-the-last-moment) found that on most defeats the last two decisions were already too late. Track the **first** point at which no tested two-turn line withstands a six-row burst. Save the last safe position and the first unsafe position. On those pairs, compare the player's preferred move with a move that digs early. A replay that identifies this change is more useful to someone practicing than a final red board.

Offer [9-0, 6-3, Spin and Survival](styles.md#what-to-offer-a-player) with one shared legality layer. Make the preference explicit, show the reason for any retreat and provide two settings. In practice, allow the player to favor the chosen pattern when several safe moves exist. In competitive play, optimize wins subject to the chosen style's minimum quality. Measure the style during pressure as well as on an empty field. A bot that permanently abandons its well has failed a style test even if it survives.

For match play, model the clock. A spinning setup that takes several descents can lose to a quick double if the latter cancels before a rise. Queue each pending packet with an arrival time and any permitted hole information. For each predicted outcome apply the chosen rules for cancellation, blocking, cap, rise, spawn and delays in the referee's exact order. Track attack generated, canceled and actually sent separately. Add the opponent's public stack and recent attack cadence only after the own-board match control works. Compare the models with each additional feature disabled in turn.

## A practical learning program

| Experiment | Keep fixed | Decision |
|---|---|---|
| Field costs | Same actions, forecast, horizon, held-out pressure schedules | Prefer longer life and better worst-quarter survival. Require transfer to a different pressure pattern. |
| Attack weights | Same movement rules, placements, queue visibility and opponent schedule | Score actual match points. A larger attack total alone is insufficient. |
| Learned value after lock | Identical search plus a measured inference cost | Require stronger games at equal time. Also test the pretrained model on the same positions to isolate scoring. |
| Opponent prediction | Same public data on each side | Check forecast calibration by time to next burst. Disable it if confident errors lose more games than it saves. |

The successful experiments here changed only a small number of weights. The [first-move ranker](search.md#learn-which-first-move-to-prefer) had difficulty beating the explicit search. My next learned model would estimate the **position after a lock**, including the chance of surviving the next few turns and expected net attack. Keep collisions, hold, hidden-cell loss, clears and spin credit explicit. Test the learned estimate only where the search needs a leaf value or a hint about which branch to expand first.

Collect alternative legal continuations on near-loss and routine boards. For each, evaluate several compatible tails, paired across alternatives. Include misses, easy states and failed setups to avoid a dataset containing only winners. Split by whole games, opening families and opponent, with seeds and models frozen before the test. Start with a regularized linear baseline. Compare a small incrementally updated network only if its saved search time pays for inference. Give the browser a versioned weight file, a known checksum and a tested hand-evaluation fallback. Report model size, first-load time and strength on slower devices.

Avoid repeated tuning against one rival. Keep a pool with older Z-Spin policies, attackers, diggers, different openings, at least one independently implemented reference, and an opponent never used to choose parameters. Publish the full pairwise table with seated pairs. An average can conceal a cycle in which A beats B, B beats C and C beats A.

## What would justify calling it one of the best?

These are proposed release criteria. They have **not** all been passed.

1. **Correctness.** No unexplained discrepancy on the known rule fixtures, saved failures and a large seeded simulator differential. Run the same states in a real browser with slow inputs and interrupted holds. Include frame stalls, a pause during a soft drop, a reset before a callback and a rise during planning. Every observed discrepancy gets a replay and its own regression test.
2. **Survival.** Include clean endurance, deep dig, irregular bursts and overload. Report the weakest quarter as well as mean capped lifetime, milestone counts and causes of death. Compare with the strongest earlier build on the same new seeds. State the tested horizon whenever reporting a perfect record.
3. **Responsiveness.** Match the declared handling and placement rate on the target devices. Choose a deadline from the remaining movement window. Require zero stale executions and record the fraction that fall back to the safe answer. Measure first usable answer, committed answer, input cost, lock, cold start and p99 frame time.
4. **External strength.** Agree on spawn, kicks, spins, garbage, visible queue, randomizer, hold, chain and speed. Use an independent referee to compare actual replay paths. Run swapped seats with matched seeds and disjoint training data. Match CPU resources, allowed thinking time, reuse and input delays. Report paths rejected, clock misses, games that draw at the cap and the outcome if invalids were adjudicated either way.
5. **Evidence.** Choose the primary opponents and comparison before the run. For example, 1,068 independent paired seeds per matchup give a conservative normal-approximation target of about ±3 percentage points at 95% for bounded seed scores. That planning figure follows from `1.96 × 0.5 / √n`. It ignores multiple comparisons and invalids, which can require more games. Use paired intervals, reserve another batch for replication and demand that a claimed edge survives the prespecified test. Report ties and losses just as prominently.
6. **Reproducibility.** Record commits, build flags, ruleset, machine, browser, worker count, deadlines, seed derivation and the full result table. A reader should be able to replay both a brilliant recovery and an embarrassing loss. Use the [Tetris Bot Protocol](https://github.com/tetris-bot-protocol/tbp-spec/blob/31a589f4d1b53e4ce24c9fcc052865407d849457/text/0000-mvp.md#L47-L100) as a starting interchange format, with explicit extra fields for anything it cannot carry. Validate what reaches each adapter.

One useful milestone would be **a stable bot with genuinely different styles that can keep playing under irregular pressure, wins a fair comparison against the last release and can explain every loss**. Those properties make the next engine measurable, even before it wins a tournament.
