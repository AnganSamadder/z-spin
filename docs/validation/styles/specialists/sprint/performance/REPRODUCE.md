# Checking the speed comparison

Use the [historical builds](../../../../history/README.md). The archived source builds are enough for the command-line checks. The browser check also needs both websites built locally and Chromium. Tools used here include Linux, Node 24, GNU coreutils, Python 3, Rust with the wasm32 target, wasm-pack from the lockfile, Binaryen and the project dependencies. The scripts pin timed work to CPU 6 and use CPUs 6 and 18 in the browser comparison. Adapt those assignments to your machine before collecting new timings, and report the change separately.

From this directory, with GAME set to the absolute checkout path and WORK to an empty directory on disk, run

```bash
set -euo pipefail
sha256sum --check --quiet SHA256SUMS
tar --zstd -xf "$GAME/dist/evidence/versions.tar.zst" -C "$WORK" v106sprint v108moments v109race
for v in v106sprint v108moments v109race
do
  (
    cd "$WORK/$v"
    sha256sum -c --quiet SHA256SUMS
    cd tetris
    npm ci
    ./node_modules/.bin/rollup -c
    node scripts/standalone.mjs
  )
done
PAGES=1 bash reproduce.sh "$WORK/v106sprint" "$WORK/v108moments" "$WORK/v109race" "$WORK/measure"
```

The [runner](reproduce.sh) builds the four exploratory variants and checks the selected sources and binary against [the original selection](selected.sha256). Use a compatible compiler for that exact check. On another toolchain the code can agree and the binary still differ. The runner reads each selected input through the production host and compares the full plan and the game digest. It then uses the two complete integrated builds for [the whole-game check](whole.sh). Omit PAGES to skip the optional real-time browser comparison.

To check only the archived timing analysis on a different machine, use a new directory.

```sh
here="$PWD"
mkdir "$WORK/analysis"
cp {screen,more,confirm}-*.jsonl "$WORK/analysis"
cd "$WORK/analysis"
python3 -B "$here/summary.py" *.jsonl
for report in *.summary.json
do
  cmp "$report" "$here/$report"
done
```

The [browser runner](browser.sh) samples the delivered game and makes a recording of each race. It invokes the [same page replay checker](../late/release/check-pages.cjs) with only the expected sample size changed. It also checks that both full searches give identical race lengths offline. Repeating the real-time trials can change the timing and outcomes. Use a short path for Chromium’s temporary profile.

