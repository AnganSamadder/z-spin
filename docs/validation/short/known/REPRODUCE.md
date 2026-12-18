# Reproduce the public-queue study

Use the v79w tree whose signatures file has SHA-256 `9f4f1ba0ad0bc10efe3727997c929c574b36b7f97ce009010138120fe156bce4`. The study directory contains scripts and records. The game, compilers, dependency tree, generated WASM and browser are external inputs. The preserved node_modules link is for reading. All builds, browser profiles, logs and trajectories go in a separate directory. The engine builds through its own release script with a private Cargo target per variant.

## Setup

Start with the [archived study inputs](../../history/README.md#two-experiment-snapshots) and keep the exported path in your shell. Run from this directory in Bash. The commands use the original machine’s CPU numbers. Change the affinity lists when those cores are unavailable. Remove offline flags when dependencies have not been downloaded. The captures below use local offline games. The browser benchmark runs the project's loopback test server. No game connects to another player.

```sh
export D="$PWD"
export F="$ZSPIN_INPUTS/short80"
cd "$(mktemp -d "$HOME/.cache/zshort80-repeat.XXXXXXXX")"
source "$D/scripts/env.sh"
nice -n 19 taskset -c 13 "$D/scripts/prepare.sh" "$F"
nice -n 19 taskset -c 13 uv venv --offline --python 3.13 .venv
nice -n 19 taskset -c 13 uv pip install --offline --link-mode copy --python .venv/bin/python numpy==2.5.5
```

Preparation verifies all 273 control hashes both before and after copying. It rebuilds stock and checks the hashes again. When a frozen source patch is present it applies the patch at zero fuzz to another copy, rebuilds and verifies both WASM hashes. Rerun the remaining commands from the same scratch directory. Restore the environment with `source "$D/scripts/env.sh"` in each shell.

## Development

The following commands are serial for easy replay. The recorded run used a single assigned CPU through 21:35 UTC on 2026-12-13, then up to three concurrent serial stages on 13, 16 and 19. During Max development the first paired lane moved from 13 to the less busy sibling, 1. Subsequent paired games use 1, 16 and 19. The exclusions are 5, 9, 10 and 17. Use disjoint variants when running stages concurrently. The first reads are from stock games only. The sample order for windows and the assignment of game seeds do not depend on CPU speed.

```sh
devstage() { nice -n 19 taskset -c 19 "$D/scripts/development.sh" "$@"; }
devstage base branch surface terminal pathscan gentle
devstage pressure sweep1 sweep2 sweep3 opening
devstage round1a round1b round1c diagnostic
devstage sweep4 sweep5 sweep6 sweep7 sweep8 sweep9 sweep10
devstage counter pilot
nice -n 19 "$D/scripts/block.sh" round2 stock,lightdraw,latelight,light24,four,earlyfour,emptywell,nearby280 strong 1803001 256
nice -n 19 taskset -c 19 python3 "$D/scripts/variants.py" visiblefour
nice -n 19 "$D/scripts/block.sh" answer2 stock,seen2,visiblefour strong 1803001 256 burst1,blind1
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/pairs.py" run/round2
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/devinterval.py" run/round2 stock four emptywell nearby280
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/pairs.py" run/answer2 run/round2
nice -n 19 taskset -c 19 python3 "$D/scripts/exposure.py" run/train logs/counter.csv.gz
devstage threat1 threat2 threat3
nice -n 19 taskset -c 19 "$D/scripts/supplement.sh" wells
nice -n 19 taskset -c 19 "$D/scripts/supplement.sh" known
nice -n 19 taskset -c 19 python3 "$D/scripts/windows.py" run/known
nice -n 19 taskset -c 19 python3 "$D/scripts/pressure.py" run/high
nice -n 19 taskset -c 19 python3 "$D/scripts/pressure.py" run/threat
nice -n 19 taskset -c 19 python3 "$D/scripts/variants.py" preview4
nice -n 19 taskset -c 19 node "$D/scripts/match.cjs" light24,four preview4
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/devinterval.py" run/round2 stock light24+four
for arm in preview4 lighttrim; do
  nice -n 19 taskset -c 19 node "$D/scripts/latency.cjs" "logs/probe-$arm" "$arm" 2 160 6 1802501
  nice -n 19 taskset -c 19 python3 "$D/scripts/cost.py" "logs/probe-$arm" "logs/$arm-pilot.csv.gz"
done
nice -n 19 "$D/scripts/block.sh" maxdev stock,four,light24,emptywell,well4,lighttrim,wave1 max 1804001 192
nice -n 19 taskset -c 19 python3 "$D/scripts/variants.py" preview7 well7
nice -n 19 taskset -c 19 node "$D/scripts/match.cjs" safe7,at7 preview7 6 72
nice -n 19 taskset -c 19 node "$D/scripts/boundary.cjs" preview7 2 28
nice -n 19 taskset -c 19 node "$D/scripts/gate.cjs" preview7 preview4
nice -n 19 taskset -c 19 node "$D/scripts/gate.cjs" well7 emptywell
nice -n 19 taskset -c 19 node "$D/scripts/losses.cjs" logs/devloss.json four run/round2
nice -n 19 taskset -c 19 node "$D/scripts/replays.cjs" logs/devloss.json logs/devreplays four
for arm in preview7 well7; do
  nice -n 19 taskset -c 19 node "$D/scripts/latency.cjs" "logs/probe-$arm" "$arm" 2 160 6 1802501
  nice -n 19 taskset -c 19 python3 "$D/scripts/cost.py" "logs/probe-$arm" "logs/$arm-pilot.csv.gz"
done
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/pairs.py" run/maxdev
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/devinterval.py" run/maxdev stock four light24 emptywell well4 lighttrim wave1 light24+four
nice -n 19 taskset -c 19 python3 "$D/scripts/variants.py" align6
nice -n 19 taskset -c 19 node "$D/scripts/boundary.cjs" align6 4 42 six
nice -n 19 taskset -c 19 node "$D/scripts/gate.cjs" align6 wave1 preview4
nice -n 19 "$D/scripts/block.sh" round3 stock,four,preview4,preview7,well7,align6,emptywell strong 1805001 256
nice -n 19 "$D/scripts/block.sh" maxgate stock,four,preview4,preview7,well7,align6 max 1806001 192
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/pairs.py" run/round3
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/pairs.py" run/maxgate
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/devinterval.py" run/round3 stock four preview4 preview7 well7 align6 emptywell
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/devinterval.py" run/maxgate stock four preview4 preview7 well7 align6
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/combined.py" run/round2 run/maxdev run/round3 run/maxgate
nice -n 19 taskset -c 19 python3 "$D/scripts/windows.py" run/windows
nice -n 19 taskset -c 19 python3 "$D/scripts/windows.py" run/stress
nice -n 19 taskset -c 19 python3 "$D/scripts/windows.py" run/high
nice -n 19 taskset -c 19 python3 "$D/scripts/windows.py" run/response
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/dev.py" run/pathdev run/gentledev
nice -n 19 taskset -c 19 .venv/bin/python "$D/scripts/dev.py" run/round1*
nice -n 19 taskset -c 19 python3 "$D/scripts/screen.py" run/round1*
```

The development scripts contain all candidate definitions, including parameter ranges that were never run. Only arms represented in the raw tables were measured. The two instrumented builds export data for analysis only. One records the five first actions and eight prices per sample. The second records the three terminal leaders where available. The checker joins their results by action, draw and seed, verifies each preceding price and recomputes the leaf value from its field. The host proves and plays each action on a cloned round before following the control for up to six more locks. Unseen future states supply outcomes for offline fitting only.

For fixture replay, post-clear occupancy excludes newly risen rows. The referee restores the hole, draw and pressure streams using the recorded turn, filled reserve and number of arrivals. Both forms of the checkpoint run reconstruct the game before observing the next piece. They call the public observer and the supplied build's planner. The normal verifier and command executor check each input. When replaying the original build, the captured rows, public remainder, hold and wave data are checked against the recorded path up to its end.

Window relief is positive when the tested arm lowers the mean of player-visible height and outstanding gray rows after each lock, before a new lift. Regular windows start at seven high with at least two gray rows and a filled hold from turn ten. They last 20 locks and starts are spaced by at least 72. Stress windows require 11 gray rows after a public rise and allow 64 locks with minimum spacing 64. A return to at most two gray rows with at least 12 free rows counts as recovery. Each remaining turn costs zero after recovery or 19.5 after a loss. Relief and standard errors are descriptive. Windows from a game can be correlated. Use the full-game paired comparison for a decision.

The second pressure sample comes from the first 128 longer games with the gentle build. It requires twelve gray rows and 80 turns of spacing, with up to 48 turns of play. Both pressure diagnostics value sustained relief, so a stable return to a clear board has a larger effect than one quick dig. For each start, the stock comparison uses the same hypothetical game state, including any public lift just received. These starts come from earlier development. Full-game comparisons use new games at each stage.

The third pressure sample comes from the original Strong control in round1stock. The same 80-lock spacing now selects the first eligible decision with at least twelve outstanding gray rows, including a public wave due in the next eight turns. The warning recorded for the previous turn is one lock older. A wave that just rose contributes the actual new gray rows instead. Blind gets no extra information. The cap is 32 locks. Compute relief by averaging four condition means. For a descriptive standard error, subtract the appropriate cell mean from each paired difference, weight by the inverse of four times the cell count, and sum by seed before squaring. The same games contribute all proposals, so ranking the best here is optimistic. The separate one-preview check uses the same starts with reference rows copied from the third sample. It tests promoting the inferred third piece to a guaranteed layer when the active piece, the preview and the public remainder identify the end of a bag.

For both gated proposals the trigger is the count of existing gray rows plus a public packet arriving in at most six locks. The switch check runs full games with separate engines for each part. It picks the relevant reference from the public inputs at each decision, then compares the entire result except elapsed time and cache hits. The engines see different histories because a component skips turns when its branch is inactive. A third check activates the extra layer in align6 only for an announced wave more than five turns away when the player knows one piece and already has a reserve. On those positions the reference is wave1. The reference is preview4 on every other input. For combined development estimates, preview4 projections use the earlier paired light24 observations at zero previews and four at one. Identical commands in multiple builds on the same seed count once for that build's estimate. These comparisons have been used for selection.

Use `scripts/adaptive.py`, `scripts/frontier.py`, `scripts/more.py` and `scripts/variants.py` to decode the development names. Where the time or draw limits of a disposable experimental engine differ, the matching private TypeScript host also checks the reported number of draws and continuation depth. Each trial runs the release WASM built for that exact combination. No solver sees the seed or reads the benchmark logs.

The counterfactual replay uses the same training positions and random streams as the earlier branch experiment. It repeats the unmodified winner check, then matches each new choice against the legal alternatives by pose, piece, hold, clear count and spin. Each new first action is verified and played. When its matching branch already exists the command outcome must be identical. Otherwise the referee plays up to six additional verified control turns. A lower stock price at the same later decision gives positive relief. For this diagnostic, the standard error clusters all positions and conditions on their seed. It measures the effect of changing a single decision while keeping the subsequent policy fixed.

The block launcher uses three separate cores at low priority. Do not overlap the block launcher with a development stage. A repeated block command first checks the saved complete games against the build hashes and arguments, then runs missing files only.

## Source and checks

The original host was Node 24.19.0 with npm 11.17.0. The build used rustc 1.100.1 and wasm-pack 0.15.1 via the game's existing package link. Python 3.14.10 ran the standard-library scripts, with Python 3.13.18 and NumPy 2.5.5 for the numerical ones.

Run these steps after a new preparation with the source patch present. The comparison against the prototype also needs the selected research build. Its name is recorded in the freeze file. A single thread runs the native harness and each TypeScript test file. Headless project tests run serially and can use the three assigned CPUs for browser subprocesses. Keep the CPU-intensive stages separate.

```sh
source "$D/scripts/env.sh"
prototype=$(node -p 'require("./freeze.json").selected')
nice -n 19 taskset -c 13 python3 "$D/scripts/variants.py" "$prototype"
nice -n 19 taskset -c 13 node "$D/scripts/match.cjs" "$prototype" candidate
shape=raw
if [ "$prototype" = align6 ]; then shape=six; fi
nice -n 19 taskset -c 19 "$D/scripts/tests.sh" candidate "$shape"
nice -n 19 taskset -c 19 node "$D/scripts/seventh.cjs" stock >logs/stock-seventh.log
(
  cd stock/tetris
  nice -n 19 taskset -c 19 ./node_modules/.bin/rollup -c
  nice -n 19 taskset -c 19 npm run standalone
)
nice -n 19 taskset -c 19 node "$D/scripts/worker.cjs" stock > logs/stock-worker.log
nice -n 19 taskset -c 19 node "$D/scripts/worker.cjs" stock 48 tight > logs/stock-tight.log
(
  cd candidate/tetris
  nice -n 19 taskset -c 1,16,19 node --test --test-concurrency=1 \
    test/browser.cjs test/controls-browser.cjs test/offline-browser.cjs test/play-browser.cjs
)
```

The boundary check observes and proves each choice with concealed queue entries, piece and garbage generators, private bag, seed, pressure generator and future packet guarded. A parallel game state changes the hidden information, including the Blind lift time and size. Both answers must agree, including every input command. The existing warning accessor checks whether any schedule is active before returning null in Blind. The private due turn is additionally guarded during the solver call. Every third position also runs with reuse disabled. The independent grid model compares the final cells, line clears, spin, attack and score. On 64 additional seeds, force five legal drops in each mode. The seventh-piece test compares a deduced zero-preview piece with an explicit one-preview piece in both qualities, verifies the mask after the hold and the draw across the boundary, and checks cached and uncached results. It requires all seven possible last kinds to occur. The separate outside check compares all protocol identifiers and full decision records in unrelated games. The worker check uses the actual bundled worker with only message transport adapted to Node, then delivers verified inputs through Pilot. Every fourth request in the first schedule receives an already expired deadline. The tight schedule cycles imposed worker deadlines from zero through twelve milliseconds after dispatch. It verifies accepted provisionals and any returned partial search and rejects credit for a partial forecast batch. The synthetic lock cadence gives the referee time to finish its assertions. The separate headless benchmark measures actual pace.


## Frozen comparison

The original freeze was written once in the scratch root, before any confirmation game, with `python3 "$D/scripts/lock.py" "$prototype"` after the candidate passed the source and engine checks. That command is for the original author. A replay uses the supplied patch and freeze records. The preparation command copies the recorded freeze. The game launcher checks the benchmark code, patch, plan, candidate source and both release hashes before starting either quality.

```sh
nice -n 19 "$D/scripts/confirm.sh"
nice -n 19 taskset -c 13 .venv/bin/python "$D/scripts/summary.py" \
  run/confirm freeze.json logs/result.json logs/confirmation
nice -n 19 taskset -c 13 node "$D/scripts/losses.cjs" logs/losses.json candidate run/confirm
nice -n 19 taskset -c 13 node "$D/scripts/replays.cjs" logs/losses.json logs/replays
```

For a statistics-only replay, no game builds are needed. Give the same summary program the supplied compressed confirmation directory and freeze file. It verifies the arms, paired seeds, counts, hashes and completed gameplay checks. Each paired resample preserves all four conditions for that seed, and each arm ranks its own shortest quarter within that resample.

```sh
nice -n 19 taskset -c 13 .venv/bin/python "$D/scripts/summary.py" \
  "$D/raw/confirmation" "$D/freeze.json" logs/archived-result.json
cmp "$D/raw/result.json" logs/archived-result.json
```

The loss diagnostic reruns the most negative and most positive pair in every cell. The replay compares completed-game digests, work, lifetimes and counts. It requires equality of public inputs through the first divergent command, then saves the initial split and the last event of each game. Four playable files capture both sides of the largest loss and gain at 20 pieces per second. The recorder checks their input sequences against capped runs. The live replay audit also re-solves each turn from its public observation. A recording that reaches 1,200 can still show a playing game because the cap belongs to the study.

## Performance

On the same public boards, both planners start with cleared caches at each game and follow the game owner's decisions. Half the source games in each cell belong to each arm. The order alternates by seed, lock and pass. The first pass warms the code and checks each future decision digest. The script times solving and proving independently. Its high-stack subset has at least ten gray rows, including an announced lift due in the next six locks. In Blind the planner sees only existing rows. Timings change with machine load. Use the supplied results for the timing observed during this study.

```sh
nice -n 19 taskset -c 19 node "$D/scripts/latency.cjs" logs/common candidate 4 280 8
nice -n 19 taskset -c 19 python3 "$D/scripts/cost.py" logs/common logs/common.csv.gz
nice -n 19 taskset -c 1,16,19 node "$D/scripts/live.cjs" run/live candidate 180 4 2
nice -n 19 taskset -c 19 python3 "$D/scripts/timing.py" logs run/live/live.jsonl.gz
nice -n 19 taskset -c 19 python3 "$D/scripts/archive.py" logs/development
(cd "$F" && sha256sum signatures && sha256sum -c --quiet signatures)
```

The headless test uses the game's own browser benchmark at 30 pieces per second, then verifies its downloaded replay against unrestricted offline search. Four runs per cell use ordinary timing. Two use Chromium's fourfold slowdown. The slowdown influences scheduling and does not emulate a particular phone. Each game file is saved atomically and the same command resumes an interrupted batch. Do not mix browser logs from different builds in one output directory.


## Check the archived observations without running the game

The standard-library checker rebuilds pairs, means, shortest quarters, outcome counts and extreme seeds directly from the compressed games. It also verifies the development groups, repeated checkpoints, worker reports and browser lock counts. The NumPy recheck above recomputes the bootstrap intervals. To rerun the timing summaries, use the paired samples in the compressed CSV and the recorded game-level metadata.

```sh
nice -n 19 taskset -c 19 python3 "$D/scripts/check.py"
nice -n 19 taskset -c 19 python3 "$D/scripts/cost.py" "$D/raw/common" >logs/check-cost.txt
cmp "$D/raw/common.txt" logs/check-cost.txt
nice -n 19 taskset -c 19 python3 "$D/scripts/timing.py" "$D/raw" "$D/raw/live.jsonl.gz" >logs/check-timing.txt
cmp "$D/raw/timing.txt" logs/check-timing.txt
(cd "$D" && sha256sum -c --quiet SHA256SUMS)
```

## Give the other player the board after one move

From the working directory with the two builds, rerun the extreme pairs. Each output file is a recording of a complete match through loss or the study cap. The check compares the two unmixed runs to the original records and reads each saved file back. The JSON records four lifetimes for each of 16 examples.

```sh
taskset -c 19 node "$D/scripts/switch.cjs" "$D/raw/losses.json" logs/switch
diff -r "$D/raw/switch" logs/switch
```
