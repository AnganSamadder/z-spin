# Do quicker decisions reach the board?

In eight headless Chromium runs, the optimized worker matched an unrestricted search on all 1,920 choices. The previous worker fell back six times. Four of those moves differed from the unrestricted choice. This is a short check on one machine and one seed. A busier computer or shorter deadline can change the result.

The [earlier browser runs](before.jsonl) and [later runs](after.jsonl) each cover 240 placements at each speed in each mode. The first 12 placements count for legality, early fallbacks and agreement. The frame and placement rates omit those 12. The later runs measured 29.94–30.00 pieces per second at a target of 30 and 16.98 at a target of 17. The 95th percentile display interval stayed between 16.7 and 16.8 ms. The page ran at 1,320 × 830 in Chromium 158.0.8127.107 with reduced motion and gravity off. Each run started a fresh browser.

The page downloaded a replay. After verifying the recording, I solved each position again without a deadline. I compared the occupied cells, hold, spin and input sequence. This tests the actual position on each turn, even after a fallback changes the rest of the game.

## Time in WebAssembly

The [timing data](time78.json) includes the two SHA-256 digests, CPU, batch order and raw sample pairs. Node 24.19.0 ran the release modules on the same position traces. Each batch averaged 12 calls. The builds alternated order over four warm-ups and 26 recorded pairs per group. The percentages below are medians of the paired time savings. The two time columns are separate medians.

| Search | Earlier, ms | Later, ms | Time saved |
|---|---:|---:|---:|
| Survival, width 24 | 0.840 | 0.668 | 17.6% |
| Survival, width 80 | 2.060 | 1.677 | 20.2% |
| Versus, width 48 | 1.285 | 0.940 | 26.4% |
| Versus, width 80 | 1.936 | 1.465 | 26.0% |
| Classic balanced | 0.042 | 0.043 | −0.2% |

The [output comparison](diff78.json) covers all eleven policies including the classic recovery behavior. The two builds returned identical answers on 66,639 requests, including 708 simulated interruptions, and rejected the same 9,000 invalid requests. The comparison includes candidate order, diagnostic counters and calls to the previous interfaces. The module grew from 166,715 to 177,024 bytes.

## Repeat the browser check on the current build

Run from `tetris` with a local Chromium installation. Use `CHROME_PATH` if the browser lives outside the usual Linux paths. Add `--replay run.zspin` to a single invocation to save a recording under a fresh name.

```sh
npm run build
for mode in burst blind flood zen
do
  profile=Survival
  if [ "$mode" = zen ]; then profile=Tempo; fi
  for speed in 30 17
  do
    node bench/live.cjs --mode "$mode" --pps "$speed" --limit 240 \
      --profile "$profile" --seed 253111 --quality strong
  done
done
```

The two timed builds were local snapshots. The data describes that change. A newer build can make different moves or take a different amount of time.

## Slower browser simulation

I tried the same browser with a CPU slowdown of 1, 4 and 6 using the Chromium DevTools Protocol. Each row includes visible Survival with the Survival player and Free play with Versus, each at 17 and 30 pieces per second. The target was 300 locks per run, seed 253107. All downloads verified. Two of the [earlier runs](slow-before.jsonl) ended before the 300th piece. The [later build](slow-after.jsonl) gave the worker a longer share of a short turn and reused preview canvases and progress meters.

| CPU slowdown | Build | Locks | Shallow fallback | Same move as unlimited time |
|---|---|---:|---:|---:|
| 1× | Earlier | 1,200 | 0 | 1,200 |
| 1× | Later | 1,200 | 0 | 1,200 |
| 4× | Earlier | 1,175 | 410 | 1,041 |
| 4× | Later | 1,200 | 6 | 1,198 |
| 6× | Earlier | 1,133 | 553 | 919 |
| 6× | Later | 1,200 | 100 | 1,169 |

At 6×, the earlier Survival run targeting 30 pieces per second reached 24.24. The later build reached 29.96. Some locks landed a frame late. The new code keeps the next target on the same clock. The frame interval at the 99th percentile was 16.8 ms for eleven of the twelve later runs and 33.4 ms for the other one. These are emulated slowdowns on one machine. A phone can have different graphics, power and scheduling limits.

To repeat one case from `tetris`, run the following after building. Omit `--cpu` for regular speed. The timing fields count from the start of the decision. `firstMs` ends at the first verified route and `chosenMs` at the answer actually used. `verificationMs` covers the main thread's route checks. A shallow fallback can make the same choice as a deeper search.

```sh
node bench/live.cjs --profile Survival --mode burst --quality strong \
  --seed 253107 --limit 300 --pps 30 --cpu 6
```

## Can the game use the stronger reply?

I ran 120 more games on the same machine while other experiments were active. The [per-game measurements](delivery.jsonl.gz) cover 25,313 verified placements and 83,570 commands. Each row below pools one build's placements. The last two columns show medians of per-game rates and of the 95th percentile gap between placements. The first 12 placements count for the checks and are omitted from warm speed measurements.

