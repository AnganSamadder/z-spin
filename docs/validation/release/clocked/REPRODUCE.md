# Repeat the real-time endurance test

Use [the tested toolchain](../build.md) and a fresh offline build. Keep the [study plan](PLAN.md) and the [memory guard](../resources/README.md) with the logs. A clocked run measures one machine and one browser session. It can make different decisions even when the seed, search settings and game files match.

## Verify an existing run

Extract the clock archive separately. Use its `Z-Spin-clock` directory. Place the earlier artificial-clock recording from the game kit in `dist/replays/one-million-flood.zspin` at project root. Keep `tetris/wasm` intact.

Run the following from the source root in Bash. Set `study` to the directory containing `game.zspin` from the clock archive. Use one command at a time.

```sh
set -eu
cd tetris
d="$PWD/../docs/validation/release/clocked"
node --test --test-concurrency=1 "$d/check.cjs" "$d/challenge.test.cjs"
(cd "$study" && sha256sum --check --quiet blocks.sha256)
node --max-old-space-size=640 "$d/verify.cjs" "$study"
node --max-old-space-size=640 "$d/verify.cjs" "$study" --full > "$study/second.json"
cmp "$study/verified.json" "$study/second.json"
```

[verify.cjs](verify.cjs) checks the recorder hash, every compressed timing block, the order of the uncompressed observations, the browser counters and the entire downloaded replay. [The separate reference](../review-live.cjs) generates the bag, the pressure schedule and the raised rows, then compares every landing, score and resulting board. The original [grid checker](../../../../tetris/test/oracle/reference.cjs) uses explicit piece shapes and cell coordinates. It shares some rule tables with the host.

The full option repeats the search at every position on the path actually taken. It uses the game’s own five-preview observation and asks for a complete Strong result without a deadline. It never sends future gap choices to the planner. The final check compares each command sequence as well as the piece, held-piece choice, spin and four cells. Group keys add 1 for a late plan, 2 for a provisional answer, 4 for an interrupted search and 8 for an alternate target. Zero means none of those conditions held. A different command sequence can still make the same play.

## Start a new game

Set up a work folder on disk using [the Linux launcher instructions](../resources/README.md). From `tetris`, set `d` as above. Use a new directory each time. Start with a short rehearsal on a different deal.

```sh
bash "$ZLAB/resume/one-2.sh" rehearsal node --max-old-space-size=320 "$d/run.cjs" \
  --seed 2224421 --limit 1025 --out "$ZLAB/rehearsal" --guard
bash "$ZLAB/resume/one-2.sh" confirm node --max-old-space-size=640 "$d/verify.cjs" \
  "$ZLAB/rehearsal" --full
```

The full game needs at least nine hours and fifteen minutes at the target speed if it reaches the cap. The extra analysis needs time afterward. [run.cjs](run.cjs) uses a fresh headless Chromium process. Page time and animation frames come from the browser. No virtual clock or CPU slowdown is in use. Temporary files go to the work drive.

```sh
bash "$ZLAB/resume/one-2.sh" flood-clock node --max-old-space-size=320 "$d/run.cjs" \
  --mode flood --seed 2210001 --limit 1000000 --out "$ZLAB/flood-clock" --guard
```

To request an early stop, create an empty file called `STOP` in that run's output folder. The observer checks every three seconds. The runner tries to pause and save the game. It exits with an error so an interruption can’t be reported as a completed game.

The browser sends groups of 512 placements and a final group at termination. Each row follows the field order in `setup.json`. Timestamps are milliseconds after enabling the observer. The frame counter includes animation callbacks during startup. The placement rate uses the intervals from the first displayed piece to the last. The warm percentiles omit the first twelve pieces. The heap reading is a coarse number from Chromium and covers only part of the browser. Use the separate group memory log for total resource use.

Run the full verification on each completed game in its own batch. Redirect standard output to `verified.json` in the run folder. [pack.py](pack.py) takes a new archive name followed by the verified game folders. It includes each full recording and timing block. It checks the archive again after writing.

## Check the published comparison and continue the save

The published archive uses `Z-Spin-clock/clock-flood` for `study`. These commands use Bash from the built `tetris` directory. Keep the folder containing your new output separate from the published measurements. As above, use the guard for each individual command.

```sh
set -eu
d="$PWD/../docs/validation/release/clocked"
results=$(mktemp -d "$ZLAB/continued.XXXXXXXX")
python3 -B "$d/across.py" "$study" > "$results/across.json"
cmp "$results/across.json" "$d/measurements/across.json"
node --max-old-space-size=640 "$d/last-three.cjs" "$study/game.zspin" "$results/extra-row.zspin" > "$results/last-three.json"
node --max-old-space-size=640 "$d/ceiling.cjs" "$study/game.zspin" "$results/two-cells.zspin" > "$results/ceiling.json"
for proof in last-three ceiling
do
  cmp "$results/$proof.json" "$d/measurements/$proof.json"
done
for drill in extra-row two-cells
do
  cmp "$results/$drill.zspin" "$d/$drill.zspin"
done
for b in chromium firefox webkit
do
  export ZSPIN_BROWSER="$b"
  node --max-old-space-size=600 "$d/continue.cjs" "$study/game.zspin" "$PWD/dist/Z-Spin.html" > "$results/$b.json"
  for finish in keys fifteen
  do
    node --max-old-space-size=600 "$d/continue.cjs" "$study/game.zspin" "$PWD/dist/Z-Spin.html" "--$finish" > "$results/$b-$finish.json"
  done
  node "$d/../../endurance/million/play.cjs" "$d" --match-room > "$results/$b-drills.jsonl"
  node "$d/../../endurance/million/play.cjs" "$d/../../endurance/million/drills" > "$results/$b-previous.jsonl"
  for test in open jump
  do
    node --max-old-space-size=600 "$d/../../endurance/million/$test.cjs" "$study/game.zspin" > "$results/$test-$b.jsonl"
  done
done
node --max-old-space-size=600 "$d/lesson.cjs" "$study/game.zspin" "$results/after.zspin" > "$results/lesson.json"
cmp "$results/after.zspin" "$d/after.zspin"
cmp "$results/lesson.json" "$d/measurements/lesson.json"
python3 -B "$d/pack.py" "$results/Z-Spin-clock.zip" "$study"
sha256sum "$results/Z-Spin-clock.zip"
```

[The comparison](across.py) requires the recorded game to have matched every earlier decision. [The continuation](continue.cjs) requires this exact live recording. New branches have different clocks and hashes. Compare their commands, input counts and final state. The controls in the last two runs are documented in [the first study](../../endurance/million/README.md). [The exercise](lesson.cjs) uses the saved Chromium suffix in this folder. Omit its final argument to check the existing exercise in place.

[The three-piece search](last-three.cjs) enumerates distinct moves. [The longer search](ceiling.cjs) rules out a better result from piece 3 onward and checks the seven-move answer from piece 2. Both can write a fresh playable file. The two options to [continue.cjs](continue.cjs) press keys in the real game after the first five moves or the first move respectively. See [the answers](two-cells.md) for the expected scores and commands.

The published ZIP is 33,390,915 bytes. Its SHA-256 in this environment is `7adfdbdbe0b237cafe69c93647a2205caf11c8deb00ff4cc80b5e508a179264d`. Use the same folder name, Python and zlib for a byte comparison. The file hashes inside the ZIP let you check individual contents independently.

