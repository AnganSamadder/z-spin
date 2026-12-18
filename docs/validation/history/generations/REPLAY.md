# Replay the nine builds

## Easiest way

Open **Time-Machine.html** from the offline kit in a desktop or mobile browser. The page has the full set of measured games. Choose two players and a deal, then use **Split** or **First finish**. To make a move of your own, use the download button next to one of the two names. Open the file in Z-Spin under **Replays**. The game can also load both files together.

## Check just the statistics

Use Python with assertions enabled. From this folder run the following commands. They check the schedules and file digests and repeat the paired calculations without running the players. The [pilot games](tables/pilot.jsonl.gz) and the [reverse-order repeats](tables/repeat.jsonl.gz) are separate from the [measured games](tables/main.jsonl.gz).

```sh
sha256sum --check --quiet SHA256SUMS
python3 -B analyze.py tables
```

## Restore the recordings

Set `V` to the absolute directory containing the [extracted versions](../README.md). Install the npm dependencies in each version under `tetris`. Keep the WebAssembly supplied in each one. Use the same Node version as [the test](tables/main.json), Python 3.13, GNU coreutils and zstd. Set `EVIDENCE` to the absolute release directory containing `generations.tar.zst`. Choose a new absolute directory on disk for `OUT`. Recordings restored in bulk take more space than the archive.

```sh
set -eu
study=$PWD
mkdir "$OUT"
(cd "$EVIDENCE" && sha256sum --check --quiet "$study/replays.sha256")
zstd -q -dc "$EVIDENCE/generations.tar.zst" | python3 -B archive.py unpack tables "$OUT/saved"
for phase in pilot main repeat; do
  python3 -Bu run.py "$phase" "$V" "$OUT/saved" --verify
done
python3 -B analyze.py "$OUT/saved"
cmp tables/summary.json "$OUT/saved/summary.json"
node examples.cjs "$V" "$OUT/saved/recordings/main" v124story "$OUT/examples"
diff -r examples "$OUT/examples"
```

Each turn in the recording has the original commands and the game’s checksum. The files run at four placements per second. This cadence is for playback. There was no time limit on the planner. The [verifier](games.cjs) plays each file again with the common game, checks the final field and game state, and compares the uncompressed SHA-256. The extra [examples](examples.cjs) run both planners again to explain their first difference and count possible landings on each final turn.

For one recording, the archive contains plain files. For example, to extract just one game, run this from a fresh directory.

```sh
tar --zstd -xf "$EVIDENCE/generations.tar.zst" main/blind-2830001-v2.zspin
```

## Rebuild Time Machine

Use the same restored recordings. The [encoder](explorer/pack.cjs) stores a shared dictionary of command sequences and a list of indices for each distinct game. The [viewer](explorer/viewer.mjs) uses the common game's own movement, rendering and replay code. Selecting a deal reconstructs its two lanes, with a frame after each verified placement. The downloadable files are built by the game. No neural weights or third-party opponent processes are needed.

```sh
cd "$V/v124story/tetris"
./node_modules/.bin/rollup -c
src="$study/explorer"
out="$OUT/Time-Machine.html"
node "$src/pack.cjs" "$OUT/saved" "$OUT/data.json"
node "$src/build.cjs" "$OUT/data.json" "$out"
node "$src/verify.mjs" "$OUT/saved" "$out"
for name in chromium firefox webkit; do
  ZSPIN_BROWSER="$name" node "$src/browser.cjs" "$OUT/saved" "$out" "$OUT/browser" full
  ZSPIN_BROWSER="$name" node "$src/scrub.cjs" "$OUT/saved" "$out" "$OUT/browser" verify
done
```

The long verification checks the exported bytes for all 8,448 recordings in Node. The browser check also downloads recordings through the on-screen controls. Install the browsers as in the [project instructions](../../../../README.md). Font licenses and the original game license are embedded in the page.

## Run the experiment from the start

These commands play all the matches again. The default is one process at a time. The original experiment used two workers in one memory-limited scope, then three for the resumed main phase. The verification used two. If interrupted, use the same output path. The runner checks existing games before adding missing ones. It fails on any change to the recorded source or settings.

