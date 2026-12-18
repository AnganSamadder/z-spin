# Replaying the high starts

The [plan](PLAN.md) fixes the selection rule and the two-sided 95% interval for the change in loss rate. Seeds are paired across builds. Both seats stay together. [series.py](tools/series.py) records the starts, search limits, caps, alternation order and checks at the end of each group.

## From stored results

Run this from the directory containing this document. The second line uses Python 3 with the standard library, independent of the runner and its statistics code.

```sh
sha256sum --check --quiet SHA256SUMS
python3 -B verify.py high transfer
```

For each pair of games on the same seed, the script counts the difference in Z-Spin losses. As an additional sensitivity check, it computes an exact two-sided randomization result under exchangeability of build labels within each seed. Each of the two games on one seed gets the same label swap. It also repeats after dropping the *whole* seed if the external search chose the first differing move in either seat. This post hoc subset is descriptive. The principal test uses all seeds and the [declared bootstrap](tools/summarize.py).

For the recording audit, extract `dist/evidence/referee-high.tar.zst` on a disk with room for the uncompressed files. From this directory, set `space` to that extraction directory. The following checks need no referee process.

```sh
(cd "$space" && sha256sum --quiet --check archive.sha256)
python3 -B tools/summarize.py "$space/confirm" "$space/main-repeat" high
python3 -B tools/summarize.py "$space/confirm" "$space/other-repeat" original adjacent lower pressure strong empty
cmp "$space/main-repeat/games.csv" high/games.csv
cmp "$space/main-repeat/results.json" high/results.json
cmp "$space/other-repeat/games.csv" transfer/games.csv
cmp "$space/other-repeat/results.json" transfer/results.json
```

## From the players

1. Extract [v97check](../../../history/README.md). Run `npm ci` inside its `tetris` directory. The original tests used Node 24 on Linux, Python 3, Git and Bubblewrap. Leave the supplied WASM in place. The independent referee and its separate dependencies are only needed to play fresh matches.
2. From this study directory run `bash reproduce.sh /path/to/v97check /path/to/work check`. Supply a new directory on disk, outside any Git checkout. The script verifies the source, makes two local copies, applies the [selected patch](guard.patch) in one and runs the protocol tests. Reuse the same working directory for the next steps.
3. Build [the pinned referee](https://github.com/seipass/intetrigence/tree/9facacb487e9837e8020e9c5175b10c78b1ffd03) as in the [earlier study](../README.md). Set `ARENA` to the absolute path of its release executable and `S2_SPEC` to that checkout's `docs/s2-spec.md`. The original executable had SHA-256 `228a8f04e2f873be4af1f3a597d0bb866a43da9077197ef0064de43d781c1cb4`.
4. Repeat the command in step 2 with `high`, then `transfer` as the final argument. I pinned the entire run to one logical CPU using `taskset -c 15` with `nice -n 19`. Use an available core on your machine. Allow the first run to finish before launching the second. The raw results include a start time, the commands the referee saw and its reported timing of individual moves. Both players use the same absolute paths throughout a repeat. A new path can change the match ID.
5. Compare your reports with [the principal results](high/results.json) and [the transfer results](transfer/results.json). The referee accepts a deterministic flag. Its built-in opponent still reports a timed search and can vary. Timing, game results and exact placements can differ. Replaying stored conversations is a different check from running fresh games.

The confirmation uses [the shared command driver](../scripts/matches.py), [independent review of protocol events](../scripts/check.cjs), [a separate movement implementation](../scripts/grid.cjs) and [a full legal-placement comparison](tools/enumerate.cjs). The recorded candidate is always player slot 1 from the referee's perspective. Z-Spin plays one game from each seat on a given seed.

## Recreating the earlier diagnosis

The raw archive includes the development and illustration records as well. From the study directory, set `work` to the prepared directory in step 2. Export `S2_SPEC` as the absolute path to the pinned `docs/s2-spec.md` in step 3. The independent grid reads those tables even when the referee itself is offline. Run these from inside a subshell so each invocation can find the isolated engine and the shared judge.

```sh
here=$PWD
echo "b9207d40cb58b4cc7ad93a9c258623390037868e0045db6cab794a7b5ed1fe39  $S2_SPEC" | sha256sum --check
(cd "$work/work/tetris" && node "$here/tools/witness.cjs" "$space/base" buffer) > "$work/positions.jsonl"
cmp "$work/positions.jsonl" positions.jsonl
(cd "$work/work/tetris" && node "$here/tools/agree.cjs" "$space/base" dev) > "$work/dev-same.json"
```

[The development variants](variants) are separate replacements for `work/tetris/bench/tbp-player-high.cjs` on top of the patch's command-line dispatch. They have no effect unless the offline player selects the independent referee's rules. The nominal stock player has no such guard. Retain the selected player for confirmation. [The journal](JOURNAL.md) records which comparisons came before the pause and which came after.
