# Check the blind-timing test

Use the [design](PLAN.md) and the [archived builds](../../../history/README.md). Place the archived game with the name from [version](version) under `BUILDS`, use the matching dependencies and toolchain, and choose a new work folder on disk for `OUT`. Start Bash in this directory. The scripts use Node 24 and Python 3.14.

## Saved records

```bash
set -euo pipefail
here=$PWD
OLD="$BUILDS/$(cat version)"
sha256sum --check --quiet SHA256SUMS
sha256sum --check --quiet records.sha256
python3 -B summary.py results | cmp - results/main-summary.json
```

The fixed records include a hash of each game's ordered requests and responses. The second control uses the ordinary release without the clock. A change in measurement time is fine, but its deterministic fields have to match.

## Rebuild the experiment

Install the game dependencies in the old release and build it first. The following block makes a separate research build. The extra ID 24 is an experimental switch for Flat. It never appears in the shipped game.

```bash
mkdir -p "$OUT"
test ! -e "$OUT/research"
mkdir "$OUT/research"
(cd "$OLD"; tar --exclude=target --exclude=dist --exclude=node_modules --exclude=signatures -cf - .) | tar -xf - -C "$OUT/research"
(
  cd "$OUT/research"
  chmod -R u+rwX engine tetris
  ln -s "$(realpath "$OLD/tetris/node_modules")" tetris/node_modules
  python3 -B "$here/adapt.py" research
  cd engine
  cp ../LICENSE .
  export BINARYEN_CORES=2 WASM_BINDGEN_THREADS=2 CARGO_BUILD_JOBS=2
  cargo fmt
  ./build.sh
)
for phase in smoke main; do
  python3 -Bu run.py "$phase" "$OUT/research/tetris" "$OUT/repeat" --check results
done
(cd "$OUT/research/tetris"; node "$here/examples.cjs" \
  "$here/results/main-summary.json" "$here/results/main.jsonl.gz" "$OUT/examples")
diff -r examples "$OUT/examples"
```

The collector checks forecasts, the actual pressure schedule, every landing and the number of quiet pieces since the last rise. The public counter is computed from completed turns. In Blind the search must receive a blank warning even if the independent referee expects a rise on that placement. The experimental build records request bytes before entering WASM and output bytes immediately on return.

Each completed batch has a separate input list, result blocks and compressed report. A restart rechecks completed blocks. The default uses one process. We used three in one capped task. Use a new output directory when changing the build or test settings.

To check the ordinary release against the research control, run the unmodified release through the same deals.

```bash
python3 -Bu run.py smoke "$OLD/tetris" "$OUT/stock" --direct --choice stock --check results
```

## Check the two pricing rules

The test counts one possible arrival for each future date still consistent with the observed quiet count. For the stationary control it takes every point in every interval from 5 to 15. This gives 110 equally likely pairs of length and elapsed turns. The earliest five dates each appear eleven times. The sixth appears ten times.

```bash
mkdir "$OUT/check-rust"
cp -Rp "$OUT/research/engine"/{src,Cargo.toml,Cargo.lock} "$OUT/check-rust/"
cat residual.rs >>"$OUT/check-rust/src/planner/tests.rs"
(cd "$OUT/check-rust"; cargo test --locked --release --lib quiet_count_and_flat_average_each_possible_arrival -- --nocapture)
```

That test includes all seven possible spawns and the case where the next draw is unknown. It also checks that the cost stops at the horizon.

```bash
python3 -Bu run.py main "$OLD/tetris" "$OUT/stock" --direct --choice stock --check results
python3 -B summary.py results control | cmp - results/main-summary.json
```

## Why did a piece lock too high?

This part was added after the comparison. See the [follow-up questions](hidden/PLAN.md). Recompute the summaries first. The optional replay command writes 568 files to the work folder, one per game. There are repeats. The Count and Flat replays on 2904010 were byte-identical, so the selected recordings include a single copy of that game.

```bash
python3 -B diagnosis.py hidden/decisions.jsonl results | cmp - hidden/diagnosis.json
mkdir -p "$OUT/hidden"
(cd "$OUT/research/tetris"; node "$here/hidden.cjs" \
    "$here/results/main.jsonl.gz" "$OUT/hidden" >"$OUT/hidden/drops.jsonl")
LC_ALL=C sort "$OUT/hidden/drops.jsonl" | cmp - hidden/decisions.jsonl
for f in hidden/cases/*.zspin;do cmp "$f" "$OUT/hidden/${f##*/}";done
```

We also ran a three-game check and split the same deterministic workload into three processes with final arguments `0 3`, `1 3` and `2 3`. Each takes every third game. The final rows are sorted before comparing.
