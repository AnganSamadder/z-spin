# Recheck the second trial

The [plan](../WHEN.md) preceded confirmation on v79w. Both qualities qualified there. The second trial uses the richer hint format in **v111styles** and **v112short**. The archived games below contain measured CPU and search times. Replaying the same choices won't reproduce those machine timings.

## From the saved games

Use Python 3.13 with NumPy 2.5.5. From this directory, set a scratch path on a disk with room for temporary files. The script checks complete game counts, limits, public settings, legal locks and build hashes. It recomputes the intervals and the predeclared decision.

```sh
export PYTHONPATH="$PWD/../scripts"
work=$(mktemp -d "$HOME/.cache/zspin-short-check.XXXXXXXX")
python3 -B replicate.py strong 1950001 strong binary.json >"$work/strong.json"
python3 -B replicate.py max 1951001 max binary.json >"$work/max.json"
cmp strong.json "$work/strong.json"
cmp max.json "$work/max.json"
```

## From the actual players

Use the [historical versions](../../../history/README.md). Install their npm dependencies in each tree's `tetris` folder. Keep the supplied WebAssembly. The two SHA-256 digests in [binary.json](binary.json) identify the players. From this directory, set `BUILDS` to the absolute parent of those restored versions. The following run uses a single process per batch. No game reads the result of another. The original trial distributed each quality across three lanes.

```sh
D="$PWD"
cd "$work"
ln -s "$BUILDS/v111styles" stock
ln -s "$BUILDS/v112short" candidate
sha256sum {stock,candidate}/tetris/wasm/z_spin_engine_bg.wasm
for quality in strong max
do
    seed=1950001
    if test "$quality" = max; then seed=1951001; fi
    node "$D/../scripts/play.cjs" "test$quality" stock,candidate "$quality" "$seed" 768 1200 burst0,blind0,burst1,blind1 0 1
    python3 -B "$D/replicate.py" "$quality" "$seed" "test$quality" "$D/binary.json" >"$quality.fresh.json"
done
```

## Port and regression

The [port script](forward.py) takes three trees, original v79w, experimental v79w with the frozen patch, and a writable copy of v111styles. The first call adds only the [new test](deduced.cjs), [browser scenario](hint.cjs) and original deduction regression. It exits deliberately, leaving `short-red.done` in the temporary root. The untouched v111styles sent the inferred seventh piece as a second input instead of limiting the queue to its one visible shape. The second call changes the planner and host. Format Rust and rebuild the WebAssembly after the second call.

With the two modern versions linked as above, point `PROTOTYPE` to the original patched v79w root from the [first experiment](../REPRODUCE.md). Run `node "$D/agreement.cjs" both "$PROTOTYPE"`. It compares all fields except elapsed time, proves and plays the chosen route, and counts definite deductions and extensions. The [reference digest](agreement.json) covers 8,640 observations and replies and 27,781 actual inputs. The prototype path in that report records the original location.

The [browser test](hint.cjs) starts Blind on seed 42 with an empty preview strip. Hold once and place four pieces. Open Hint and Move analysis. A sixth shape has appeared. The only remaining piece is known. Step through both placements. This passed with the site and the single-file game on Chromium, Firefox and WebKit.
