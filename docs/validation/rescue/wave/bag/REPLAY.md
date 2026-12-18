# Repeating the last-spawn test

The [plan](PLAN.md) sets the screening and confirmation rules. I wrote [the trial details](TRIAL.md) after the first screen and before the new games. The original game is v124story. v125safe is the repaired version. Both are [archived here](../../../history/README.md). The WebAssembly in v125bag and v125safe is identical. I corrected a comment about the held piece and added an assertion that the move actually plays the S.

## Check the evidence

Use Python 3.13 with assertions enabled. In this directory run these checks. They read the compressed game tables, recalculate the pilot and confirmation and compare the saved attempts, browser traces and decisions. No compiler or game is needed. The gzip files are line-delimited JSON, one game per line. A changed regular decision includes both complete command lists. A changed early decision includes its witness and a tally of the endings from the rejected move.

```sh
sha256sum --quiet -c SHA256SUMS
python3 -B screen.py pilot pilot
python3 -B confirm.py pilot trial
python3 -B confirm.py fresh trial
python3 -B verify.py
```

## Play the games again

Use Node 24 and install the dependencies for each archived game. `BUILDS` names the absolute directory holding the two version folders. `OUT` must be a fresh directory on disk. Start in this directory. The final number on the screen command and the argument to `--workers` can be 1, 2 or 3. This run used three in one memory-limited batch. No game has a live deadline here. The driver compares both players on the same old positions, alternates which runs first and then plays the new route from a fresh start. The clock is thread CPU around the call to the planner. An observation can cost less than the clock resolution. In particular, zero in a sample means the reported clock did not advance.

```sh
study="$PWD"
old="$BUILDS/v124story/tetris"
game="$BUILDS/v125safe/tetris"
mkdir "$OUT"
cd "$old"
python3 -B "$study/screen.py" pilot "$OUT/pilot" 1
cd "$game"
node "$study/oracle.cjs" "$old" > "$OUT/sweep.json"
cmp "$OUT/sweep.json" "$study/trial/sweep.json"
for phase in examples pilot fresh; do
  python3 -B "$study/confirm.py" "$phase" "$OUT/trial" --old "$old" --workers 1
done
```

[The independent search](oracle.cjs) enumerates all reachable single-piece landings on the 28 boards with apparent misses. It collapses repeats with the same hold use and occupied cells. Spin points cannot change the next wave in solo play. It repeats the enumeration for each second and third decision, saving the sets of spawns that fit at the end of each path. A mask is safe if a single reachable path works for every shape in that mask. We also test whether even one path could save even one shape. The checker tries every nonempty subset, including subsets that would not occur in that particular game.

To reproduce the browser checks, build the standalone game in the **new** archive. Set up the browser dependencies as in [the root README](../../../../../README.md). Run the following from the new `tetris` directory. Each run opens the standalone game from disk. It reconstructs both recordings from the confirmed commands, loads the old loss, jumps to the turn in question and takes control. The first run in each browser uses Hint and plays every button in the line. Autoplay receives the real new piece after each move and can change its mind. The runner checks the download through the game reader. Browser timings and recording timestamps vary across runs.

```sh
npm run build
for name in chromium firefox webkit; do
  ZSPIN_BROWSER="$name" node --require ./test/register.cjs \
    "$study/browser.cjs" "$OUT/desktop"
done
node --require ./test/register.cjs "$study/story.cjs" "$OUT/desktop" > "$OUT/positions.json"
cmp "$OUT/positions.json" "$study/desktop/positions.json"
```

For a source-only comparison, apply [the repair](repair.patch) at the root of v124story with `git apply`, then use the repository build commands. Keep your original archives unchanged for the comparison.


For the [258 comparison games](masked.json) run the following from this study. Each build needs its own installed dependencies. The comparison logs progress on standard error.

```sh
cd "$study"
STUDY="$PWD" node masked-counts.cjs "$BUILDS" masked.json > "$OUT/masked-counts.json"
cmp "$OUT/masked-counts.json" masked-counts.json
```
