# Reproduce Quick with five previews

Use [the version archive](../../../history/README.md), a built v129lesson under `OLD`, and a built v131quick under `NEW`. Set `INSPECT` to a built v130recorded, also in the archive. The [patch](quick.patch) starts at that version, which changed the replay inspector between these two builds. The experiment used the same WASM in all three versions. Each app needs its own normal TypeScript and bench dependencies. Set `OLD` and `NEW` to the snapshot roots. Set `BUILDS` to the parent containing v130recorded and v131quick. Use Bash, Node 24, Python 3.14 and a recent desktop Chromium.

In this directory, use a fresh directory on disk for `OUT`. Run one step at a time. The fixed-work runs here default to one worker. I used three workers. Each runs one game at a time with its own WASM instance. The browser tests run serially.

## Check archived results

```bash
set -euo pipefail
here=$PWD
mkdir -p "$OUT"
sha256sum --check --quiet SHA256SUMS
sha256sum --check --quiet plan.sha256
python3 -B summary.py results screen | cmp - results/screen-summary.json
python3 -B summary.py results main direct | cmp - results/main-summary.json
choice=$(python3 -B summary.py results choice)
python3 -B live.py clock "$choice" | cmp - clock/clock.json
node visible.cjs "$OLD/tetris" "$NEW/tetris" "$choice" clock check | cmp - clock/verified.jsonl
(cd "$INSPECT/tetris"; node "$here/examples.cjs" "$here/results/main-summary.json" \
  "$here/results/main.jsonl.gz" "$OUT/examples")
diff -r examples "$OUT/examples"
node preset.cjs "$BUILDS" wider.json | cmp - wider-result.json
```

The match files keep one record per game. The comparison excludes timing counters. The digest covers the transcript, and the additional SHA-256 covers the ordered planner calls. The scripts for scoring and rechecking the recordings run without drawing any new pieces from a hidden source in the planner. The independent grid reconstructs the pressure schedule to check what happened after the player chose.

## Repeat the selection

```bash
python3 -Bu run.py smoke "$OLD/tetris" "$OUT/results"
python3 -Bu run.py screen "$OLD/tetris" "$OUT/results"
python3 -B summary.py "$OUT/results" screen
fresh=$(python3 -B summary.py "$OUT/results" choice)
printf 'Original choice %s, local choice %s\n' "$choice" "$fresh"
```

The CPU threshold can change the winner on a different machine. Keep the published choice to repeat the confirmation games below. A fresh experiment should use its own choice and set aside new deals.

## Recreate both sides and play with the release

```bash
python3 -Bu run.py main "$OLD/tetris" "$OUT/results" --choice "$choice" --check results
python3 -Bu run.py main "$NEW/tetris" "$OUT/direct" --choice "$choice" \
  --direct --check "$OUT/results"
mkdir "$OUT/clock"
node visible.cjs "$OLD/tetris" "$NEW/tetris" "$choice" "$OUT/clock" play >"$OUT/live.jsonl"
node visible.cjs "$OLD/tetris" "$NEW/tetris" "$choice" "$OUT/clock" check >"$OUT/clock/verified.jsonl"
cmp "$OUT/live.jsonl" "$OUT/clock/verified.jsonl"
python3 -B live.py "$OUT/clock" "$choice"
```

Every live game has a compressed worker trace and a playable recording. The checker uses the original build for Stock and the new build for the selected candidate. Two live runs can disagree on a cold start or a delayed plan. Compare each run with its own saved trace.
