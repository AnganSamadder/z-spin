# Reproducing the Sprint study

Use [the v86pre snapshot](../../../../history/README.md) with its original compiled engine. The archive excludes dependencies. On the study machine they were available through a symlink. To use a clean extraction, set WORK to a new directory on disk and GAME to a Z-Spin checkout. Install the v86pre dependencies in a separate folder, then link them. The snapshot has a read-only role in the experiment.

```bash
here="$PWD"
tar --zstd -xf "$GAME/dist/evidence/versions.tar.zst" -C "$WORK" v86pre
export BASE="$WORK/v86pre"
mkdir "$WORK/deps"
cp "$BASE"/tetris/package*.json "$WORK/deps"
(cd "$WORK/deps" && npm ci)
ln -s "$WORK/deps/node_modules" "$BASE/tetris/node_modules"
cp "$here/release/v86pre.sha256" "$BASE/hashes"
(cd "$BASE" && sha256sum --check --quiet hashes)
```

Run the following from this directory. Each build has a private Cargo target. The scripts use CPU 6 and 18 at niceness 19, keep the original dependency symlink and avoid package installation. The busy run intentionally shares the pinned CPUs with the untimed compatibility run. Keep all other timed stages isolated. The final two stages reconstruct missed opportunities, replay the examples and check the records against one another.

```bash
set -euo pipefail
export OUT="$PWD"
export LAB=$(mktemp -d "$HOME/.sprint86.XXXXXXXX")
sha256sum -c --quiet SHA256SUMS
for stage in inspect prepare build check plain primary clocks pages
do
    bash "$OUT/tools/reproduce.sh" "$stage"
done
bash "$OUT/tools/reproduce.sh" variants &
parity=$!
bash "$OUT/tools/reproduce.sh" busy
wait "$parity"
bash "$OUT/tools/reproduce.sh" audit
bash "$OUT/tools/reproduce.sh" summarize
```

The new reports are under `$LAB/results`. Verify the manifest before using the package. Preserve this output separately if needed, then remove only the temporary directory created above. Use a fresh LAB for a fresh run. The frozen script checks that LAB is a physical path with a name matching `/home/*/.sprint86.*`. Keep it short enough for the browser's Unix socket. In the resumed run the first attempt at the pages stage failed before a game started because the temporary socket path was too long. We invoked the same `live.sh` commands with a shorter temporary directory on disk, keeping both CPU assignments and all arguments. The pages stage runs the repository's own headless Chromium benchmark and loads the local build over loopback. It needs the same browser installation as the project tests.

## What is measured

- **Fixed games.** The production TypeScript Player starts an ordinary Sprint round, requests the Sprint profile at the configured strength, calls the release WASM and proves each target before applying the commands. A separate oracle in the game tests checks the exact squares, rows, spin, perfect clear, attack and score. A win on lock 100 must have 40 lines and an empty board. There is no time cut in this measurement. The two arms use the same seed, alternate order, reset caches and start at lock 1. Four development warmups per side are excluded.
- **Live workers.** The built planner worker runs unchanged in a Node worker thread with a message and local WASM loading bridge. The production Pilot controls provisional and full searches and locks on a wall clock. The harness replays exported commands, checks each placement independently and compares the chosen route and lock with an unlimited-time decision at the same observation. `overByMs` compares receipt of the final worker reply with its deadline. A positive value can reflect message delay. `timedOut` means the full search reported interruption. `skipped` means there was no full analysis. Pilot reports fallback and late locks separately. These events can overlap.
- **Delivered game.** The project's `bench/live.cjs` starts the UI, drives its controls, measures actual frames and downloads the replay. It compares each played route and landing to offline planning. Its timing summary skips 12 warmup locks, while incident counts cover the full round. The fourfold slowdown is the benchmark's Chromium throttle. Scheduling and worker throttling depend on the machine.
- **Other settings.** The parity runs compare complete untimed decisions and result digests for every other Sprint strength and preview combination. Separate games compare other profiles and modes. A clone test perturbs private generator state, unseen previews and bag order. Throwing getters then check that the host observation reads none of them.
- **Misses.** A separate native test binary reconstructs the public positions before locks 93, 94 and 95, including hold and bag. It first checks that the two observed transitions agree with the corresponding policy. It enumerates distinct fields and reserves reachable with legal command routes. Each possible first reveal allows its own reply. The second reveal is unknown to that reply. Six-lock reachability uses the existing movement solver with a 100,000-node ceiling and fails the audit on interruption. The actual hidden draw is labeled only after evaluation. The output describes opportunities at the observed positions, conditional on a miss. A move with higher coverage need not win the particular deal.
- **Statistics.** One paired observation per seed. The primary rate has a two-sided 95% Wilson interval per arm. Paired changes use the mean and sample standard error of within-seed differences, with a normal 95% interval. The exact two-sided McNemar test conditions on discordant pairs. Timing tables use nearest-rank percentiles. Search and proof wall times, thread CPU inside the WASM call and end-to-end worker times have different boundaries.

## Development only

The compressed development study includes a trial index, per-deal records, source diffs and diagnostic tables. These are exploratory runs on reused openings. Only the main patch is proposed for application. Some experimental diffs deliberately change other settings or exceed the target latency.

