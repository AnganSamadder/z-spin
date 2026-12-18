# Repeat the release checks

Use a source copy and the [build instructions](build.md). Keep the work folder on disk. These examples run from the built `tetris/` folder in Bash with the matching WebAssembly. Allow extra time for the browser checks. Run one at a time.

## Independent checks

The [rule script](independent.sh) runs the small reference implementations in [test/oracle](../../../tetris/test/oracle). Some share the host’s state representation, kicks for half turns or data capture. The cell tests implement their own movement, clearing and score calculations. They can catch disagreements between the engine and the host. They can't rule out a common mistake in the rules.

| Test | Checks |
|---|---|
| [Interruptions](independent/interrupted.json) | 384 games, 19,639 placements, 5,837 gravity interruptions and 3,960 stale replies. No failed proofs or spin disagreements. All six preview counts. |
| [Strong games](independent/strong.json) | 240 games including 72 duels, 32,228 placements and 103,483 commands. |
| [Max games](independent/max.json) | 80 games including 24 duels, 10,699 placements and 34,414 commands. |
| [Live duel rules](independent/rush.jsonl) | 48 simulated games, 10,567 placements, 34,055 commands. Checked packet arrivals, scores and attack totals at different speeds. |
| [Goal finder](independent/endings.json) | 25,000 positions checked after considering 2,333,805 placements. Offered 12,214 goal moves, including 3,728 perfect clears. A move can meet more than one goal. |
| [One or two moves](independent/danger.json) | Checked 328 playable positions from 384 starts with at least three previews, including eight with a blocked solution. |
| [Short queue guard](independent/guard.json) | Checked 332 playable positions from 384 starts with fewer than three previews. The verifier checks that the recommended line has space for all required next pieces. |

```sh
set -eu
d=../docs/validation/release
work=$(mktemp -d "$HOME/z-spin-test.XXXXXXXX")
bash "$d/independent.sh" "$work/independent" >"$work/test.log" 2>&1
diff -r "$work/independent" "$d/independent"
```

## Recheck saved sessions

The [browser schedule](live.py) saves a game, command-line options and timing record in each subdirectory. For a quick check, read the recorded files and produce the [timing report](report.json) without opening a browser. Then verify every game and decision without a clock. The last step takes longer.

```sh
set -eu
d=../docs/validation/release
work=$(mktemp -d "$HOME/z-spin-verify.XXXXXXXX")
python3 -B "$d/live.py" "$d/runs" --check
python3 -B "$d/summarize.py" "$d/runs/live.jsonl" >"$work/report.json"
cmp "$work/report.json" "$d/report.json"
node "$d/review-live.cjs" "$d/runs" >"$work/verified.json"
cmp "$work/verified.json" "$d/live-verified.json"
```

That last comparison needs the same game and profiles. The [two forks](TWO.md) have a separate command to play out the differences.

## Measure the browser again

Use a new output directory. Close other performance tests before taking timings. A live browser can legitimately choose other legal moves and produce different frame intervals.

```sh
set -eu
d=../docs/validation/release
work=$(mktemp -d "$HOME/z-spin-live.XXXXXXXX")
python3 -B "$d/live.py" "$work/runs"
python3 -B "$d/live.py" "$work/runs" --check
python3 -B "$d/summarize.py" "$work/runs/live.jsonl"
node "$d/review-live.cjs" "$work/runs" >"$work/checked.json"
```

Use `--group normal` with both `live.py` invocations for the five default-speed trials alone. The combined file for the last two commands is produced only for a full run. The runner checks records before resuming and rejects a partly written trial. Save any such trial separately before rerunning that case. A changed build needs its own output directory.

To [copy positions](../diagnostics/README.md) in each browser, run the following from the same folder after installing the three browsers.

```sh
set -eu
d=../docs/validation/release
work=$(mktemp -d "$HOME/z-spin-copied.XXXXXXXX")
for browser in chromium firefox webkit; do
  for method in file site; do
    name="$browser-$method.jsonl"
    ZSPIN_BROWSER="$browser" node "$d/../diagnostics/positions.cjs" "$method" >"$work/$name"
    cmp "$work/$name" "$d/exported/$name"
  done
done
```

Each test disables the clipboard API on its own page to exercise the download path. The command-line tool must reproduce the exported landing and reach a hard drop. Neither the seed nor an unrevealed queue is needed.
