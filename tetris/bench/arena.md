# Z-Spin opponent benchmark

Run from `tetris` with Node 24, the project dependencies and the matching WASM build. The default matchup is an internal control between Tempo and Survival. Only external matchups need an installed opponent.

```sh
npm run build:wasm
node --test bench/arena.test.cjs
node bench/arena.cjs --help
node bench/arena.cjs --seed 332003 --quality fast --width 8 --depth 3 --limit 120
```

## External runs

Set an environment variable to the path of a trusted executable or an isolated launcher. The arena passes no command-line arguments. See the [pinned builds and launcher instructions](../../docs/research/methods.md#rebuilding-external-comparisons). Sold uses the project's [snapshot shim](../../docs/research/scripts/sold.mjs) and a matching external S2 source tree and WASM build.

| Opponent | Executable variable | Default opponent setting with fixed local search |
| --- | --- | --- |
| `CC1` | `ZSPIN_CC1` | Original Cold Clear, 8 ms delay, one Rayon thread |
| `CC2` | `ZSPIN_CC2` | Cold Clear 2, 8 ms delay |
| `Lemon` | `ZSPIN_LEMON` | Lemon Tea 2, 50 ms delay |
| `Sold` | `ZSPIN_SOLD` | Sold Slear, 2,048 selections |

For example, after setting the matching paths, use a new output file for each run.

```sh
node bench/arena.cjs --opponent CC1 --seed 332011 --games 2 --limit 160 \
  --quality quick --reuse --opponent-ms 8 --trace > cc1.jsonl 2> cc1.trace.jsonl
node bench/arena.cjs --opponent CC2 --seed 332016 --limit 120 --budget 8 > cc2.jsonl
node bench/arena.cjs --opponent Lemon --seed 332017 --limit 110 --quality quick \
  --opponent-ms 50 > lemon.jsonl
node bench/arena.cjs --opponent Sold --seed 332018 --limit 160 --quality quick \
  --selections 256 > sold.jsonl
```

Each seed plays twice, with the competitors exchanging sides. Each game starts with fresh boards and search state. The arena launches a new process for each external opponent game. Both seats draw from independent copies of the same seeded piece stream. The right seat uses a different hole stream. Use `--single` for a one-sided probe.

## Clocks and information

- `--budget 0` uses deterministic WASM search bounds. Choose `--quality fast|quick|strong|max` (default `strong`) and optionally override `--width 1..128` or `--depth 1..6`. A nonzero budget sets a soft deadline in milliseconds, up to 500. The planner can finish a layer early or overrun while completing work. The measurements include warm-up.
- For native engines, `--opponent-ms` sets the wait between publishing the position and requesting an answer. It defaults to a nonzero local budget when given. Both sides can use the same nominal time and still spend different amounts of CPU time. A local opponent uses this option as its own WASM deadline. Sold accepts `--selections 256|512|2048` and has no timed delay.
- Native engines get a fresh position each turn by default. The arena sends `stop` after the reply and before running Z-Spin. With `--reuse`, the engine may keep searching while Z-Spin works. The arena advances the chosen move and reveals one new piece, or two after using empty hold. It resets the field after a garbage rise or an incidental local spin. The pinned CC2 driver fails to increment combo, so a clear also triggers a fresh CC2 snapshot. Sold gets a new snapshot every turn and may reuse its own tree within a game.
- Each side sees its field, hold, active piece, five previews, unordered remaining bag, combo and B2B. The protocol omits pending garbage. External games hide that count from local search by default. `--meter` gives only Z-Spin the count in an external match. Both internal seats always see it. No search receives the seed, future holes, private bag order or opposing board.

## Adjudication and output

The game proves and executes both placements through real controls. A requested T-spin must reach a three-corner slot with a grounded final rotation and zero subsequent descent. It earns attack only if it clears a line. An ordinary route can earn that credit too. Lemon offers multiple labels for identical cells. Sold's non-T spin labels retain the selected cells and hold bit and earn no spin credit. The arena never substitutes a different external landing.

Both players lock before attacks cross. `attack` counts generated rows. Each attack cancels older waiting rows first. A clear blocks the remaining rise, and otherwise at most six rows rise. The final capped turn still exchanges attacks and skips the rise. Simultaneous deaths and two live boards at the cap draw. Each turn checks attack, receipt, garbage and occupied-cell conservation.

Stdout has one JSON object per game. `winner` is a seat, `draw` or `invalid`. `outcome` is from the requested profile's perspective. Group by seed and use only complete valid pairs for paired scores. Report invalids separately. A fault preserves its phase or turn and the available position and response. An invalid game does not interrupt later games. Exit status 1 flags any invalid case and 2 flags command errors.

`--trace` writes JSON Lines to stderr with referee observations (including pending rows), proposals, local search settings, controls and lock events. The digest follows `bench/play.cjs`. Save the trace to replay decisions from time-sensitive or randomized engines. Seeds alone cannot reproduce those choices.

`searchMs`, `routeMs` and `playbackMs` summarize measured wall times. External search includes communication and the requested delay. `protocol` reports cumulative actual delay, reply time and the interval available for background search with reuse. The background interval includes the wait from the last reply to the final stop request. CPU time requires a separate measurement. Node counts are engine-specific. Sold’s `spent` includes `recycled` selections. Their difference is `newSelections`. `elapsedMs` covers the whole case including startup and cleanup. `--timeout-ms` defaults to 120,000 per game, with at most five seconds per protocol reply or shutdown. The arena checks synchronous WASM work at decision boundaries. On Linux the arena terminates the opponent process group on failure or interruption.

## Watch the actual moves

Add `--trace` to the arena command and keep the two output streams separate. The following example runs without an external opponent.

```sh
node bench/arena.cjs --seed 46 --quality fast --limit 48 --trace \
  > run.jsonl 2> turns.jsonl
node bench/replay.cjs run.jsonl --trace turns.jsonl
node bench/replay.cjs run.jsonl --trace turns.jsonl --seed 46 --seat left \
  --save duel.zspin --pps 5
```

Open the resulting file with **Replays → Open replay file**. The seat selects the side Z-Spin played. The two boards advance together at the requested speed, four pieces per second by default. These timestamps illustrate the inputs. The benchmark itself applies both placements once per round. Step forward to see the full attack exchange or take over the left board to try a different line. The replay keeps the benchmark's round limit, including its final-turn rise rule. Taking over uses your current in-game opponent.

The verifier checks the route against [the reference grid](../test/oracle/reference.cjs), recomputes score and attacks, reconstructs the bag from the revealed pieces, and compares both final states and both digests. For a native opponent it also computes the requested cells using a separate rotation-center calculation. With fixed local work it compares candidates again. With a timer it checks the inputs in the trace. Missing or changed turns fail verification. Invalid games remain in the report and cannot be exported as completed matches.

## Timed native comparisons

On Linux, [timed.cjs](timed.cjs) adds a native clock, fresh process per seat and an auditable result archive. It needs Python 3, Bash, Bubblewrap, taskset, the build used above and a matching CC1, CC2 or Lemon executable. The sandbox uses the host's `/usr` layout. Set `ZSPIN_NATIVE` to the compiled executable itself. Use a different results directory per opponent and clock setting.

```sh
export ZSPIN_NATIVE="$HOME/builds/cold-clear-2/target/release/cold-clear-2"
taskset -c 17 node bench/timed.cjs study-cc2 --opponent CC2 \
  --seed 264101 --games 12 --limit 350 --budget 2 --delay-us 1650
node bench/timed.cjs study-cc2/games.jsonl.gz
node bench/replay.cjs study-cc2/games.jsonl.gz --seed 264101 --seat left \
  --save opener.zspin
```

The first command writes a schedule and hashes before starting. It plays both sides of each seed, alternates the initial seating and saves every attempt. Restarting a completed or paused batch checks the schedule and the hashes of existing evidence. A trace without a finished result stops the run for inspection. Keep interrupted attempts separate and report them. The per-game raw traces contain a record of each engine response and the full public starts sent over the protocol. The compressed summary keeps both players' inputs for every valid game. Running the scorer on that archive needs only Node.

The [relay](timing/gate.py) waits for the arena's request before releasing a position. It sends the native engine a suggestion request after the specified microseconds, then sends stop and rules again. It waits for ready before returning the answer to the arena. Both programs run on the same logical CPU. Neither receives the waiting garbage count. There is no reuse between requests. External proposals must pass the same movement checks as in the ordinary arena.

Two clock checks apply to sums over complete paired seeds.

- Native process CPU, measured from execution to exit inside the sandbox, divided by Node process CPU measured around the local solver must fall between 0.90 and 1.10.
- Time from publishing the native position through its answer, divided by local search time, must fall between 0.85 and 1.15.

These checks concern average decision cost. They cannot equate every turn, count equivalent operations, remove scheduler noise or equalize a cold start. Native CPU includes startup and shutdown. The local measure includes V8 work during the search and excludes Node startup, the referee and input verification. The report also gives thread CPU, host startup, stop overhead and the number of replies exceeding the nominal local limit on either side. A soft deadline allows a bounded batch to finish. A native delay only determines when to ask the bot for its answer.

The primary point estimate uses complete valid pairs. Each seed earns the mean of its two results with wins worth one and draws worth half. The interval uses 10,000 bootstrap samples of whole seed pairs. The two bounds use **all** scheduled games and assign every invalid result zero or one respectively. Report faults, caps, simultaneous deaths and the clock checks with the score. The [protocol pilot](../../docs/validation/arena/README.md) documents the first measurements.

### Measure a fixed number of selections

Sold Slear runs its own WebAssembly search inside a fresh Node process for each game. Set `ZSPIN_S2_SOURCE` to the root of the [pinned source tree](../../docs/research/methods.md#rebuilding-external-comparisons) and `ZSPIN_S2_WASM` to its compiled, import-free module. The clock supplies the [adapter](../../docs/research/scripts/sold.mjs). It uses the same Node executable as the referee and needs no separate launcher.

```sh
taskset -c 17 node bench/timed.cjs study-sold --opponent Sold --selections 2048 \
  --seed 283101 --games 4 --limit 350 --width 80 --budget 4
node bench/timed.cjs study-sold/games.jsonl.gz
node bench/replay.cjs study-sold/games.jsonl.gz --seed 283101 --seat left \
  --trace study-sold/283101-left.trace.jsonl --wire study-sold/283101-left.wire.jsonl
```

The schedule binds the Node binary, source files under `src-js`, adapter, runner and both WASM files to their hashes. Each request carries a complete public position and its turn number. The same session can reuse older work when the opponent allows it. The report separates requested work, recycled selections and new selections across valid pairs. Use `--selections 256`, `512` or `2048`. Only 2,048 uses the full default budget. Both `--retained` and `--delay-us` are inapplicable here.

The report keeps its `native*` fields for the opponent. CPU includes starting Node, compiling the module, processing positions and shutting down. Reply time includes snapshot conversion and communication. Compare the measured costs before interpreting a score. A fixed number of selections can take many times the local deadline.

### Keep earlier search work

`--retained` is a separate clock for CC1 and CC2. It lets both engines keep useful work from earlier turns in the same game. It pauses the native process between decisions. Use it to separate a retained search from free thinking time while the other player moves. The short request delays here came from calibration on one host. Check both aggregate clock ratios again on yours.

```sh
taskset -c 17 node bench/timed.cjs retained-cc2 --opponent CC2 --retained \
  --seed 264201 --games 24 --limit 350 --budget 2 --delay-us 1600
node bench/replay.cjs retained-cc2/games.jsonl.gz
```

A [small referee](timing/retained.py) in the isolated process waits for the native engine to stop before releasing its reply. The next turn resumes the same engine with the actual play and newly public pieces. An empty hold can expose two draws. A change outside the opponent's model, such as a garbage rise, requires a new position. CC2 sometimes returned an empty reply if it spent the delay tearing down its previous search. On reset it now acknowledges a stop before receiving the next board. The reset counts toward its decision time. The logs split out delay, response, reset, stop and paused time. The native CPU total includes startup and shutdown. Each seating starts fresh.

### Compare two Z-Spin builds

Save a copy of the earlier `wasm/z_spin_engine_bg.wasm` before rebuilding. The current JS binding must support both binaries. Only use your own trusted engine builds. This comparison holds the host, visible previews, style and quality fixed. It disables deadlines and cross-turn reuse. Both sides act on every seed, then swap seats. The report resamples complete seed pairs.

```sh
node bench/selfplay.cjs --control previous.wasm --seed 265001 --games 16 \
  --quality strong --limit 350 > pairs.jsonl
node bench/selfplay.cjs pairs.jsonl
```

To compare two search widths, add `--new-width 32 --old-width 48`. Each option takes an integer from 1 through 128. Omit it for the default width of the chosen quality. The width follows the engine when the seats swap. Compare total evaluations as well as points. Neither width nor evaluation count measures elapsed time.

Use `--mode rush --pace 5` for a fixed-frame Live duel with two independent clocks. In turn-based Duel, `--hide-meter` withholds pending rows from both searches to approximate the external protocol. The host still applies the real rows and verifies each lock. In that condition a hidden rise can end the game. The verifier cannot veto a move using information its planner never saw. Multiple JSONL files or gzip archives can be summarized together if settings and binaries match and seeds form one contiguous range.

For a paired change in score, use `node bench/change.cjs before.jsonl.gz after.jsonl.gz`. Compare two self-play archives with a different meter setting or two timed archives against the same opponent, clock and seat schedule with different local binaries. The command checks each archive, pairs by seed and resamples four games as a group. The default comparison requires equal search widths. For a timed comparison where the local engines spend their budgets differently, pass `--allow-width`. The output reports both widths. Each arm must still use the same width throughout.

`change` and `interval95` cover seeds where all four games succeeded. The `allSeeds` result includes every seed and gives a failed game half a point. The sensitivity bounds assign all failed games to the worst and best possible outcomes for the change. Choose the main measure before the run.

Recheck the two cost ratios separately with `node bench/timed.cjs archive.jsonl.gz`. Its top-level timing uses complete seat pairs. `allSeeds.validGameTiming` includes every successful game, even when the other seat failed. Invalid games may contain only a partial request or no usable clock. Their points can count in the sensitivity calculation, but they supply no timing data. The [Versus study](../../docs/validation/versus/README.md) and [timed comparisons](../../docs/validation/arena/README.md) include sample data.