After the prepare and build stages, the following examples regenerate a subset. The first name selects a diff in the archive. The next two arguments select the opening set and the first decision to recompute. Each diff gets a separate private copy.

```bash
bash "$OUT/tools/repeat-dev.sh" hard dev 88
bash "$OUT/tools/repeat-dev.sh" agenda dev2 88
bash "$OUT/tools/repeat-dev.sh" verifysome agendaop 93
bash "$OUT/tools/repeat-dev.sh" limit94 agendaop2 94
bash "$OUT/tools/reproduce.sh" patterns
```

The first 512 deals are a subset of the 2,048-deal development set. The next 3,072 deals are a separate development set. Derived openings replay earlier candidate commands through the lock before the requested decision. The normal Player then plays and verifies the suffix. Commands include the prefix. Suffix CPU, time and work are comparable only from the same starting decision. The exploratory latency columns share the core with another run in some trials.

The 30-pair estimate uses the field and reserve actually selected at 93. It branches over six possible reveals, applies the same v86pre policy at 94 to each, then tries each of five remaining draws with the high-budget movement solver. For trials changing decision 94, use the separate five-draw estimate after the selected 94th placement. These diagnostics reduce deal noise. They are distinct from the primary replay statistic. A blank value means that diagnostic was not run.

The optional patterns stage works backwards from legal final shapes and compares two-piece geometric fits with the engine's movement graph. Its headerless table holds a gap mask, geometric pairs, reachable pairs and straight-entry pairs. The production planner contains no generated deal table.

## Interrupted primary run

The T3 restart at about 00:32 UTC stopped the first process. The compressed output had 1,573 complete pair records and 750 bytes of the next pair. The restored file keeps all complete lines byte for byte, then continues from seed 2141574 with the same release binaries, scripts, settings, arm order and four development warmups per side. The memory pause stopped that process after 454 more complete pairs. [The continuation check](release/continue.py) read those lines and continued from seed 2142028 after both manifests and all frozen tools matched. These timings include three process starts. The single-run command above plays the same deals in the same order.

The [recovery archive](results/recovery.tar.gz) contains the deliberately incomplete gzip stream, the recovery commands and an independent file check. After setting OUT and LAB as above, the following verifies the preserved prefix and compares the visible result, opening and decision hashes for the interrupted record.

```bash
mkdir "$LAB/recovery-check"
tar -xzf "$OUT/results/recovery.tar.gz" -C "$LAB/recovery-check"
nice -n 19 taskset -c 6,18 python "$LAB/recovery-check/verify-recovery.py" "$OUT/results/primary.jsonl.gz"
gzip -dc "$OUT/results/primary.jsonl.gz" | sed -n '1574,2027p' | cmp - "$LAB/recovery-check/second.jsonl"
```

## Later checks

From the study directory, once `ref` and `candidate` exist, the following checks use the published timing results. To check a new browser run instead, pass its results directory to `check-pages.cjs`. The miss script uses the original observations so changes in local clock scheduling cannot affect the example.

```sh
work=$(mktemp -d "$WORK/rejudge.XXXXXXXX")
tar -xzf results/pages.tar.gz -C "$work"
cp results/live*.jsonl "$work"
node release/check-pages.cjs "$LAB" "$work" > "$work/pages.jsonl"
cmp release/pages.jsonl "$work/pages.jsonl"
(cd "$work" && node "$OUT/release/miss.cjs" "$LAB/ref/tetris" "$LAB/candidate/tetris" "$OUT/results/worker8.jsonl.gz" > miss.json)
cmp release/miss.json "$work/miss.json"
```

The [integration check](release/confirm.sh) compares the later v104save and v106sprint snapshots. Give both extracted copies their own dependencies and Rollup bundles. Run with a fresh output directory.

```sh
bash release/confirm.sh "$WORK/v104save" "$WORK/v106sprint" "$WORK/repeat" ../lesson
```

To replay the changed endings from this independent comparison, go to a fresh output directory and set `here` to the absolute path of the late Sprint study. Use the extracted builds from the previous step.

```sh
node "$here/release/switch.cjs" "$WORK/v104save/tetris" "$WORK/v106sprint/tetris" "$here/release/fixed.jsonl.gz" | gzip -n > switch.jsonl.gz
python3 "$here/release/switch.py" switch.jsonl.gz
cmp longest.json "$here/release/longest.json"
```

For each deal where the 100-piece result changed, keep both players on their original paths through their first disagreement. Open each resulting position with an empty cache and finish it with each planner. The two same-player continuations have to reproduce their original moves. Check each additional lock against the independent movement rules. This diagnostic conditions on seeing a change. It cannot estimate how often one policy wins over all deals.

The exceptional deal has its own test. Use a fresh directory again. It reuses the classroom exercise with the bag and actions for seed 2500360. The two identical inputs put every continuation on the new player's board before 93.

```sh
python3 "$here/release/orders.py" "$here/../lesson"
film="$here/release/sprint-2500360-B.zspin"
node check.cjs "$WORK/v104save/tetris" "$WORK/v106sprint/tetris" "$film" "$film" | gzip -n > orders.jsonl.gz
python3 table.py orders.jsonl.gz
cmp orders.jsonl.gz "$here/release/orders.jsonl.gz"
```

