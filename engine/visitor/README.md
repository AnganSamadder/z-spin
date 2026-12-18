# Play a position on the visiting field

This is the Z-Spin player for an independent set of battle rules. Run **visitor** for a move, or **inspect** to see which options the player considered. The game in the other directory still uses the familiar Z-Spin field, its kick rules and all its play styles.

If you have the offline kit, open **Turning points.html** to try the same analysis without compiling anything. The field is interactive. Make a choice before revealing the recommendation. The example below starts from the empty field and prints the chosen landing and its actual inputs.

## Try it

Run these commands from the directory containing this file. Keep the neighboring engine/src/shapes.rs file. Both players share those original shape definitions.

```bash
cargo build --release --locked
target/release/visitor --help
target/release/visitor @strong --keys < example.txt
target/release/inspect @strong < example.txt
```

The Rust crate has no external dependencies. To run the whole test script, use the Rust WebAssembly target wasm32-unknown-unknown, rustfmt, Clippy and a recent Node. It also checks the native release player, the optional clock interface and the JavaScript client.

```bash
bash test.sh
node examples/try.mjs
```

The four presets use the same rules. The primary measurements use Strong. Larger search widths can cost considerably more time. A wider search has no guarantee of a better decision.

| Setting | Main width | Continuation width |
| --- | ---: | ---: |
| @quick | 96 | 21 |
| @lean | 352 | 76 |
| @strong | 384 | 83 |
| @max | 512 | 111 |

The native player reads one line at a time. Send the word `reset` on its own line between games. With `--keys`, a successful reply has the 23 numbers below, two timers and the actual keys through hard drop. A request that has no legal reply produces only the two timers. A reset produces an empty array. The first timer uses the thread CPU figure from Linux schedstat when available, otherwise zero. The second timer measures elapsed microseconds. Both are in microseconds. The instrumented tournament harness replaces the first clock on both sides with a finer per-thread counter.

`--budget-us=8000` asks the search to stop at a complete decision within roughly eight milliseconds. Optionally add `--adaptive` to size later searches using the recent rate. This is a cooperative deadline. Completing and proving a move can take longer. The comparison with a bank on each side is a separate benchmark harness.

## Public position

Send 57 whitespace-separated decimal integers in the following order. The numbers in the table are zero-based offsets. The x coordinate increases to the right. The floor is at y = 0. Piece IDs 0 through 6 represent I, O, T, S, Z, J and L, in that order.

| Offset | Value |
| --- | --- |
| 0–39 | Forty row masks, bottom first. Bit 0 is the left cell. A filled row must already have been cleared. |
| 40 | Number of garbage rows at the bottom. Each has exactly nine filled cells. |
| 41 | Held piece, or 7 for empty. |
| 42 | 1 when hold is allowed, 0 when it is locked. |
| 43, 44 | Difficult clear chain and clear streak. Zero means inactive. For an active chain these are one higher than the raw referee counters. |
| 45–47 | Incoming rows grouped by earliest rise. Ready now, due one lock later, due two locks later. All three are cancelable. |
| 48 | Outgoing rows counted by the opener rule. |
| 49–54 | Active piece followed by the five visible previews. |
| 55 | Bit mask of pieces remaining in the public bag after the previews. The next fresh bag uses 127. |
| 56 | Pieces already locked, 0 through 1,535. The standard study stopped at 350. |

No seed, opponent evaluation, future piece or incoming gap is passed to this player. The public field must represent the beginning of a turn. The input checks bounds and row shapes. The referee remains responsible for constructing a reachable state.

| Reply offset | Value |
| --- | --- |
| 0–3 | Piece, whether to hold, spin (0 none, 1 mini, 2 full), lines cleared |
| 4–8 | Attack, outgoing, canceled, risen and surge |
| 9–11 | Updated opener total, difficult clear chain and clear streak |
| 12–14 | Depth, internal evaluation, nodes |
| 15–22 | Four x,y cell pairs before clearing |
| 23–24 | Native timer fields. These are absent from the WebAssembly reply. |

Key numbers 0 through 9 mean hold, left, right, left wall, right wall, clockwise, counterclockwise, half-turn, sonic drop and hard drop. A sonic drop descends without locking. The key path proves the footprint and spin in this ruleset. Score units are internal and have no interpretation as win probability.

## Use from JavaScript

`examples/try.mjs` loads a fresh instance. `play(row)` returns an Int32Array with keys directly after the first 23 elements. `review(row)` returns the choices as named fields and lists which ones the search selected for attack, cancellation and keeping the field low. These roles can overlap. A well-formed request with no legal move returns null. An array with missing entries throws. Use `reset()` between matches. Each player owns its own scratch, so make a separate instance for the other seat.

A release build with `--features clock` accepts a monotonic timer supplied by the client. Only that build accepts `play(row, milliseconds)`. In a browser, run the synchronous calculation in a worker to keep input and drawing responsive.

## Why it plays differently here

The referee allows some blocked hold entries to drop into play. That can force an automatic swap on the next turn. The forecast checks whether a regular spawn fits and carries the resulting hold permissions forward. The pressure model accounts for delayed packets, cancellation, streaks and a broken charge. The move generator checks legal rotations and the last spin-producing turn. After searching placements, a separate path search recovers the actual inputs.

The event model is built for four pieces per second, five previews and the [pinned referee](https://github.com/cosmiolotl/otto/tree/74852b4d9dbc279728882735dfe1a2140738d904). A change of pace or rules can change which packet rises first. The research results apply to these conditions. The comparison player and its neural weights are external to Z-Spin.
