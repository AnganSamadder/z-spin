# Check the away games

For a quick audit of the recorded matches, use Python 3.11 or later, tar and zstd. From the root of the checkout, choose a new directory on disk.

```sh
here="$PWD/docs/validation/otto/learning"
folder=$(mktemp -d "$HOME/price-XXXXXX")
tar --zstd -xf dist/evidence/otto-learned.tar.zst -C "$folder"
(cd "$folder"; sha256sum --check --quiet SHA256SUMS)
python3 -B "$here/read.py" "$folder/results"
```

This path needs no engine install, network weights or match clock. The reader checks all game keys, trace digests, roster, turn order, input counts and the results of the selection stages. It also checks the observations from the learning games against the recorded hashes. When a candidate reaches the reserved comparison, the reader recomputes the interval from complete deals.

For an independent input check, build the historical bridge and referee with the [Otto reproduction instructions](../README.md). With `work` set to the full path of that build, run

```sh
python3 -B "$here/read.py" "$folder/results" --judge "$work/source/target/release/rejudge"
```

The pinned referee checks input sequences without running a neural network. The SHA-256 values in [run.sh](run.sh) bind the machine code used for this study. Compiler changes and different build paths can change those hashes.

## Rebuild the guests

Start from the original signed `v50k` in the [historical builds](../../history/README.md). Use the same toolchain as [Strata](../strata/README.md), Rust's cached registry, Node 24.19.0, wasm-bindgen 0.2.100 and wasm-opt 130. I used NumPy 2.5.5 with a single BLAS thread for the fit. Supply absolute paths in `WB`, `WO`, `PRICING_PY` and `OTTO_NET`. The opponent network is the one from the Otto study. No opponent code or parameters are in this archive.

The checkout is the current directory. `folder`, `here` and `work` are the three paths from above. Use a fresh persistent work directory. The script puts Cargo and temporary files under it.

```sh
tar --zstd -xf dist/evidence/versions.tar.zst -C "$folder" v50k
export STOCK="$folder/v50k"
(cd "$STOCK"; sha256sum --check --quiet SHA256SUMS; cd tetris && npm ci)
export STRATA="$PWD/docs/validation/otto/strata"
export WORK="$folder/rebuild"
export DRIVER="$work/scripts/chain.cjs" JUDGE="$work/source/target/release/rejudge"
export OTTO_BRIDGE="$work/source/target/release/bridge"
cd "$here"
bash run.sh base
bash run.sh panel smoke
bash run.sh panel plain
bash run.sh panel learn
bash run.sh features
bash run.sh variants
bash run.sh tables
bash run.sh decisions
bash run.sh panel screen
bash run.sh select screen
```

I used `LANES=2,14:3,15:4,16` on the test machine. A lane plays one game at a time. The default is a single lane without thread affinity. The ranking uses measured CPU, so another machine can advance different settings even when every input agrees.

If the screen advances any settings, continue with

```sh
bash run.sh panel select
bash run.sh select select
```

Only if the last command prints a nonempty list, freeze that choice and open the reserved deals.

```sh
bash run.sh select freeze
bash run.sh panel main
bash run.sh panel repeat
bash run.sh select primary
```

To rejudge all finished stages, use `bash run.sh select proof`. To recover an interrupted panel, preserve the work directory and rerun the same panel command. It checks the files it finds, fills missing records and rejects changed digests. A full panel can also be checked with `bash run.sh verify` followed by its name.

## What to inspect

* [PLAN.md](PLAN.md) fixes the sample split and advancement rules.
* [capture.cjs](capture.cjs) records the local public view. The unmodified driver also plays the same openings for comparison.
* [terms.py](terms.py) generates the feature reader and the integer scoring code. [learn.py](learn.py) fits the weights. The [price check](table-check.py) compares Rust with an independent calculation.
* [same.py](same.py) and [fixed.cjs](fixed.cjs) run the same observations in both orders.
* [panel.py](panel.py) assigns the deals and checks the transcripts. [choose.py](choose.py) applies the stated selection and reporting rules. The comparison scripts reuse the [earlier game reader](../strata/report.py).
