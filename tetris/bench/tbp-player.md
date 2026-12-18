# Play Z-Spin from an offline arena

From `tetris` with Node 24, the existing development dependencies and the shipped
WASM in place, launch `node bench/tbp-player.cjs`. A local referee can also spawn
the executable directly. No server, build step, saved game or account is involved.

The default is Tempo, strong, five previews, width 48, depth 6 and deterministic
work per request. Use `--profile Tempo|Survival`, `--quality fast|quick|strong|max`,
`--previews 0..5`, `--width 1..128`, `--depth 1..6` or `--budget 0..500`. A positive
budget gives the planner a soft limit in milliseconds. It excludes startup,
validation and I/O and can change the answer. There is no pondering or tree reuse.

## Optional intetrigence rules

Run `node bench/tbp-player.cjs --rules intetrigence` for the offline
[intetrigence S2 referee](https://github.com/seipass/intetrigence/tree/9facacb487e9837e8020e9c5175b10c78b1ffd03).
Pass `--tbp-args --rules,intetrigence --tbp-visible-rows 40 --tbp-supports-180 true`
to its arena when using the executable directly. The flag changes only this
player. The standard TBP handshake cannot negotiate kick tables or spin rules.

Z-Spin still ranks targets with its own planner. The player checks each cell
set from the referee's spawn using SRS+ and direct half turns. For I it also
tries standard SRS separately, preferring SRS+ on shared cells. It reports the
strongest reachable spin per cell set, including immobility minis. A `play`
must match both a reachable cell set and its adjudicated label.

If the stack extends into the buffer, the planner ranks the upper 16 rows
of the stack with four rows of headroom. This can hide deep wells from the
ranking. The player lifts those targets back and tests routes, clears and
the next known spawn on the real 40-row board. With fixed work, an empty
filtered beam can get a depth-one retry. If no planner choice survives, the
player considers all reachable locks, preferring a legal next spawn, then
clears and low locks.

Hidden locks can clear lines. Normal spawns start with their lowest block
in row 21. A clear allows a blocked next piece to spawn higher. A hold gets
no such raise. An ordinary clear breaks back-to-back unless it empties the
board. The host handles attacks, garbage and timing. This mode uses only
public messages and does not turn the planner into an S2 scoring engine.

## Conversation

Follow the pinned [TBP MVP](https://github.com/tetris-bot-protocol/tbp-spec/blob/31a589f4d1b53e4ce24c9fcc052865407d849457/text/0000-mvp.md)
and optional [randomizer extension](https://github.com/tetris-bot-protocol/tbp-spec/blob/31a589f4d1b53e4ce24c9fcc052865407d849457/text/0001-randomizer.md).
Each line on stdin and stdout is one JSON object. Diagnostics and help go to stderr.

1. Read `info`, send `{"type":"rules"}` and wait for `ready`. The player also
   accepts `randomizer` set to `seven_bag` or `unknown`. It rejects `uniform` and
   `general_bag` with `unsupported_rules`. Local guard fields, if present, must
   agree with width 10, height 40, `hold: true` and `allow_180: true`. The width
   and height keys also accept the `board_` prefix. MVP itself leaves rules open.
   Unknown messages and fields are ignored.
2. Send `start` with `board`, `queue` (active first), `hold`, `combo` (consecutive
   clears) and boolean `back_to_back`. A seven-bag snapshot may include
   `randomizer: {"type":"seven_bag","bag_state":["I","T"]}`. This nonempty set
   is what remains **after the entire queue**. Every `new_piece` consumes a
   member, refilling at the boundary. Missing or unfamiliar randomizers give
   no bag forecast. The solver sees only the capped prefix and no bag hint if
   the queue exceeds that cap or only the active piece is visible. No seed,
   pending garbage, opponent information or generated previews enter the search.
3. Send `suggest` and wait for one `suggestion`. Try `moves` in order. Each
   default candidate has a shipping WASM target and a route verified by Z-Spin physics.
   If every route uses a half turn, a fixed search deeper than one can append
   one proved alternative from a depth-one search. An empty list forfeits.
4. Echo the **actual** choice in `play.move`. Each play is proved again. A
   change of piece type implies hold. Empty hold consumes two queue entries,
   filled hold or no swap consumes one. Same-type swaps are ambiguous and
   disabled. Send one `new_piece` per reveal before or after `play`. An empty
   queue needs another reveal. Send a fresh `start` after garbage rises or
   any other external change. A start replaces the state even without `stop`.
5. Send `stop` between games and `quit` to exit. A state change cancels pending
   suggestions, so ask again after an update. A running WASM call can finish
   before exit. EOF drains the last request. An invalid position, draw or
   unprovable play leaves the player returning empty moves until a new start.

## Default rule boundaries

- The board has 40 bottom-first rows of 10 cells (`null`, a piece letter or
  `G`). The top 20 must be empty. Full rows are invalid. Consecutive one-hole
  rows of nine `G` cells from the floor count as garbage. Everything else
  occupied is solid. Referees using `G` for all blocks lose that distinction.
- Coordinates use the true SRS mino, left column and floor zero. Normal spawns
  are north at (4,19). A filled hold spawns a non-O one row higher. Z-Spin
  uses SRS quarter turns and its own direct half turns. A blocked spawn loses,
  as does any lock above the visible field before line removal.
- A T needs a last rotation, three occupied corners and zero drop distance.
  Two occupied front corners or the fifth quarter-turn kick give `full`,
  otherwise `mini`. Zero-line rotations can be labeled. For play and scoring,
  Z-Spin has one T-spin class and pays only on clears. A proved route can
  earn incidental credit. All-spin, other kick tables, pressure, scoring and
  top-out rules can produce different results under another referee.

Run `node --test bench/tbp-player.test.cjs` for protocol and placement cases.
Run `node bench/tbp-check.cjs` for four seeded duels through one child process.
It executes the first choice and checks all offered routes on the reference
grid. That grid derives quarter turns independently and shares the game's
half-turn tables. These checks establish local execution, with no guarantee
that another referee will accept a particular move.

Run `node --test bench/tbp-intetrigence.test.cjs` for the opt-in rules.
