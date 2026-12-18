# Check the Cold Clear games

The quickest way in is a [playable match](examples/README.md). You can also check a match yourself without either opponent installed. The release keeps the compact replays here and the protocol traffic separately. No opponent executable is in the distribution.

## One recording

Use Node 24.19.0 and npm dependencies in a [historical build](../../history/README.md). Set `V` to the absolute directory containing the builds. Keep the study files in place. Start in this folder and choose a fresh absolute directory on disk for `OUT`.

```sh
set -eu
doc=$PWD
mkdir -p "$OUT"
cd "$V/v79w/tetris"
node bench/timed.cjs "$doc/main-CC1.jsonl.gz" | cmp - "$doc/main-CC1.json"
node bench/replay.cjs "$doc/main-CC1.jsonl.gz" --seed 1291479 --seat left --save "$OUT/1291479.zspin"
```

A compact game has its seating, timing totals, both command streams and an outcome. An invalid result has a fault record. The separate protocol bundle is needed to inspect its prefix. The `-audit.jsonl.gz` files give the number of verified placements in each game and the digests of that game's trace and protocol record.

## Full recordings

Set `RAW` to the absolute path of the release's `dist/evidence/retained` directory. Use a fresh path on a drive with space for the uncompressed data. Return to this directory. This checks the supplied games, even on a different clock. It starts no rival processes.

```sh
cd "$doc"
for stage in pilot main balance headstart repeat turns; do
  game="$V/v79w/tetris"
  if [ "$stage" = repeat ]; then game="$V/v121sprint/tetris"; fi
  bash recheck.sh "$RAW/$stage.tar.zst" "$game" "$OUT/$stage" "$stage" "$V/v79quarters/tetris"
done
```

[The bundle writer](bundle.py) archives all seats, including invalid games. An archive contains the exact schedules, every completed seat's game record, trace and native messages, plus a checksum list. The balance archive also carries the two interrupted attempts and the saved checksums from the pause. [Recheck](recheck.sh) verifies the saved hashes, [rebuilds each archive](series.py), independently [checks the records](verify.cjs) and compares the recovered compact data and summaries. It ignores differences in gzip headers. A match that ends in a disputed move stays disputed. Its accepted moves can still be checked.

## Calculations

Run these in the study folder. The first three recompute the score and timing checks, the attack and movement rates and the effect of allowing direct half turns. Use v79w for the primary run and the two clock follow-ups, v121sprint for the repeat, and v79quarters for the experimental arm. [This patch](quarters.patch) shows how the experimental arm differs from v79w.

```sh
cd "$doc"
python3 -B describe.py main balance headstart repeat | cmp - retained-full.json
python3 -B describe.py halves quarters | cmp - halves-and-quarters.json
python3 -B turns.py | cmp - turns.json
for name in main balance headstart repeat halves quarters; do
  app="$V/v79w/tetris"
  stage="$name"
  case "$name" in
    repeat) app="$V/v121sprint/tetris" ;;
    halves) stage=turns ;;
    quarters) app="$V/v79quarters/tetris"; stage=turns ;;
  esac
  (cd "$app"; node "$doc/account.cjs" "$doc" "$name") > "$OUT/$name-points.json"
  cmp "$name-points.json" "$OUT/$name-points.json"
  (cd "$app"; node "$doc/quarters.cjs" "$doc" "$name") > "$OUT/$name-credit.json"
  cmp "$name-credit.json" "$OUT/$name-credit.json"
  node disputes.cjs "$app" "$OUT/$stage" "$name" > "$OUT/$name-disputes.jsonl"
  cmp "$name-disputes.jsonl" "$OUT/$name-disputes.jsonl"
done
```

[The attack check](account.cjs) uses the local rules and observed exchanges. [The substitution check](quarters.cjs) holds the target cells, Hold choice and awarded T-spin fixed. [The last-move analysis](disputes.cjs) follows each disputed prefix with the original evaluator switched off, then checks the legal landings available to the visitor.

## New matches

The [original calibration](PLAN.md), [clock follow-ups](CLOCK.md) and [rotation experiment](TURN-PLAN.md) describe different questions. Preserve the pilot results and the final clocks even when the later comparisons miss their timing windows.

I used Linux on an AMD Ryzen 9 7900X3D. A Node host and one native worker shared logical CPU 17. Other processes were active on the same computer. The local search targeted 4 ms. The relay uses the [retained clock](../../../../tetris/bench/arena.md#keep-earlier-search-work) and pauses the native search while the opponent plays. See [the opponent builds](../../../research/methods.md#rebuilding-external-comparisons) for versions and build inputs. Set `NATIVE_CC1` and `NATIVE_CC2` to absolute paths of your own builds. The runner checks [the binary hashes](PLAN.md#binary-hashes), so a compiler or dependency change can require a new plan and timing pilot. Never use the original results directory for new games.

```sh
export NATIVE_CC1 NATIVE_CC2 RAYON_NUM_THREADS=1
folder="$OUT/new"
for stage in pilot main balance headstart repeat turns; do
  game="$V/v79w/tetris"
  if [ "$stage" = repeat ]; then game="$V/v121sprint/tetris"; fi
  set --
  if [ "$stage" = turns ]; then set -- --quarters "$V/v79quarters/tetris"; fi
  nice -n 17 python3 -Bu series.py "$stage" "$game" "$folder/data" "$folder/compact" "$@"
  python3 -Bu series.py "$stage" "$game" "$folder/data" "$folder/compact" "$@" --check
done
```

Each pilot can change the delays used in the new primary and repeat series. Running at the same delay twice can give different inputs because the winner of a search can change in the final fraction of a millisecond. New games are a replication of the test, with their own clocks and outcomes. The byte comparisons above apply to the preserved games.
## Rebuild the tables

To check the arithmetic and row totals, run the following from the study folder. The second check compares each compressed archive with the distributed version.

```sh
python3 -B ledger.py | cmp - tables.md
(cd "$RAW" && sha256sum --quiet -c "$doc/raw.sha256")
```
