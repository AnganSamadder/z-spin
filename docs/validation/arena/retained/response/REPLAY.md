# Play with no reward for streaks

Use Bash on Linux, the parent [arena setup](../REPLAY.md) and the [source archive](../../../history/README.md). Install the dependencies in v121sprint/tetris first. Set `SNAP` to the absolute path of the directory v121sprint. Set `RAW` to the absolute path of dist/evidence/retained. Use Node 24, Python 3.14, Rust and the project's wasm-pack. Choose a new scratch directory on a drive. Run one step at a time. Start in this folder.

## Check the comparison without either player

```bash
set -eu
here="$PWD"
sha256sum -c --quiet SHA256SUMS
python3 -B score.py | cmp - comparison.json
python3 -B ../describe.py stock rows aligned chains | cmp - clocks.json
(cd "$RAW" && sha256sum -c --quiet "$here/raw.sha256")
```

Each compressed file with the opponent's name has one JSON record per game. The suffix `-audit` identifies the independent referee's record. The settings and outcomes are in the small uncompressed files. The four `-points` reports use the [bonus study's attack counter](../account.cjs). In those files `flat` always means the modified rule and the filename identifies the player. The compact smoke results in [smoke](smoke/) verify the machinery only. Never import the raw matches into a game with different scoring.

## Make the four players

```bash
mkdir "$OUT"
export CARGO_BUILD_JOBS=2 RAYON_NUM_THREADS=1
python3 -Bu build.py "$SNAP" "$OUT/build"
python3 -B build.py "$SNAP" "$OUT/build" --check
cmp built.json "$OUT/build/built.json"
for name in stock rows aligned chains; do
  cmp "controls/$name.json" "$OUT/build/$name/controls.json"
done
```

The [builder](build.py) makes four copies with the [same modified game](../bonus/flat.py), compiles them independently and checks every file in the original signature list. It also makes an auxiliary copy of the normal referee for each version with that player's own engine. The comparison uses the original controls over 64 deals, extending the last seed to 2739064. Both referees receive the same decisions up to the first changed attack. The [control checks](../bonus/controls.cjs) fail on an earlier change. The [two Rust tests](probe.rs) are appended only for a native test build. One checks streak credit, cancellation and remaining attack on 2,184 transitions at different depths. The other checks 182 final positions with the I in and out of reach. All code used to run this test is local to these copies.

Exact compiler and dependency versions matter here. A toolchain that changes the reference WebAssembly hash will fail the check. Replay against the original binaries requires them to match. No third-party player executable is in this package.

## Verify all the recorded moves

```bash
bash verify.sh "$RAW/response.tar.zst" "$SNAP" "$OUT/build" "$OUT/rebuilt"
```

The [verifier](verify.sh) unpacks the raw records to a new directory. It rechecks the hashes, native protocol transcripts, trace of each match, replay and summaries. It uses the same [independent referee](../verify.cjs) as the original arena study. The [additional checks](suite.sh) recalculate attack sources, inspect disputes and repeat the statistical comparison. Ignore gzip header differences when comparing archives created on different machines. This step needs no native opponent executable.

## Start new matches

Set `NATIVE_CC1` and `NATIVE_CC2` to the two executables from the [clock study](../PLAN.md). They must match the pinned hashes. We used logical CPU 17. Pass `--cpu` to both invocations of match.py to use a different CPU. Recalibrate and interpret the timings for the new machine.

```bash
export NATIVE_CC1 NATIVE_CC2 RAYON_NUM_THREADS=1
for stage in smoke full; do
  flags=()
  if [[ "$stage" == smoke ]]; then flags=(--smoke); fi
  python3 -Bu match.py "$SNAP" "$OUT/build" "$OUT/$stage/data" "$OUT/$stage/results" "${flags[@]}"
  python3 -Bu match.py "$SNAP" "$OUT/build" "$OUT/$stage/data" "$OUT/$stage/results" "${flags[@]}" --check
done
bash suite.sh "$OUT/build" "$OUT/full/data" "$OUT/full/results"
python3 -B bundle.py "$OUT/full/data" | zstd -q -T1 -9 --long=24 -o "$OUT/new.tar.zst"
RECORDS="$OUT/full/results" bash verify.sh "$OUT/new.tar.zst" "$SNAP" "$OUT/build" "$OUT/rechecked"
```

The runner checks completed blocks and resumes missing files from its original schedule. Clocks can vary even on identical deals. Only the stored decisions reproduce the published games exactly.
