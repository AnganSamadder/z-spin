# Playing a historical build

The local release includes `dist/evidence/versions.tar.zst`. It contains the numbered study snapshots that have source manifests, including some rejected ideas. The names are experiment labels. To play the current game, open `tetris/dist/Z-Spin.html` in the checkout or use the standalone download.

There are 213 builds and 43,955 snapshot files. See the [list with binary digests](../release/checks/versions.tsv) and the [repeat of the archived experiments](../release/agreement/README.md). The SHA-256 of `versions.tar.zst` is `6fac2443e9dab46d671ff376f7e8650255b768da8c0bfc6cff1ec129eef5b682`.

The archive leaves out dependencies and build caches. The root license also covers early versions that predate a per-snapshot license file. The generated WebAssembly files are included so you can rerun an old benchmark even if the compiler changes.

For a direct comparison without rebuilding anything, open **Time-Machine.html** in the offline kit. The [nine-generation study](generations/README.md) has the paired deals, two failures to investigate and the recording archive.

## Example

From the project root, extract two snapshots into a fresh directory. The commands below use GNU tar with zstd and Node 24.

```sh
folder=$(mktemp -d)
tar --zstd -xf dist/evidence/versions.tar.zst -C "$folder" versions.tsv v80p v81pace
cd "$folder"
for build in v80p v81pace; do
  (
    cd "$build"
    sha256sum --check --quiet SHA256SUMS
    cd tetris
    npm ci
    node bench/play.cjs --seed 1284357 --mode blind --quality strong --profile Survival --limit 5000 --previews 5
  )
done
```

This example is a counterexample. The earlier build reaches the cap and the experimental one loses on 102. To build an old browser bundle with the included WASM, run `npx --no-install rollup -c` in its `tetris` directory. If that version has `scripts/standalone.mjs`, run `npm run standalone` too. A source build or a test with a pretest hook can replace the reference WASM. Work in an extracted copy. A few early tests also rely on fixtures from the main checkout.

## Two old manifests

Every snapshot has a new `SHA256SUMS` over the files in the archive. The original, narrower list is still named `signatures`. Two original entries describe an earlier state. Both differences are recorded, and the archive builder rejects any additional change to a listed file.

* In `v23check`, one browser test started intercepting worker creation before the profile selection could preload it. The earlier file matches `v23`. The revised test matches `v24`. No game code changed in that correction.
* The `v34` manifest originally listed the `v33` WASM. The copy in the archive has the evaluation cache change. Its SHA-256 starts with `67fa14c461c3`. A separate clean build on 13 December reproduced it exactly and it matches the header in `docs/validation/latency/masks/games.jsonl`. The original reference starts with `96c0de1fa941`.

The archived `versions.tsv` lists the actual binary hash and coverage of each manifest. The two complete old and new digests are in `docs/validation/history/archive.py` in the project. A matching checksum establishes file identity. Each experiment's write-up describes what was tested.

## Two experiment snapshots

Two studies used extra inputs from outside the regular version sequence. The separate `dist/evidence/study-inputs.tar.zst` holds those versions with their original file lists. It contains 273 signed entries for the zero and one preview experiment and 231 for public Duel information. Its SHA-256 is `b6081aa3924716744b3e52b40dcc024355d96daa87316f6da3393f8327b67539`.

From the project root run the following on a disk with space for npm dependencies. The destination must be new. The [setup script](setup-inputs.sh) checks both lists before and after installation, and uses one copy of the identical package dependencies. The trial unpack ran both historical players on Blind seed 42 for 25 pieces.

```sh
export ZSPIN_INPUTS="$HOME/.cache/zspin-study-inputs"
bash docs/validation/history/setup-inputs.sh dist/evidence/study-inputs.tar.zst "$ZSPIN_INPUTS"
```

Use [the short-preview instructions](../short/known/REPRODUCE.md) for the v79w study. Preserve the inputs and build candidates in a separate directory.