| Mode and throttle | Build | Used provisional move | Marked late | Pieces/s | Gap p95, ms |
|---|---|---:|---:|---:|---:|
| Survival, 1× | v22timed | 7 / 900 | 12 | 30.00 | 37.8 |
| Survival, 1× | v23 | 0 / 900 | 15 | 29.90 | 49.9 |
| Survival, 4× | v22timed | 48 / 1,800 | 55 | 30.00 | 39.4 |
| Survival, 4× | v23 | 34 / 1,800 | 59 | 30.00 | 37.5 |
| Survival, 6× | v22timed | 633 / 1,800 | 633 | 29.90 | 38.0 |
| Survival, 6× | v23 | 97 / 1,800 | 399 | 30.02 | 40.5 |
| Live duel, 1× | v22timed | 12 / 1,568 | 12 | 29.99 | 50.0 |
| Live duel, 1× | v23 | 0 / 1,577 | 0 | 29.99 | 43.0 |
| Live duel, 4× | v22timed | 435 / 3,473 | 435 | 29.88 | 42.5 |
| Live duel, 4× | v23 | 70 / 3,350 | 308 | 29.98 | 38.7 |
| Live duel, 6× | v22timed | 1,647 / 2,975 | 1,647 | 27.45 | 48.3 |
| Live duel, 6× | v23 | 373 / 3,370 | 2,206 | 29.95 | 43.5 |

A provisional move is the worker's early reply. A final reply can still come from a search cut short by its deadline. The game marks a decision late when the final reply misses the intended time, never arrives, or reports an interrupted search. v23 allows a verified improvement until the frame that actually places a piece. This explains how Live duel could use fewer provisional moves under 6× throttling even as its count of late replies rose. The longer 95th percentile gap for ordinary solo play also deserves attention.

Solo used Max Survival in the mode called `burst` in the benchmark. At 6× the move agreed with a fresh unlimited-time search on 1,754 of 1,800 placements, up from 1,556. This counts the landing, hold and spin on the field actually reached. Live duel used two Strong Tempo players. Its totals include both seats and vary because play changes the length of a game. Live runs check replay legality and attack timing. They have no offline move comparison.

The target was 30 pieces/s through 150 left placements. I alternated builds on seeds 269501–269512 at 4× and 6× and 269521–269526 without throttling. Each run started Chromium anew. Throttling approximates contention. It cannot predict frame times on a particular phone. Both builds used the same replay check for a hold after an earlier input. The current harness also saves rejected downloads and measures interruptions and alternative routes separately.

## Scoring the same field faster

The new scorer cut a typical Strong search in Torrent from 2.90 ms to 1.74 ms on this machine. I checked the changes against v26 after the new Versus search landed. The trial here is v27. Both use the same search limits. The changes pack the ten column heights, reuse scratch space, and combine repeated checks of the same rows when measuring cover above a hole. They leave the choice of features and their weights intact.

| Player and test | Before, ms | After, ms | Median saving in pairs |
|---|---:|---:|---:|
| Survival Strong, Torrent | 2.903 | 1.735 | 39.8% |
| Survival Max, Torrent | 10.554 | 6.768 | 39.3% |
| Survival Max, Survival | 4.688 | 2.728 | 42.9% |
| Survival Strong, Climb | 2.014 | 1.213 | 39.1% |
| Survival Strong, Blind, no previews | 1.504 | 0.895 | 42.8% |
| Survival Strong, Torrent, reuse off | 4.129 | 2.477 | 36.8% |
| Versus Strong, Torrent | 1.088 | 0.937 | 15.4% |
| Versus Max, Survival | 1.865 | 1.621 | 13.1% |
| Survival Strong, Free play | 0.472 | 0.293 | 37.8% |

For each row I ran four seeds twice in opposite orders through 350 locks or defeat, in Node 24.19 on Linux with one logical CPU. The table gives the median time in the search per lock across those eight paired runs. The savings use the median of the paired ratios. These measurements exclude rendering, routing and the wait for a worker. Versus played on a single board here, without an opponent. Winning a duel requires a separate test.

The [72 game pairs](scoring/games.jsonl) agreed on commands, events, planner responses and final results across 20,712 decisions per build. The [fixed inputs](scoring/sample.jsonl) added 8,520 paired calls. A separate [response check](scoring/diff.json) compared 43,301 planner replies spanning 39,743,324 evaluated placements, plus 267 pressure probes and 267 all-clear searches. No differences appeared. Equivalence applies to these cases at fixed work limits. A live clock can give the faster build another layer.

### Repeat on compatible binaries

From a baseline checkout with dependencies and WASM built, point `candidate` to the second WebAssembly binary. Use compatible bindings. The scripts resolve the host from the working directory. To test a new pair, recapture the positions with the first command in the comment. The archived inputs used here are in [corpus.jsonl.gz](scoring/corpus.jsonl.gz).

