#!/usr/bin/env bash
# Exercise the ordinary Rust unit tests in the game's release target.
set -euo pipefail
cd "$(dirname "$0")"
version=$(awk '/^name = "wasm-bindgen"$/{getline; gsub(/"/,"",$3); print $3; exit}' Cargo.lock)
tool=
for candidate in "${WASM_BINDGEN:-wasm-bindgen}" "${XDG_CACHE_HOME:-$HOME/.cache}"/.wasm-pack/wasm-bindgen-*/wasm-bindgen; do
  if [[ $("$candidate" --version 2>/dev/null || true) == "wasm-bindgen $version" ]]; then
    tool=$candidate
    break
  fi
done
if [[ -z $tool ]]; then
  echo "Build the game first or set WASM_BINDGEN to wasm-bindgen $version." >&2
  exit 1
fi
scratch=$(mktemp -d)
trap 'rm -r -- "$scratch"' EXIT
cargo test --locked --release --target wasm32-unknown-unknown --lib --no-run --message-format=json > "$scratch/build.jsonl"
binary=$(node -e '
  const results = require("node:fs").readFileSync(0,"utf8").trim().split("\n").map(JSON.parse);
  const test = results.find(r => r.profile?.test && r.executable);
  if (!test) throw Error("Missing Rust test binary");
  console.log(test.executable);
' < "$scratch/build.jsonl")
"$tool" "$binary" --target nodejs --out-dir "$scratch" --out-name tests
node -e '
  const result = require(process.argv[1]).__wasm.main(0,0);
  if (result !== 0) throw Error("Rust test suite exited with " + result);
  console.log("Rust release tests passed on wasm32");
' "$scratch/tests.js"
