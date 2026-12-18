#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
export PATH="$PWD/../tetris/node_modules/.bin:$PATH"
wasm-pack build --target web --out-dir ../tetris/wasm --release --locked
