# How to check the research

All game experiments use [Z-Spin f384b59](https://github.com/AnganSamadder/z-spin/tree/f384b59830e983bf8e849475981af387430aedcb) as the host. The historical comparison replaces the Rust engine alone. All prototype changes are confined to scratch copies or the lab's in-memory module loader. Nothing here is loaded by the game.

## Check the numbers without compiling

From the repository root, run this with Python 3.11 or later and assertions enabled. The verifier uses the standard library. On Linux, the first command after defining the path also checks the full file inventory against its hashes.

```bash
R="$PWD/docs/research"
(cd "$R" && sha256sum -c SHA256SUMS)
python3 -B "$R/scripts/evidence.py"
python3 -B "$R/scripts/auxiliary.py"
python3 -B "$R/scripts/independent.py"
```

[The main verifier](scripts/evidence.py) reads the two compressed CSVs, validates game counts, seed ranges, queue consistency, lock accounting and match results, then recalculates the summary and interval tables and checks them against the archived versions. It does not start a match. To generate new tables from the same inputs, pass `--new` and an unused directory. Small standalone probes and browser timings are separate from the game totals. A [second calculation in SQLite](scripts/independent.py) independently groups the same records, checks the principal outcome fields and pairing logic, and counts the locks and invalid matches. It does not recompute bootstrap intervals.

| File | Unit and use |
|---|---|
| [trials.csv.gz](evidence/trials.csv.gz) | One isolated game. Identify by phase, variant, profile, scenario and seed. |
| [summary.csv](evidence/summary.csv) | One such group across seeds. Read `complete` with `games` and `cap`. |
| [paired.csv](evidence/paired.csv) | Per-seed differences. `higher` and `lower` compare the named quantity, so fewer mismatches is better. |
| [history.csv](evidence/history.csv) | Earlier Rust snapshots under the same host. Deltas compare adjacent snapshots. |
| [styles.csv](evidence/styles.csv) | Per-seed changes in completion, percentage of decisions in recovery and style output. |
| [interaction.csv](evidence/interaction.csv) | Change in the effect of prediction with fitted versus default weights. |
| [endurance.csv](evidence/endurance.csv) | Fraction still alive at checkpoints during the long tests. |
| [matches.csv.gz](evidence/matches.csv.gz) | One game between two players. Columns are aligned to A and B even when they exchanged seats. |
| [versus.csv](evidence/versus.csv) | One match series. Win counts include individual adjudicated games. Point estimates use complete seed pairs. |
| [factorial.csv](evidence/factorial.csv) | Changes in point share attributable to each group of trained weights and their interactions, on the tested opponent |
| [match-deltas.csv](evidence/match-deltas.csv) | Difference in point share using only seeds with both sides adjudicated under both settings. |

Blank fields indicate that the run did not record the statistic or that it does not apply. Earlier runs lack some later counters. The absence of a counter is not evidence that its event never happens. Rates use fractions from 0 to 1. Time columns are milliseconds.

## Run a game from the archive

These Bash commands build a clean copy and keep generated files away from the working game. Use Node 24, npm, Rust with `wasm32-unknown-unknown` installed, `wasm-pack` and Python. The study ran on Linux x86-64 with Node 24.19.0, npm 11.17.0, Rust 1.100.1, wasm-pack 0.15.1 and Python 3.14.10. The external builds used their own manifests. On the clean archive, the production bundle, TypeScript check and two Rust unit tests passed. ESLint returned no errors and one existing `prefer-const` warning for `cornerDetails` in [Physics.ts](../../tetris/src/modules/logic/Physics.ts). The lab variants can produce extra unused-code warnings when they bypass a stock helper. No warning was suppressed.

```bash
set -eu
R="$PWD/docs/research"
WORK="$(mktemp -d)"
export ZSPIN_ROOT="$WORK/game"
B="$WORK/builds"
mkdir "$ZSPIN_ROOT"
git archive f384b59830e983bf8e849475981af387430aedcb engine tetris | tar -x -C "$ZSPIN_ROOT"
(
  cd "$ZSPIN_ROOT/tetris"
  npm ci
  npm run build
  ./node_modules/.bin/tsc --noEmit
  npm run lint
)
(cd "$ZSPIN_ROOT/engine" && cargo test --locked)
for variant in stock cavity rows guard rows-guard quiet beam rapid
do
  python3 -B "$R/scripts/variant.py" "$variant" "$B"
done

python3 -B "$R/scripts/repeat.py" "$B" confirmation main Defensive dig10 --count 3
python3 -B "$R/scripts/repeat.py" "$B" confirmation cavity Defensive dig10 --count 3
python3 -B "$R/scripts/repeat.py" "$B" extension transfer-both Survival irregular
python3 -B "$R/scripts/repeat.py" "$B" voting Vote-Tempo-w48d6
```

[Repeat](scripts/repeat.py) compares the decision digest and non-timing fields against the archived rows. It defaults to one seed per selected case and the compact generator for experimental policies. Use `--original` to rerun a solo case with the ordinary generator. Use `--seed` to start at a particular seed. Omitting the case after a phase samples all local cases in that phase, skipping external references and optional historical builds. The external comparisons involve separately compiled engines. Their timing and search choices can vary.

For an individual trace, the CLI takes the profile, scenario, first seed, count and cap. Experimental profiles then take width, depth and generation mode. The first two examples use stock WASM. The third supplies a guarded build.

```bash
node "$R/scripts/replay.cjs" Balanced clean 101 1 3 trace
node "$R/scripts/witnesses.cjs" stock
ZSPIN_WASM="$B/guard/wasm" node "$R/scripts/witnesses.cjs" guard
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/beam.cjs" Survival dig16 101 1 150 6 3 fast trace
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/matches.cjs" check
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/differential.cjs"
node "$R/scripts/checkmoves.cjs" "$B"
python3 -B "$R/scripts/compare.py" "$B"
```

For larger runs, [batch.py](scripts/batch.py) writes one JSON Lines file per profile and scenario. It validates outputs before renaming a temporary file. Use a new destination per variant. For example, to repeat the four comparison arms, start with no other `ZSPIN_*` overrides than `ZSPIN_ROOT`.

```bash
for label in control fitted predict both
do
  unset ZSPIN_WEIGHTS ZSPIN_TAIL
  case "$label" in fitted|both) export ZSPIN_WEIGHTS="$(cat "$R/evidence/chosen.json")" ;; esac
  case "$label" in predict|both) export ZSPIN_TAIL=bag ;; esac
  ZSPIN_WASM="$B/rapid/wasm" python3 -B "$R/scripts/batch.py" "$WORK/$label" \
    --profiles Survival --scenarios irregular --width 24 --depth 6 \
    --start 51001 --count 256 --limit 1000 --workers 1
done
unset ZSPIN_WEIGHTS ZSPIN_TAIL
```

## What the harness tests

[replay.cjs](scripts/replay.cjs) transpiles the pinned TypeScript modules in Node. It uses the actual scene update, WASM controller and physics. It replaces Phaser rendering, the DOM and timers. Each turn advances the scene by 101 simulated milliseconds and drains callbacks in insertion order. A limit on replans and callbacks catches loops. The harness rejects a second lock on the same turn. A production frame can interleave timers, gravity and user actions differently.

The stock module chooses the plan. The experimental and external adapters provide a landing through the same playback interface. The [route finder](scripts/cc2.cjs) starts at the local pose or a real hold spawn. It checks rotations through TypeScript physics. It can use single-cell motion, movement to a wall, descent to the floor and hard drop. For a requested spin, the last rotation must reach the resting pose with zero additional descent. After a hold it continues the intended plan when the controller asks again.

The stock search logs separate winners for current and hold. The host asks again after a hold, so the comparison uses the final call's current-piece target. A different orientation encoding with the same four cells counts as the same landing. Missing targets stay separate. The harness also checks piece count and occupied-cell conservation after each lock. On ordinary runs, occupied cells equal initial cells plus four per lock plus nine per newly added garbage row minus ten per cleared line. The 24-hex-digit digest is a truncated SHA-256 over requests, commands, actual poses, field summaries and total lines. It intentionally excludes elapsed time and scoring labels. It is a replay fingerprint, not a complete saved game.

### Randomness and pressure

The game itself shuffles the seven pieces. A seeded xorshift32 stream supplies its random draws. Independent derived streams supply holes and irregular arrivals. The constructor's throwaway bag does not advance the game stream. A matched seed fixes the sequence, while hold changes how much of it has been consumed at a given lock. The referee never gives the planner the next hidden draw, the seed or a future hole. In the separate [meter experiment](meter-plan.md) it announces the size and due turn of a single packet, one or two turns ahead. The blind comparisons receive no schedule.

| Scenario | Definition |
|---|---|
| `clean` | Start empty. No incoming rows. |
| `dig10` / `dig16` | Begin with that many one-hole garbage rows. Clear every original gray row and survive the following spawn. |
| `pulse` | Add two rows every ten locks. |
| `storm` | Add four every twelve. |
| `surge` / `flood` | Add four every ten or eight, respectively. |
| `aligned` | Same timing as surge. One random hole column per four-row packet. |
| `irregular` | One to seven rows per packet, five to fifteen locks between packets, including the first interval. |

Every unaligned row gets a separate uniform hole draw. A repeated column is possible. Added rows rise after locking and clearing, before the next spawn. Any occupied cell pushed into the hidden area ends the pressure test. No packet arrives on the final capped turn. Except for the dig tasks, completion means reaching the cap with a live next spawn. A failed lock counts toward duration if it placed a piece. A hold failure can end a game without placing one. A capped dig with gray rows left is incomplete.

The [two-player referee](scripts/matches.cjs) has a separate [rule sheet](versus-plan.md). It resumes each seat with its own piece stream and a distinct stream of hole draws, then checks that every generated row was sent or canceled, every received row rose, waited or was canceled, and sends agree with receipts. The main results describe one local ruleset. The [rule sensitivity test](transfer-plan.md) varies two of its choices. Neither imposes competition in real time.

## Which games answer which question?

An interval such as 101–356 includes both endpoints. Every listed pair number denotes one seed with two games, sides exchanged. Phases can share streams. The unit of independent evidence is the seed within a specified comparison. The game totals count executions, including repeated controls.

| Seeds | Purpose |
|---|---|
| 1–100 | Development cases and browser corpora. Separate structural tests construct their own boards. |
| 101–356 | Discovery, stock and reference comparisons, feature and horizon experiments |
| 1,001–1,256 | [Confirmation](protocol.md). Later, the same seeds for historical attribution |
| 3,011–3,138 | Preliminary duels with three alternative attack rules |
| 4,001–4,256 | Scoring control with and without zero-distance rotation retention |
| 5,001–5,064 | Long empty and periodic pressure games |
| 6,001–6,256 | Stronger, aligned or irregular pressure, including hidden row identity |
| 12,001–12,064 | Initial matches with spins |
| 14,001–14,256 | [Attack comparison](versus-plan.md) and shorter exploratory prefixes |
| 16,001–16,256 | [Wider-match replication](replication-plan.md) and prefixes for 96-wide and other opponents |
| 30,001–30,064 / 31,001–31,032 / 32,001–32,032 | [Reranker](ranking-plan.md) training, validation, held-out teacher agreement |
| 33,001–33,256 | Reranker gameplay test |
| 41,001–41,256 | Public-bag forecast |
| 46,001–46,128 | Root votes and blended scoring |
| 51,001–51,256 | Combining the forecast with frozen weights, then testing extra width |
| 55,001–55,160 / 56,001–56,064 / 57,001–57,256 | [Match fit](tactics-plan.md), validation and gameplay. External and wide tests use the first 128 gameplay seeds. |
| 59,001–59,128 | [Frozen match weights](challenge-plan.md) against stronger configurations, with shorter prefixes for two rivals |
| 61,001–61,128 | [Sold Slear](sold-plan.md), 64 seeds at 2,048 selections and 128 at 256 |
| 62,001–62,064 | Sixth lock and ongoing urgency cost pilots |
| 65,001–65,064 / 67,001–67,128 | [Longer endurance](endurance-plan.md) / [style resumption](styles-plan.md) |
| 70,001–70,240 / 80,001–80,096 | Field-weight training and validation |
| 72,001–72,256 | [Match weight groups](mechanism-plan.md), with the 48-wide check on the first 128 seeds |
| 90,001–90,256 | Field weights, depth-by-width comparisons and last-chance replays |
| 110,001–110,256 | Extra visible piece |
| 115,001–115,256 | [Variable search width](budget-plan.md) |
| 125,001–125,256 | [Changing the garbage rules](transfer-plan.md) |
| 130,001–130,192 / 140,001–140,096 / 150,001–150,128 | [Second field fit](surge-fit-plan.md), selection and long test with the selected vector |
| 160,001–160,128 | [Long forecast comparison](endurance-check.md) with the best distinct alternative from validation |
| 170,001–170,256 | [First-turn safety check](reserve-plan.md), 1,024 additional games |
| 180,001–180,256 | [Expected loss on the next packet](hazard-plan.md), 1,024 additional games |
| 190,001–190,256 | [Public warning](meter-plan.md), 768 additional games |
| 200,001–200,512 | [Longer follow-up](hazard-plan.md#longer-follow-up-selected-after-the-first-test), 1,024 additional games |

See [the remaining design notes](experiment-notes.md) for additional controls. These were local plans. No third party registered them. Designs changed after discovery. Reported comparisons on the same seeds after observing earlier results are explicitly exploratory. Each optimization used separate selection and gameplay seeds. Duplicate coefficient vectors were evaluated once during validation.

### Estimates and uncertainty

- A completion rate is the number meeting the stated goal divided by the full sample, including adapter errors. Single-rate intervals use the Wilson formula with z = 1.95996. A game that ended on its last permitted placement can contribute the full duration and still fail.
- A capped mean is the average number of locks observed up to that limit. It is meaningful only at a common limit and ruleset. The reported median includes games censored at the cap. For a dig, short failures can lower the mean. Read completion and time to a **successful** dig together.
- For a paired difference, subtract the control from the test on each seed. Resample these differences with replacement 10,000 times using Python’s `random.Random(0x5350494E)`. Report the 250th and 9,750th sorted means. A constant difference gives a point interval. This does not imply zero risk in the population.
- A match point is 1 for winning, 0.5 for drawing, 0 for losing. An invalid spin match has no points. Average the two games on each seed where both games were valid. Bootstrap those averages as above. Raw wins, losses, draws and invalids cover all attempts. `allInvalidLost` and `allInvalidWon` give full-sample extremes assigning every invalid game 0 or 1. They need not bound the interval on complete pairs.
- A match delta uses the intersection of valid seed pairs, so a comparison of two policies requires four usable games per seed. A match may end by simultaneous loss or a cap. Rates per lock pool the relevant counts and actual locks, so long games contribute more. The style contrasts also give **equal weight per game** to show how widespread a change was.
- The intervals measure variation across these seeds, conditional on recorded outcomes. They do not measure every uncertainty from different machines, background load, protocol adapters or fitting choices. The experiments include many exploratory comparisons. There is no family-wise correction. Small secondary differences merit fresh tests.

### What the variants mean

`main` is the unmodified game and `cavity` changes one row lookup. `rows` changes three. `guard` checks the projected destination before accepting the simple route and otherwise uses the existing path solver. `rows-guard` combines those changes. `quiet` stops forcing debug output in the active call. `beam` adds the research policy and `rapid` substitutes the compact exact enumerator and mask lookup. [variant.py](scripts/variant.py) checks the original source before applying its changes. A research variant is compiled in a new directory.

Names in the CSV describe an experiment. The `width`, `depth`, `blind` and `exhaustive` columns describe each run. The host exposes garbage cells as gray. `blind` suppresses that distinction for the search. `exhaustive` applies to the first move. The six-piece experiment shortens by one when hold is empty. `budget-height` records the maximum width in `width` and its actual distribution in `use6` through `use48`. [repeat.py](scripts/repeat.py) maps every local key to its options, including weights, spin behavior and information limits.

For the history check, build the Rust sources in separate directories. Keep the current, built TypeScript host exported in `ZSPIN_ROOT` after each command. The historical log at `fd8378d` prints a pre-drop waypoint for many plans. See [the interpretation](styles.md).

```bash
for rev in fd8378d 0320695 fceb308 5d6787a
do
  mkdir "$WORK/$rev"
  git archive "$rev" engine | tar -x -C "$WORK/$rev"
  ZSPIN_ROOT="$WORK/$rev" python3 -B "$R/scripts/variant.py" stock "$B/history/$rev"
done
python3 -B "$R/scripts/repeat.py" "$B" extension --history
```

## Additional tests of burst survival

The [single-turn veto](scripts/reserve.cjs), [several-turn penalty](scripts/hazard.cjs) and [public meter](scripts/meter.cjs) use three additional research builds. Build them with the same clean host and main scripts. Run the commands below with only the build variables set. The first eight cases in each check reproduce the long-run control fingerprints. The verification command checks the [risk estimate](scripts/hazard.rs) against 128 physical boards lifted by one to seven rows with all next pieces. The full comparisons run 3,840 games in total. To sample fewer games, set the first seed and count after the script name and skip full-file comparisons.

```bash
for trial in reserve hazard meter
do
  python3 -B "$R/scripts/variant.py" "$trial" "$B"
  ZSPIN_WASM="$B/$trial/wasm" node "$R/scripts/$trial.cjs" 160001 8 check
done
ZSPIN_WASM="$B/hazard/wasm" node "$R/scripts/hazard.cjs" verify
ZSPIN_WASM="$B/reserve/wasm" node "$R/scripts/reserve.cjs" 170001 256 > "$WORK/reserve.jsonl"
ZSPIN_WASM="$B/hazard/wasm" node "$R/scripts/hazard.cjs" 180001 256 > "$WORK/hazard.jsonl"
ZSPIN_WASM="$B/meter/wasm" node "$R/scripts/meter.cjs" 190001 256 > "$WORK/meter.jsonl"
ZSPIN_WASM="$B/hazard/wasm" node "$R/scripts/hazard.cjs" 200001 512 long > "$WORK/long.jsonl"
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/position.cjs" | cmp - "$R/evidence/position.jsonl"
gzip -dc "$R/evidence/meter.jsonl.gz" | cmp - "$WORK/meter.jsonl"
gzip -dc "$R/evidence/long.jsonl.gz" | cmp - "$WORK/long.jsonl"
gzip -dc "$R/evidence/reserve.jsonl.gz" | cmp - "$WORK/reserve.jsonl"
gzip -dc "$R/evidence/hazard.jsonl.gz" | cmp - "$WORK/hazard.jsonl"
```

The separate files [reserve.jsonl.gz](evidence/reserve.jsonl.gz), [hazard.jsonl.gz](evidence/hazard.jsonl.gz), [meter.jsonl.gz](evidence/meter.jsonl.gz) and [long.jsonl.gz](evidence/long.jsonl.gz) omit timing fields to allow an exact comparison. Ordering is by seed and then treatment. The reserve record includes the first override turn (`t0`), eligible turns, failed checks (`unsafe`), successful overrides (`changed`) and additional placements considered on restricted retries (`extra`). The hazard record gives the price as a multiple of the hole weight. The meter record gives the notice duration in turns (`lead`), and counts separately the moves changed in advance (`early`) and on the packet turn (`now`). Each file contains its own control. Do not pair different seed ranges. [The physical check](evidence/hazard-check.jsonl) separates immediate overflow from a blocked next piece.

## Smaller experiments and model fitting

The [auxiliary verifier](scripts/auxiliary.py) checks the launch logs, regression fixtures, active weights, agreement tests, selected coefficients and last-chance replay digests. It recreates [ceiling counts](evidence/ceiling.csv), [the urgency pilot](evidence/pilots.csv), [initial escape counts](evidence/escapes.csv), [long-run escapes](evidence/marathon_escapes.csv), [survival after intervention](evidence/rescues.csv), [one-turn safety](evidence/reserve.csv), [expected risk](evidence/hazard.csv), [longer follow-up](evidence/long.csv), [advance warning](evidence/meter.csv), [browser timings](evidence/browser.csv) and [worker timings](evidence/worker.csv) from the included records. Pass `--new` with a new directory to write these tables separately.

To generate new observations, continue with the build variables above. These commands can take time. The last five include training and long tests. The archived JSON files let you run games without fitting again.

```bash
python3 -B "$R/scripts/audit.py" "$WORK/features"
python3 -B "$R/scripts/boot.py"
for variant in main cavity rows beam
do
  b="$variant"
  if [ "$b" = main ]; then b=stock; fi
  ZSPIN_WASM="$B/$b/wasm" node "$R/scripts/ceiling.cjs" "$variant"
done
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/last-chance.cjs" irregular 90001 256 1000 12 5
ZSPIN_WASM="$B/rapid/wasm" ZSPIN_TAIL=bag ZSPIN_WEIGHTS="$(cat "$R/evidence/chosen.json")" \
  node "$R/scripts/last-chance.cjs" irregular 160001 128 5000 24 6
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/rescue.cjs"
for corpus in danger mixed
do
  python3 -B "$R/scripts/browser.py" "$B" --corpus "$corpus" --runs 3 --cycles 2
done
python3 -B "$R/scripts/worker.py" "$B"
ZSPIN_WASM="$B/rapid/wasm" python3 -B "$R/scripts/fit.py" "$WORK/fit"
ZSPIN_WASM="$B/beam/wasm" python3 -B "$R/scripts/learn.py" "$WORK/ranking"
ZSPIN_WASM="$B/rapid/wasm" python3 -B "$R/scripts/tactics.py" "$WORK/tactics"
ZSPIN_WASM="$B/rapid/wasm" python3 -B "$R/scripts/endfit.py" "$WORK/deep-fit"
ZSPIN_WASM="$B/rapid/wasm" python3 -B "$R/scripts/endcheck.py" "$WORK/long-check"
```

[boot.py](scripts/boot.py) copies the distribution into a temporary working directory and invokes `npm start` with a loopback-only listener. First it checks the observed missing homepage. Then it supplies the minimum page, enables WASM and debugging, observes at least 40 hard-drop log events in a real animation loop and switches WASM off. This is a regression witness pinned to the audited revision. **After the entry page is fixed, change the first expectation to HTTP 200** and remove the synthetic page. The separate [timing program](scripts/browser.py) loads an isolated local file, with a fresh Chrome profile per process and no visible game. The [worker experiment](scripts/worker.py) also runs a single local file. Both browser runners generate their corpora from the lab builds. The worker runner needs the rapid build and the beam build. It compares one request at a time, then runs a separate replacement and cancellation check.

The [weight fit](scripts/fit.py) fixes the hole cost at 1,088 to set the scale and samples the remaining multipliers in log space. The [ranker](scripts/learn.py) fits a regularized linear model to within-choice differences. Its training records regenerate from [the candidate generator](scripts/rank.cjs). The [attack fit](scripts/tactics.py) uses paired game outcomes. The tables [optimization.csv](evidence/optimization.csv), [ranking.csv](evidence/ranking.csv) and [tactics.csv](evidence/tactics.csv) record the results. The auxiliary checks recover the validation winners. They do not rerun training.

[The second fit](scripts/endfit.py) takes the saved first-fit vector as its starting point. Its [log](evidence/endfit.csv) and [selected vector](evidence/durable.json) show why the 150,001 series are identical. The selection retained the incumbent. Pass `--test-only` to skip fitting. The [four-way check](scripts/endcheck.py) reads the best distinct alternate from that log. Each command takes a new destination and writes its extension folders beneath it. To repack raw logs, collect those `stress-*` and `marathon-*` subdirectories under `extended/`. If you only want one test game from any of these variants, use `repeat.py` instead.


## Rebuilding external comparisons

The results include five independently compiled engines. No third-party executables or bot sources are distributed here. Use the pinned snapshots in [the source review](engines.md). I built the external programs in disposable directories and ran them with isolated filesystems and network disabled. The launcher paths below refer to your local copies. They can be wrappers around similarly isolated binaries.

| Bot | Build used | Executable variable |
|---|---|---|
| [Cold Clear](https://github.com/MinusKelvin/cold-clear/blob/279edd7c3177ff8077f6a930193397814b281f27/tbp/Cargo.toml) | `cc-tbp` in a minimal release workspace, one Rayon thread | `ZSPIN_CC1` |
| [Cold Clear 2](https://github.com/MinusKelvin/cold-clear-2/blob/ed8b19327b6bd1410ddd873d8611485bd45d8fae/Cargo.toml) | `cargo build --release --locked`, native driver | `ZSPIN_CC2` |
| [Clys](https://github.com/citrus610/clys/blob/ccae45fc3e30c3d3432af2b06d5b4f7f2e8dfbcc/ai/beam.h) | Optimized C++20 command-line driver, source list below | `ZSPIN_CLYS` |
| [Lemon Tea 2](https://github.com/citrus610/lemon-tea-2/blob/edc3915b67863ed4c2fb10ad3fa218ac0a46889d/bot/eval.cpp) | Optimized C++20 command-line driver | `ZSPIN_LEMON` |
| [Sold Slear from s2-bot-lab](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/Cargo.toml) | Release WASM, profile from the same source tree, [snapshot shim](scripts/sold.mjs) | `ZSPIN_SOLD` |

For original Cold Clear I kept the upstream package manifests and replaced the **temporary copy’s root workspace** with the following, excluding unrelated applications. Use [the resolved lockfile](evidence/cc1-Cargo.lock) as `Cargo.lock` there, build with `cargo build --locked --release --bin cc-tbp` and use `RAYON_NUM_THREADS=1` when launching. The upstream executable reported version `2020-05-05`. The second engine reported `0.1.0 ed8b193`.

```toml
[workspace]
members = ["bot", "libtetris", "opening-book", "tbp"]
[profile.release]
lto = true
```

The C++ commands use GCC 16.2.1 on the test host. Run each from its own source root. Clys’ wildcard build also picked up an incompatible `piece.cpp`. The selected files and compatibility macro below built the driver without editing upstream code. Native CPU flags are machine-specific.

```bash
g++ -DUNICODE -DNDEBUG -std=c++20 -O3 -msse4 -mbmi2 -flto -s -march=native \
  '-D_countof(x)=std::size(x)' core/{bag,board,move,state}.cpp ai/*.cpp tbp/*.cpp \
  -pthread -o "$WORK/clys"

g++ -DUNICODE -DNDEBUG -std=c++20 -O3 -flto -s -march=native \
  bot/*.cpp tbp/*.cpp -pthread -o "$WORK/lemon"
```

For Sold Slear, use a complete source snapshot with `src-js` and `bot` from the same commit. Point `ZSPIN_S2_SOURCE` at its root. From `bot/cold-clear-2-s2`, build with `CARGO_TARGET_DIR="$WORK/s2-target" cargo +stable build --lib --locked --release --target wasm32-unknown-unknown`. The adapter loads that binary, [the champion profile](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/src-js/champion-identity.mjs#L135-L157) and [the browser session API](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/src-js/cc2-wasm-engine.mjs#L113-L153). A sample wrapper is below. Use an isolated environment with access to those paths. Provide absolute executable paths for any other opponents being tested.

```bash
export R ZSPIN_S2_SOURCE
export ZSPIN_S2_WASM="$WORK/s2-target/wasm32-unknown-unknown/release/cold_clear_2_s2.wasm"
export ZSPIN_SOLD="$WORK/sold"
printf '%s\n' '#!/bin/sh' 'exec node "$R/scripts/sold.mjs"' > "$ZSPIN_SOLD"
chmod +x "$ZSPIN_SOLD"
```

### Games against another engine

From the built Z-Spin environment, run matches with the names in the table above. In order, the last three numbers mean first seed, number of seed pairs and maximum rounds. The local controls only require the rapid WASM build. The final commands require the named external opponent.

```bash
export ZSPIN_WASM="$B/rapid/wasm" ZSPIN_SPIN=preserve
export ZSPIN_TACTICS="$(cat "$R/evidence/tactics.json")"
export ZSPIN_WIDTH=12 ZSPIN_DEPTH=5
node "$R/scripts/matches.cjs" Tuned Tempo spin 57001 1 350
python3 -B "$R/scripts/repeat.py" "$B" mechanism mask2-w12d5
python3 -B "$R/scripts/mechanism.py" "$WORK/mechanism"
for rule in spin spin-no-block spin-column spin-column-no-block
do
  node "$R/scripts/matches.cjs" Tuned Tempo "$rule" 125001 256 350 > "$WORK/$rule.jsonl"
done

export ZSPIN_WIDTH=48 ZSPIN_DEPTH=6
ZSPIN_REQUEST_MS=8 ZSPIN_REUSE=yes node "$R/scripts/matches.cjs" Tempo CC1 spin 16001 1 350
ZSPIN_REQUEST_MS=50 ZSPIN_REUSE=no node "$R/scripts/matches.cjs" Tempo Lemon spin 16001 1 350
ZSPIN_REQUEST_MS=0 ZSPIN_REUSE=no ZSPIN_SELECTIONS=2048 \
  node "$R/scripts/matches.cjs" Tempo Sold spin 61001 1 350
```

For the original solo reference runs use `bash "$R/scripts/reference.sh" "$WORK/cc1" 101 256 8 cold` with `ZSPIN_CC1` set. Unset that variable and set `ZSPIN_CC2` for the other run, choosing a fresh directory. Run these solo tests without `ZSPIN_SPIN` or any other variant overrides. They use the stock lock behavior and quarter-turn routing. The two-player adapter also permits local half turns. A delay before asking for a suggestion does not imply equal hardware time, and a retained search can run while the other player decides.

### Recheck unreachable placements

The first command needs the built local game. It reconstructs all 25 saved positions from the first Sold Slear tests and checks the default and relaxed paths. The second uses the pinned S2 source to exercise alternative kicks. The last one replays all 25 full games with the separately installed Sold Slear executable. It can take several minutes.

```bash
set -o pipefail
node "$R/scripts/routes.cjs" check
ZSPIN_S2_SOURCE="$ZSPIN_S2_SOURCE" node "$R/scripts/kicks.cjs" | cmp - "$R/evidence/kicks.jsonl"
ZSPIN_WASM="$B/rapid/wasm" ZSPIN_SOLD="$ZSPIN_SOLD" node "$R/scripts/routes.cjs" capture | cmp - "$R/evidence/routes.jsonl"
```

The capture command sets stationary spin preservation and search settings internally. The saved game order matters. To check the separate 27 failures in the stronger-opponent challenge, select the second set explicitly.

```bash
node "$R/scripts/routes.cjs" check "$R/evidence" challenge
node "$R/scripts/kicks.cjs" "$R/evidence/challenge-routes.jsonl" | cmp - "$R/evidence/challenge-kicks.jsonl"
ZSPIN_WASM="$B/rapid/wasm" node "$R/scripts/routes.cjs" capture "$R/evidence" challenge | cmp - "$R/evidence/challenge-routes.jsonl"
```

Both of these route checks use local physics. Counterfactuals in `kicks.cjs` require the exported `ZSPIN_S2_SOURCE`. Both full-game captures require the exported `ZSPIN_SOLD` wrapper.

### Data layout

[The packing script](scripts/evidence.py) accepts `--logs WORKSPACE --new EMPTY_DESTINATION` where the destination does not yet exist. To supply independent raw logs, place JSON Lines records from `batch.py` or `reference.sh` at `samples/VARIANT/SCENARIO-PROFILE.jsonl`, `confirm/VARIANT/SCENARIO-PROFILE.jsonl` and `extended/VARIANT/SCENARIO-PROFILE.jsonl`. Match logs go under `duels`, `arena`, `versus`, `replication`, `voting`, `tactics`, `sold`, `challenge`, `mechanism` or `portability` as `SERIES.jsonl`. Use the keys in the archived tables and the game orders above. The packer expects the complete design. It intentionally rejects missing batches and partial seeds.

For routine analysis the two compressed CSVs are sufficient. The repacker strips the constant external version fields and inferred initial garbage count, aligns the seats, and keeps the original outcome, inputs, actions digest, disagreement, garbage and timing counters available for each phase. Some probes and fitting records have their own files. Dashes in a series name are for readers. Use the separate profile, seed, budget, width and rule columns when analyzing results.