```sh
d=docs/validation/latency/scoring
export CORPUS=$(mktemp)
gzip -dc "$d/corpus.jsonl.gz" > "$CORPUS"
# node "$d/bench.cjs" capture > "$CORPUS"
node "$d/diff.cjs" "$candidate" 1600
node "$d/bench.cjs" sample "$candidate" 10 96
node "$d/bench.cjs" games "$candidate" 8 350
rm "$CORPUS"
```

The release build on wasm32 exposed one more issue in an old test. The platform's fractional power calculation on one fixture rounded one representable value away from the compiler's constant. The two fractional checks now allow that single step. Checks of integer features, placements, masks and returned actions remain exact. Use `npm run test:wasm` from `tetris` to exercise the release target.

## Can the larger Max search play live?

The wider Max search delivered the same move as the unconstrained planner in **1,051 of 1,056** ordinary-speed decisions at 30 pieces per second. With sixfold Chromium CPU throttling it matched on 1,035. At ten pieces per second that became 1,053 with the same throttling. In each case the comparison uses the planner's own width. Quality of play is a [separate experiment](../max/README.md#after-changing-the-field-score).

Two builds with the same WebAssembly took turns on seeds 269551–269558. Both played Survival mode and Survival style at Max with five previews and 132 locks per game. The earlier width was 96. The new width was 112. An unrelated focus fix affected the mode picker. No other browser test suite ran alongside this check. Low-priority engine studies were active. The desktop ran headless Chromium 158.0.8127.107. The CPU multiplier is Chromium's simulation and actual devices may behave differently.

| Requested pieces/s | CPU slowdown | Width | Match out of 1,056 | Provisional | Late | Median pieces/s | Median p95 interval |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 30 | 1× | 96 | 1,056 | 1 | 0 | 30.00 | 49.75 ms |
| 30 | 1× | 112 | 1,051 | 0 | 15 | 29.88 | 50.05 ms |
| 30 | 6× | 96 | 1,044 | 25 | 123 | 30.02 | 36.75 ms |
| 30 | 6× | 112 | 1,035 | 40 | 136 | 30.01 | 37.30 ms |
| 10 | 6× | 96 | 1,055 | 4 | 8 | 9.99 | 117.45 ms |
| 10 | 6× | 112 | 1,053 | 3 | 5 | 9.99 | 117.20 ms |

The [48 recordings and measurements](max32.jsonl.gz) cover 6,336 verified placements and 20,186 commands. For every turn, the checker reconstructed the player's position, reran the matching engine without a deadline and compared hold, spin and occupied cells. All agreeing landings also used exactly the same controls. No decision needed an alternative target. A provisional answer can agree with the deeper one. A late final reply can still arrive before the first input. These counts measure different things.

To repeat one run with the current version, use a fresh path for the downloaded recording.

```sh
node bench/live.cjs --mode burst --profile Survival --quality max --previews 5 \
  --pps 30 --cpu 6 --limit 132 --seed 269551 --replay burst-269551.zspin
```


## Put back the rows a piece touched

**Survival used 8.7% less search time in Torrent at Strong and 9.2% less at Max.** The optimization applies when reusing field evaluations. A piece touches at most four rows. The planner temporarily adds the legal piece, evaluates the field and restores those rows. If a row disappears, it restores the entire visible field. The slower, independent placement code still materializes accepted children and runs the root.

I froze the same host and changed only [the evaluation cache](../../../engine/src/planner/memo.rs). The new test compares sibling placements with independent copies of the board. On [26,251 planner requests](masks/diff.json) the binaries returned identical answers at fixed work, including pressure, blocked spawns, completed layers and reuse counts. I also checked 160 pressure queries and 160 perfect-clear searches.

| Mode and search | Paired median search time change | Paired median change in each game's 95th percentile |
| --- | ---: | ---: |
| Torrent, Strong | −8.73% | −11.31% |
| Torrent, Max | −9.17% | −9.59% |
| Survival, Max | −7.55% | −7.99% |
| Climb, Strong | −8.28% | −8.89% |
| Blind, Strong with no preview | −6.10% | −7.19% |
| Torrent, reuse disabled | −0.20% | +0.26% |

The [whole-game records](masks/games.jsonl) cover 216 pairs and 29,440 decisions per binary in Node. Each of nine conditions uses twelve seeds, each repeated with the order reversed and a 144-piece cap. [Another 14,400 fixed requests](masks/sample.jsonl) compared the same positions directly. The shared machine ran other work. Small differences in the controls and single-game tails can reflect scheduling. A live deadline can change the decision by letting an extra layer finish.

The [compatible binary procedure](#repeat-on-compatible-binaries) also applies to these v33 and v34 builds. Use `960` for the differential check, `20 80` for the sample, and `24 144` for games. The first line in each file identifies both binaries and the input corpus. Later builds add another exported function for replay exercises. Rebuild the bindings with their own binary.