```sh
cd "$study"
for phase in pilot main repeat; do
  python3 -Bu run.py "$phase" "$V" "$OUT/new"
done
python3 -B analyze.py "$OUT/new"
python3 -B archive.py pack "$OUT/new" | zstd --long=24 -9 -T1 -o "$OUT/new-games.tar.zst"
cmp "$OUT/new-games.tar.zst" "$EVIDENCE/generations.tar.zst"
```

The archive contains the same recordings if the runs match exactly. The final compressed bytes also depend on your zstd version. To compare without that dependency, decompress both archives and compare the tar streams. The result tables include CPU measurements and are expected to differ across machines.

## The clock-resolution stop

An assertion in [the first driver](precision/run.py) stopped one lane when a very short game returned zero sampled microseconds of planner CPU. The clock is read twice around each search. The accumulator can stay at zero even when the computer does real work. We retained the zero and require positive total CPU over a whole group of 192 games. [The correction](run.py) leaves every placement and every time measurement unchanged. Individual readings should be used only in aggregate.

[The original manifests and file list](precision/saved.sha256) include the 88 pilot games and the 845 completed main games. The file named `saved.sha256` refers to the first local per-game files, including the original compressed representation. The delivered replay archive has a different compression scheme. The first command here rebuilds the check of every original result row and the [128 repetitions](precision/ticks.json) against those manifests. The replay digests in each verified row cover the uncompressed recordings.

```sh
python3 -B precision.py precision tables | cmp - precision/check.json
```

After unpacking the recordings as above, run this from the study folder to repeat the 45-placement case on its own. Set `REC` to the absolute path ending in `recordings/main`. Times may differ.

```sh
here="$PWD"
(cd "$V/v124story/tetris" && node "$here/clock.cjs" "$V" "$REC" v124story)
```

## Does the released game play these moves?

Use v129lesson and its dependencies under `V`. This is the build with Four doors. This replays all 2,304 games made using v124story, including both Classic controls. Give the original record, current player and current referee the same deals. Exclude only CPU time, build name and binary signature from the per-game comparison. Validate the new binary against its own release manifest. The first two seeds of every group run through the separate application benchmark as well.

```sh
python3 -Bu current.py "$V" tables/main.jsonl.gz v129lesson "$OUT/current"
cmp agreement.json "$OUT/current/agreement.json"
# Repeat with the game used for the kit, including the later practice links.
python3 -Bu current.py "$V" tables/main.jsonl.gz v135notes "$OUT/shipped"
cmp shipped.json "$OUT/shipped/agreement.json"
```

## Check the rejections and the last chance to survive

From this study directory with the same `V` and `OUT`, replay the failed J placements with the old and current rotation rules. Then enumerate the legal alternatives for the two examples. The eight entries in each `waves` array correspond to zero through seven rows. The independent grid and our game check every actual landing. For rises one through seven we also compare counts with the Board lab simulator.

```sh
study=$PWD
(cd "$V/v124story/tetris" && node "$study/misses.cjs" "$study/tables/main.jsonl.gz") >"$OUT/misses.json"
cmp misses.json "$OUT/misses.json"
(cd "$V/v129lesson/tetris" && node "$study/endings.cjs" "$study/examples") >"$OUT/endings.json"
cmp endings.json "$OUT/endings.json"
```

## A few limits of the browser check

The viewer has a [byte check](explorer/verify.json) covering all 8,448 recordings. Each of [Chromium](explorer/browser/chromium.json), [Firefox](explorer/browser/firefox.json) and [WebKit](explorer/browser/webkit.json) also ran the controls, followed the four featured examples and saved 44 replays. One earlier Chromium pass timed out on a download. In a logged repeat, the eleventh click arrived just 979 ms after the first and produced no file event. The passing check uses a 200 ms gap before each request, with the same app. It doesn't promise that the browser will accept a burst of rapid downloads.

Dragging the deal marker initially loaded two new games at every pointer change. [Chromium made 48 replacements for 48 events](explorer/browser/baseline-chromium.json). The viewer now previews the caption and marker during a drag, then commits on change. The [Chromium](explorer/browser/chromium-drag.json), [Firefox](explorer/browser/firefox-drag.json) and [WebKit](explorer/browser/webkit-drag.json) checks cover a drag to the end, leaving the track, arrow keys and the bytes of the resulting download. Number of redraws is the useful comparison here. The test has no frame-rate threshold and the small windows run on a desktop.
