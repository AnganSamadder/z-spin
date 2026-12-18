# Recheck Quick Survival

Use Node 24 and Python 3.14. For the game checks, extract v125safe and v126short from the [build archive](../../history/README.md) into a directory `V` on disk. Install the dependencies for both. Set `OUT` to a new absolute directory with room for the checkpoints. The commands below start here.

## Tables only

```sh
set -eu
here="$PWD"
sha256sum -c --quiet SHA256SUMS
python3 -B summary.py results | cmp - quick-summary.json
python3 -B live.py clock 3 | cmp - clock/results.json
```

The [schedule](PLAN.md) fixes the comparisons. In the archives `stock` uses the original Quick settings and `draw` enables one uncertain draw. The raw fixed-work rows contain the sequence hash, a game digest, decisions and timings. A replay digest includes the position at the end of the game. For a complete check, reconstruct the actual inputs too.

## Reproduce the decisions

```sh
mkdir "$OUT"
a="$V/v125safe/tetris"
b="$V/v126short/tetris"
for v in v125safe v126short; do (cd "$V/$v" && sha256sum -c --quiet signatures); done
cmp "$a/wasm/z_spin_engine_bg.wasm" "$b/wasm/z_spin_engine_bg.wasm"
python3 -Bu run.py smoke "$a" "$OUT/run" --check results
python3 -Bu run.py main "$a" "$OUT/run" --check results
python3 -Bu run.py main "$b" "$OUT/direct" --direct 3 --check results
python3 -B summary.py results "$OUT/direct" | cmp - quick-summary.json
(cd "$a" && node "$here/examples.cjs" "$here/quick-summary.json" \
  "$here/results/main.jsonl.gz" "$OUT/examples")
diff -qr examples "$OUT/examples"
node rapid.cjs "$V" shorter.json | cmp - shorter-result.json
```

The driver defaults to one worker. Here we used three. A completed block with matching inputs is reused when the command runs again. All fixed-work comparisons exclude timing. The example generator reads the saved lengths to choose a largest gain and loss in each primary group. It recreates both recordings, loads them and checks the first split.

## Check what reached the screen

The numbered source archives omit compiled HTML. In both tetris directories, run the commands below to re-create it using the included WebAssembly. The offline checker compares the hash of each page. It also checks game downloads against the exact worker requests, chosen answers and a fresh search.

```sh
for app in "$a" "$b"; do
  (cd "$app" && ./node_modules/.bin/rollup -c && node scripts/standalone.mjs)
done
node visible.cjs "$a" "$b" 3 clock check | cmp - clock/verified.jsonl
```

To record new games, select an installed Chromium with the project's test runner. The following starts at 30 pieces per second. The browser runs one page at a time. New timings and game choices can differ.

```sh
export ZSPIN_BROWSER=chromium
mkdir "$OUT/new-clock"
node visible.cjs "$a" "$b" 3 "$OUT/new-clock" main > "$OUT/live.jsonl"
node visible.cjs "$a" "$b" 3 "$OUT/new-clock" check > "$OUT/new-clock/verified.jsonl"
cmp "$OUT/live.jsonl" "$OUT/new-clock/verified.jsonl"
python3 -B live.py "$OUT/new-clock" 3
```
