# Z-Spin at f384b59

**Keep the board, movement primitives and game controller. Fix what the planner thinks it sees, what it considers survivable and how it proves a move ran.** The existing solver already understands more placements than its execution path delivers. [Results](results.md) separate the effects.

All locations refer to [AnganSamadder/z-spin at the audited revision](https://github.com/AnganSamadder/z-spin/tree/f384b59830e983bf8e849475981af387430aedcb). Coordinates below start at zero. The bottom is row 39. The right edge is column 9.

## Follow one decision

1. **Game state.** [GameState](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/state/GameState.ts#L62-L106) shuffles each seven-piece bag with Fisher–Yates, pops pieces, and refills the queue. The default is five previews. [GameLogic](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/GameLogic.ts#L21-L55) respects the configured target while filling. The state object also refills to five, so a shorter display does not guarantee the planner only sees that many pieces. Clip the public view explicitly.
2. **The boundary.** [GameScene.update](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/scenes/GameScene.ts#L105-L115) drives WASM when active. [WasmEngine.update](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L734-L821) takes the last 20 rows, replaces each cell with 0 or 1, flattens the array and sends the current pose, one preview, hold, hold availability and preset ID. It loses cell provenance. There is no pending-garbage schedule, combo, back-to-back state or opponent in that request. [Board::from_flat_array](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L3-L39) expands the input into 40 ten-bit rows stored as `u32`, placing the visible rows at 20–39.
3. **Choose a policy.** [TetrisEngine](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/engine.rs#L45-L88) can divert 9-0 into recovery. It remembers one enclosed cell and rechecks that absolute location. Clearing rows can move a buried hole. Remember the reason for recovery, then recompute from the current stack.
4. **Place the current piece.** [SearchEngine::search](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L25-L65) compares playing now with swapping into hold, charging 0.5 for the swap. An empty slot lets it play the next piece. The presence of I in current, next or hold also disables one well penalty. Search stops after this placement. A preview used as a hint or an immediate swap gives no estimate of how the next lock will survive.
5. **Enumerate and score.** [Breadth-first search](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L494-L605) visits anchor, row and rotation with single steps and kick-aware turns, including 180°. It collects grounded poses. [Evaluation](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L704-L754) locks a copy, clears it, scores the resulting field and adjusts for lines, four-line clears, and the net change in holes. [Sorting](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L110-L136) prefers larger landed y on ties. Two trajectories with identical pose but different spin histories look identical here.
6. **Find the buttons.** A [separate weighted path search](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L756-L848) reconstructs the chosen pose. It has an inexpensive horizontal-and-rotation mode and an exact mode with descents. [Extra processing](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L235-L484) modifies the route and appends a hard drop. The game receives a command string. The selected four cells, prediction and real score are absent from this return type.
7. **Execute and score.** [Playback](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L462-L644) uses the game controller, suspending gravity and lock delay during multi-command sequences. Hold triggers replanning on the actual new piece. The nominal move interval and playback delay are both 100 ms. [Physics](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L248-L370) owns lock-out, line removal and scoring. [GameLogic](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/GameLogic.ts#L172-L204) spawns the next piece. Getting a WASM answer in a millisecond says little about visible pieces per second.

## Six faults that change the result

### 1. Defensive can see 36 cavities in a clean field

In a 9-0 stack, build four solid rows of nine cells and leave the right edge open. Their top-to-bottom masks are `[511, 511, 511, 511]`. Heights are measured **from the bottom**. The underlying board is indexed **from the top**. Three feature loops treat a height index as a board index.

| Test | Stock | Reverse the three reads |
|---|---:|---:|
| Clean stack, ordinary hole count | 0 | 0 |
| Same stack, cavity count | 36 | 0 |
| Same stack, cover term before weighting | 45 | 0 |
| Remove one interior cell, cavity count | 36 | 1 |
| One alternating row, transitions | 2 | 10 |
| One row of five adjacent blocks, transitions | 2 | 2 |

The [ordinary height and hole scan](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L164-L220) already works top-down. Correct only the floor-relative reads in [cavities and cover](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L430-L490) and [row transitions](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L693-L713). For example, the first changes from `self.get_cell(x, y)` to `self.get_cell(x, BOARD_HEIGHT - 1 - y)`. The equivalent [Cold Clear feature](https://github.com/MinusKelvin/cold-clear/blob/279edd7c3177ff8077f6a930193397814b281f27/bot/src/evaluation/standard.rs#L394-L446) has a different row convention.

Defensive applies −2 per cavity and −0.1 per squared cavity. The two terms alone subtract **201.6 points** from that clean field. The penalty grows with stack height and can overwhelm the intended incentive to avoid holes. [The feature probe](evidence/features.csv) also shows why fixing the first lookup leaves work for the other two.

### 2. An attractive clear can end the game before scoring

[Rust's lock prediction](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L713-L732) accepts a piece in the logical board and simulates row removal. [The game](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L299-L335) ends the turn as a loss if any occupied piece cell locks above visible row 20, **before** awarding clears. A second, independent loss can occur if the next spawn overlaps after removal.

A compact example uses the visible masks `[0, 767, 767, 1022 × 17]`, I active, S held, O next and hold available. Balanced sends `move_to_right,rotate,hard_drop`. The predicted double leaves an I cell in row 19 on the real lock. The game ends with zero lines. `move_to_left,hard_drop` survives and O spawns. A survival filter must run before comparing scores. Any scalar penalty can eventually be outweighed.

There is also a hold-specific case. With solid column heights `[4,4,4,4,4,4,20,4,4,0]`, S active and I next, Balanced takes empty hold and dies without placing a piece. A no-hold alternative clears a line. [Rust's default spawn](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/pieces.rs#L69-L76) uses x 3 and y 19 for I, y 20 otherwise. [TypeScript's two spawn paths](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L607-L712) use x 4, a queue spawn at y 20 except O at 19, and y 19 for every filled-slot swap. Replanning after hold is too late to rescue a blocked spawn.

### 3. The solver can choose a tuck and then drop above it

From an empty field, arrange J, I, T. Rotate J by 180°, move it fully right and hard drop. The last two masks are now `[896, 512]`. Let Balanced place I.

| Route | Locked anchor | Bottom three rows, top first |
|---|---|---|
| Selected goal | `(6,39,0)` | `.......... / .......### / .....#####` |
| Stock `move_to_right,move_left,hard_drop` | `(6,37,0)` | `.....####. / .......### / .........#` |
| Legal `soft_drop,move_to_right,hard_drop` | `(6,39,0)` | `.......... / .......### / .....#####` |

The [shortcut](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L1099-L1160) can misclassify the tuck. In the mask loop it computes `y + i` where [collision and lock](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L98-L139) use `y + i - 1`. A floor cell goes past the board. Simple path search then accepts x and rotation alone. The post-processing simulation also misses effects of some taps.

The laboratory guard drops the raw simple path's final pose virtually. If the row differs or no path exists, it retries the existing exact solver with descents. It skips the later path edits. This was enough on our corpora. Production should still replay the final sequence, check cells and spin, and reject an unverified fallback. An empty vector can mean “drop now” or “path search failed.” Give those different return values.

### 4. The built-in T-spin triple loses its spin

[GameScene's test position](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/scenes/GameScene.ts#L475-L537) reaches T at `(6,38,1)` using `move_to_right,soft_drop,move_to_left,rotate,hard_drop`. The rotation puts it on the floor. The final drop travels zero cells. [Hard drop](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L248-L270) unconditionally replaces the last action while [spin detection](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L537-L598) requires a final rotation, a T and three occupied or out-of-bounds corners.

| Same board and pose | Display | Score including drop points | Displayed back-to-back count |
|---|---|---:|---:|
| Stock hard drop | TRIPLE | 516 | 0 |
| Direct lock at the grounded pose | T-SPIN TRIPLE | 1,816 | 2 |
| Lab hard drop preserving a zero-distance rotation | T-SPIN TRIPLE | 1,816 | 2 |

The [scorer](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/logic/Physics.ts#L384-L445) starts the first difficult clear at displayed count two and immediately uses the 1.5× multiplier. This explains the 1,800 component. Decide explicitly whether to keep that convention. Preserve a rotation only when the drop travels zero, clear the evidence on actual displacement, and store the final kick if minis will matter. The current detector labels T only and does not distinguish minis. [The regression tests](scripts/witnesses.cjs) check lock geometry separately from score.

### 5. Two callbacks can act on different pieces

In the headless replay, Defensive, clean seed 203, turn 76 holds into S, replans, encounters a movement disagreement, locks S and attempts a second lock in the same turn. [The inner executor](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L1026-L1037) can start a replacement plan and return to a caller that [schedules another callback](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L611-L644). The [captured requests](evidence/replan.jsonl) include a decision for the following Z. That is an execution failure in the controlled callback order. Browser incidence is unknown.

A plan should have a generation ID, piece serial and board revision. Every callback must check all three. Replanning or locking ends the old generation. A piece letter cannot be the serial because successive bags can deliver the same type twice.

### 6. Strategy and debugging labels are unreliable

- [The UI](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmLoader.ts#L123-L134) maps Cheese to 4. [Rust](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L4-L13) maps 4 to NineZeroRecovery and 5 to Cheese. All 47 configured fields match in this revision. Their trajectories match too. Fix the mapping before allowing these weights to evolve independently.
- [The bot panel](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/BotController.ts#L73-L110) estimates clears by subtracting full-row counts after the rows have already disappeared. The returned lock result contains the real number. [Decision metadata](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L783-L807) starts with a score of zero. The debug explanation includes only part of the evaluator. Show Rust's contributions and the game's observed lock side by side.
- [The production sequence call](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/engine.rs#L219-L240) forces verbose search despite [configuration at activation](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/modules/wasm/WasmEngine.ts#L351-L360). A muted console still pays for string formatting and calls across the WASM boundary. The [browser benchmark](scripts/browser.py) compares this to honoring the existing flag.

## Which settings actually influence style

These are selected values from the [extracted weights](evidence/weights.csv). The [checked-in strategy guide](../../tetris/STRATEGIES.md) describes several earlier values. Use the live [preset constructors](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L88-L423) when judging a change.

| Term | Balanced | Aggressive | Defensive | 9-0 | Cheese / recovery |
|---|---:|---:|---:|---:|---:|
| Aggregate height | −0.51 | −0.30 | −0.80 | −0.62 | −0.40 |
| Bumpiness | −0.18 | −0.12 | −0.50 | −0.05 | −1.00 |
| Ordinary holes | −0.36 | −0.28 | −0.60 | −1.20 | −0.80 |
| New-hole penalty | 0 | 0 | 5 | 50 | 15 |
| Cavity | −0.5 | −0.3 | −2 | 0 | −0.5 |
| Reward per cleared line | 0.76 | 0.5 | 1.2 | 0.5 | 2 |
| Four-line bonus | 0 | 0 | 0 | 40 | 0 |
| Per-line penalty on smaller clears | 0 | 0 | 0 | 10 | −1 |

The search subtracts the last row, so Cheese receives an extra point per line on small clears. The configured `clear1…4` and spin-specific fields have no consumer in the [live scoring path](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/search.rs#L704-L754). An Aggressive T-spin double value of 4 cannot encourage a setup on its own.

The [9-0 shaping code](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/evaluation.rs#L629-L688) rewards nearly complete rows anywhere, even when separated. A playable four-line well needs contiguous rows above its floor. Its “without I” penalty multiplies the **height of the right column**. An empty ten-deep well and a flat empty board both contribute zero. The left-nine range enters twice through linear and squared terms. [Dependency penalties](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L228-L293) already measure restricted wells. Consolidate overlapping incentives and check them on matched silhouettes.

[Cheese's height penalties](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L295-L354) assume ten garbage rows even after nine have been removed. The “non-I” calculation receives no piece identity. [Enclosure detection](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L45-L78) treats row 39 as the open top, while the actual floor is row 39. The two existing Rust tests can pass without catching this. Add floor, ceiling, asymmetric and line-shift fixtures before adjusting more weights.

## Launching a clean checkout

The documented build produced the bundle and WASM. [The server](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/server.js#L20-L35) expects `dist/index.html`. [Rollup](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/rollup.config.mjs#L5-L19) writes the bundle. The audited commit supplies no HTML entry point. On a clean archive `GET /` and `GET /index.html` returned 404, while `/bundle.js` and both WASM files returned 200.

A [temporary host page](scripts/boot.py) with `game-container`, `wasmToggleBtn`, `wasmDebugBtn`, `debugModeBtn`, `debugPanelRoot` and a module script for `/bundle.js` restored a 720×690 canvas and functioning WASM and debug toggles in headless Chrome. I repeated the launch three times in fresh Chrome profiles. The production bundle reported 40 hard drops in each run with real animation frames, the button switched back to JS and no page errors were recorded. [Launch log](evidence/boot.txt). The check observes console events and controls. It does not verify every intermediate board. The permanent fix can be a tracked host page copied during build, with an entry-point smoke test. Preserve any richer ignored local page before installing it.
