# Measure a partially visible queue

Read the [plan](PLAN.md) and [version guide](../../../history/README.md). Use Bash, Python 3.14, Node 24 and built copies of v131quick and v132middle with dependencies installed. `BUILDS` is the path to the parent folder of the two snapshots. Set `OUT` to a fresh working folder on disk. Run each block from this directory.

## Verify the original result

```bash
set -euo pipefail
here=$PWD
mkdir -p "$OUT"
OLD="$BUILDS/v131quick/tetris"
NEW="$BUILDS/v132middle/tetris"
sha256sum --check --quiet SHA256SUMS
sha256sum --check --quiet plan.sha256
for COUNT in 2 3 4; do
  export COUNT
  data="results-$COUNT"
  choice=$(python3 -B summary.py "$data" choice)
  python3 -B summary.py "$data" screen | cmp - "$data/screen-summary.json"
  compare=()
  if [[ -d direct-$COUNT ]]; then compare+=("direct-$COUNT"); fi
  python3 -B summary.py "$data" main "${compare[@]}" | cmp - "$data/main-summary.json"
  (cd "$OLD"; node "$here/examples.cjs" "$here/$data/main-summary.json" \
    "$here/$data/main.jsonl.gz" "$OUT/examples-$COUNT")
  diff -r "examples-$COUNT" "$OUT/examples-$COUNT"
  if [[ -d clock-$COUNT ]]; then
    clock="clock-$COUNT"
    node visible.cjs "$OLD" "$NEW" "$choice" "$clock" check | cmp - "$clock/verified.jsonl"
    python3 -B live.py "$clock" "$choice" | cmp - "$clock/clock.json"
  fi
done
node preset.cjs "$BUILDS" middle.json | cmp - middle-result.json
```

The numbered folders indicate how many pieces the player can see after the active one. The independent comparison treats all four main schedules on the same seed as a single unit. Reading the compressed records recalculates the choices and intervals. Replaying the saved worker traces through the original apps checks the live decisions without starting a new browser.

## Recreate the games

Each process uses one WASM instance at a time. These instructions start one worker. We used three inside a memory-limited batch. Each complete block is checked on resume. The summaries retain per-game clocks. Compare deterministic fields separately.

```bash
for COUNT in 2 3 4; do
  export COUNT
  data="results-$COUNT"
  target="$OUT/$data"
  python3 -Bu run.py smoke "$OLD" "$target" --check "$data"
  python3 -Bu run.py screen "$OLD" "$target" --check "$data"
  python3 -B summary.py "$target" screen
  choice=$(python3 -B summary.py "$data" choice)
  python3 -Bu run.py main "$OLD" "$target" --choice "$choice" --check "$data"
  if [[ -d direct-$COUNT ]]; then
    python3 -Bu run.py main "$NEW" "$OUT/direct-$COUNT" --choice "$choice" --direct --check "$target"
  fi
done
```

Live timing depends on the desktop. Repeat the live check only for settings included in the new release. Leave the previous files in place and use a different folder for the repeat. Start with a supported Chromium installation.

```bash
for COUNT in 2 3 4; do
  export COUNT
  [[ -d clock-$COUNT ]] || continue
  choice=$(python3 -B summary.py "results-$COUNT" choice)
  clock="$OUT/clock-$COUNT"
  mkdir "$clock"
  node visible.cjs "$OLD" "$NEW" "$choice" "$clock" play >"$clock/played.jsonl"
  node visible.cjs "$OLD" "$NEW" "$choice" "$clock" check >"$clock/verified.jsonl"
  cmp "$clock/played.jsonl" "$clock/verified.jsonl"
  python3 -B live.py "$clock" "$choice"
done
```

A different CPU ratio on another machine can change the winner at selection time. These instructions use the published choices for confirmation so the saved game hashes are comparable.
