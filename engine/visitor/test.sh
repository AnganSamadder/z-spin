#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cargo fmt --check
cargo test --locked -- --test-threads=1
cargo test --locked --release -- --test-threads=1
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --target wasm32-unknown-unknown --features clock --lib -- -D warnings
cargo build --locked --release
cargo build --locked --release --target wasm32-unknown-unknown --lib
node --test --test-concurrency=1 client/*.test.mjs
