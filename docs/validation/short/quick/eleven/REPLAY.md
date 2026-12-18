# Repeat the three-preview study

You will need Python 3.14 and Node 24. Use the [version archive](../../../history/README.md) to prepare v132middle and v133fast, then build the game and the standalone file and install each copy's dependencies. Set `BUILDS` to their parent directory. Use a fresh folder on disk as `OUT` and start Bash in the directory containing this guide.

## Recheck the saved decisions

```bash
set -euo pipefail
here=$PWD
mkdir -p "$OUT"
OLD="$BUILDS/v132middle/tetris"
NEW="$BUILDS/v133fast/tetris"
sha256sum --check --quiet SHA256SUMS
sha256sum --check --quiet plan.sha256
python3 -B summary.py results direct | cmp - results/main-summary.json
(cd "$OLD"; node "$here/examples.cjs" "$here/results/main-summary.json" \
   "$here/results/main.jsonl.gz" "$OUT/examples")
diff -r examples "$OUT/examples"
node preset.cjs "$BUILDS" eleven.json | cmp - eleven-result.json
node observer/check.cjs "$NEW" | cmp - observer/check.json
sed 's/  visible.cjs$/  observer\/visible-original.cjs/' observer/initial.sha256 | sha256sum --check --quiet -
node visible.cjs "$OLD" "$NEW" eleven clock check | cmp - clock/verified.jsonl
python3 -B live.py clock eleven | cmp - clock/clock.json
```

The three players saw the same public board, previews and pressure data at the outset of each game. Subsequent decisions come from each player's own history. The preset check also exercises the unchanged styles.

## Generate new measurements

```bash
for p in smoke main; do
  python3 -Bu run.py "$p" "$OLD" "$OUT/results" --check results
done
python3 -Bu run.py main "$NEW" "$OUT/direct" --direct --check "$OUT/results"
python3 -B summary.py "$OUT/results" "$OUT/direct"
```

The scripts use one worker by default. We used three inside one memory-limited batch. Compare move order, digests and scores exactly. The planner timings and the CPU test depend on the machine.

To repeat the real-time runs, install the Chromium used by the project tests, then start a fresh batch. A browser may return a shallower choice when the deadline expires. Use each run's own records when checking those decisions.

```bash
d="$OUT/clock"
mkdir "$d"
node visible.cjs "$OLD" "$NEW" eleven "$d" play >"$d/played.jsonl"
node visible.cjs "$OLD" "$NEW" eleven "$d" check >"$d/verified.jsonl"
cmp "$d/played.jsonl" "$d/verified.jsonl"
python3 -B live.py "$d" eleven
```
