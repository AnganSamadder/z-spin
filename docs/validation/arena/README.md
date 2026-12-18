# Can the two clocks be compared?

The 48-game timing pilot passed the two preselected checks for **average in-game decision cost**. All 7,246 placements replayed. The clocks still differ on individual decisions, and neither program kept earlier search work when a new position arrived. Cold Clear normally benefits from retaining that work. These games tested the clock and the adapters. They cannot establish tournament strength.

## Reproduce the pilot

I ran Z-Spin Versus (`Tempo`) at width 128, depth six and a two-millisecond soft limit on the WebAssembly built for the style validation. The local process and one native bot shared a single logical CPU with one native worker. I used Node 24.19.0 on Linux, an AMD Ryzen 9 7900X3D, CPU 17, niceness 17, and the [pinned opponents](../../research/methods.md#rebuilding-external-comparisons). Other software was running. A new Node process and native bot started for each seat.

The [clock and adjudication rules](../../../tetris/bench/arena.md#timed-native-comparisons) are the same for both tests. Each used seeds 264101–264112 with both seatings, alternating which played first. The game stopped on the first loss or after 350 paired placements. Both sides saw five previews and their own hold, board, chain and remaining public bag. Neither saw the pending attack meter. The relay waited for the native engine to acknowledge a stop before returning its answer to Z-Spin. Both sides had to reach their chosen cells through the game's inputs.

| Opponent and archive | Request delay | Decisions per side | Native / local CPU | Native / local reply time | Over 2 ms, native / local | Wins / draws / losses for Z-Spin |
|---|---:|---:|---:|---:|---:|---:|
| [Cold Clear](pilot-CC1.jsonl.gz) | 1,800 µs | 1,824 | 1.025 | 0.920 | 615 / 1,740 | 21 / 1 / 2 |
| [Cold Clear 2](pilot-CC2.jsonl.gz) | 1,650 µs | 1,799 | 1.046 | 0.955 | 342 / 1,697 | 23 / 0 / 1 |

The CPU window was 0.90–1.10 and the reply window was 0.85–1.15. Native CPU includes initialization through shutdown. The local CPU measure covers the solver call including concurrent V8 work, and excludes startup and the referee. The mean wall times were 2.026 / 2.201 ms and 2.005 / 2.100 ms respectively. A native delay controls when we request the answer. It imposes no deadline. On the local side, the planner stops at safe checkpoints. I retained overruns in both totals. Including the Node host's entire startup would add another 5.45 and 5.66 ms per decision.

There were no invalids or simultaneous deaths. The draw reached the limit. Each opponent saw only twelve distinct streams, so the uncertainty is large. In a separate repeat of earlier timing work six of twelve game outcomes changed on the same settings. The archives store the original controls. Starting again from the seed alone can produce another game.

## Rewind a loss

From `tetris`, the first command recomputes statistics from the stored summaries. The next one checks each game's controls, score, attack accounting, final boards and winner. The last one exports a loss in which Z-Spin played on the left. The positions and moves are real. The display pace is adjustable.

```sh
a=../docs/validation/arena
node bench/timed.cjs "$a/pilot-CC2.jsonl.gz"
node bench/replay.cjs "$a/pilot-CC2.jsonl.gz"
node bench/replay.cjs "$a/pilot-CC2.jsonl.gz" --seed 264106 --seat left --save loss.zspin
```

The archives include the per-game build and trace hashes, aggregate clocks and controls. Before compression I checked the original requests and native replies against an independent grid and reconstructed the bag from visible draws on every turn. That check requires the original raw traces. The compact archives alone cannot reconstruct CPU samples or private engine state.

## Retained search pilots

I repeated the clock check with the [retained setting](../../../tetris/bench/arena.md#keep-earlier-search-work). Both opponents could now carry earlier search work into their next decisions. The native process stopped between moves. The original delay for CC1 stayed at 1,800 µs. CC2 used 1,600 µs. Both builds of Z-Spin used the two-millisecond target. The first pilot covered 24 new sequences, seeds 264201–264224, on CPU 17. I played the same sequences again after changing how Versus attacks.

| Opponent | Versus policy | Decisions per side | Native / local CPU | Native / local time | Z-Spin wins / losses |
| --- | --- | ---: | ---: | ---: | ---: |
| CC1 | [Before](retained-CC1.jsonl.gz) | 3,832 | 0.949 | 0.992 | 44 / 4 |
| CC1 | [After](attack-CC1.jsonl.gz) | 3,250 | 0.940 | 1.017 | 40 / 8 |
| CC2 | [Before](retained-CC2.jsonl.gz) | 3,693 | 0.970 | 1.046 | 43 / 5 |
| CC2 | [After](attack-CC2.jsonl.gz) | 3,103 | 0.956 | 1.057 | 37 / 11 |

All four sets passed the aggregate clock checks. Every game had a valid result, and all 192 games replayed. The lower win counts on both rematches led to a larger test. The first repeat reuses the same seeds and includes uncontrolled scheduling differences. It cannot tell us whether the new policy actually plays worse against either engine. All four compact archives use the same replay and timing commands as the first pilot.

## Two milliseconds, 256 fresh seeds

The change that [helped against our earlier engine](../versus/README.md) gave up five percentage points against CC2. Against CC1 the change was too small to distinguish from chance. These games test Z-Spin's rules, five previews and no incoming meter. They cannot rank the engines under other rules or at longer thinking times.

I used the retained clock and the same four combinations as in the pilots. Seeds 266101–266356 played both ways in each combination. I rotated the order after each group of eight seeds to spread out machine load. Each side had a single CPU. The delays were 1,800 µs for CC1 and 1,600 µs for CC2. All four aggregate clock comparisons passed.

| Opponent and build | Wins / draws / losses | Invalid | Complete seeds | Points and 95% interval | Native / local CPU | Native / local time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| CC1 [before](v16f-CC1.jsonl.gz) | 474 / 0 / 37 | 1 | 255 | 92.75% [90.59, 94.90] | 0.950 | 0.985 |
| CC1 [after](v17b-CC1.jsonl.gz) | 470 / 0 / 38 | 4 | 252 | 92.46% [90.08, 94.64] | 0.938 | 1.033 |
| CC2 [before](v16f-CC2.jsonl.gz) | 432 / 1 / 78 | 1 | 255 | 84.61% [81.47, 87.65] | 0.973 | 1.037 |
| CC2 [after](v17b-CC2.jsonl.gz) | 406 / 0 / 106 | 0 | 256 | 79.30% [75.78, 82.62] | 0.955 | 1.063 |

Raw counts include every attempt. For points, a seed needs both valid games. For the change, a seed needs all four. That left 251 seeds against CC1 and 255 against CC2. The paired changes were 0.00 percentage points against CC1 (95% interval −3.39 to +3.19) and −5.00 against CC2 (−9.51 to −0.29). Each interval uses 10,000 resamples of whole seeds. The intervals are per comparison. Assigning every failed game to either side gives full-schedule changes between −0.98 and 0.00 points against CC1 and between −5.37 and −5.18 against CC2.

The referee rejected three proposed T-spins without a legal grounded rotation and two unreachable landings from CC1. CC2 gave no suggestion once. No failures counted as wins. One draw reached 350 turns. No match ended in simultaneous knockouts. I replayed all 2,042 valid games, including 303,110 locks, from the combined archives and compared those results with the separate runs. The six invalid attempts also have 592 verifiable locks before the failure.

The two-millisecond target cut off most local searches. In the same order as the table above, local replies exceeded two milliseconds on 37,618 / 38,619, 33,093 / 33,670, 42,244 / 43,500 and 34,601 / 35,267 decisions on complete seeds. The native counts were 23,849, 21,452, 18,336 and 15,260. A deadline between batches permits some overrun. The clocks match average costs, with no guarantee that a specific move costs the same on both sides.

From `tetris`, verify the four archives and the paired changes.

```sh
a=../docs/validation/arena
for op in CC1 CC2
do
    for build in v16f v17b
    do
        node bench/timed.cjs "$a/$build-$op.jsonl.gz"
        node bench/replay.cjs "$a/$build-$op.jsonl.gz"
    done
    node bench/change.cjs "$a/v16f-$op.jsonl.gz" "$a/v17b-$op.jsonl.gz"
done
```

## Four milliseconds, two ways to spend them

The newer build scored **2.73 percentage points more against Cold Clear 2**. Against original Cold Clear, the difference was inconclusive. The two matches use Z-Spin's scoring, simultaneous turns, five previews and no incoming meter. Neither result tells us who would win with more time, different rules or each engine's usual client.

I compared two versions of Versus at Max, with the same match host. The earlier version used width 128. The newer one used width 80 and could spend the time it saved checking a few candidate moves against possible future draws. The field evaluator was also faster. These are combined effects. Two calibration batches helped choose the widths. The 256 test seeds (279001–279256) were new.

Both seats played on every seed. Every eight seeds I rotated the order of the four configurations on logical CPU 17. The local planner had a soft four-millisecond deadline and a depth of six. Cold Clear (CC1) had a 2,700 µs delay and Cold Clear 2 (CC2) had 2,520 µs, followed by time to answer. Each could retain earlier work between turns. The cap was 350 turns. A win earned a point, a draw or an invalid game earned half, and the paired bootstrap sampled seeds 10,000 times. No game reached the cap and there were no draws.

| Opponent and build | Wins / losses / invalid | Points and 95% interval | Native / local CPU | Native / local response time | Mean local response |
| --- | ---: | ---: | ---: | ---: | ---: |
| CC1 [earlier](v27plain-CC1.jsonl.gz) | 493 / 17 / 2 | 96.48% [94.92, 97.95] | 1.002 | 1.043 | 2.95 ms |
| CC1 [newer](v27-CC1.jsonl.gz) | 498 / 14 / 0 | 97.27% [95.90, 98.63] | 0.964 | 1.003 | 3.06 ms |
| CC2 [earlier](v27plain-CC2.jsonl.gz) | 480 / 32 / 0 | 93.75% [91.41, 95.70] | 0.997 | 1.065 | 2.95 ms |
| CC2 [newer](v27-CC2.jsonl.gz) | 494 / 18 / 0 | 96.48% [94.73, 98.05] | 0.961 | 1.023 | 3.04 ms |

The cost checks used all valid games. Each aggregate CPU ratio fell in 0.90–1.10 and each response ratio in 0.85–1.15. Individual decisions varied. CC1 versus the newer build had 740 native responses and 9,872 local searches over four milliseconds. For CC2 those counts were 2,023 and 8,896. In the newer build, 95.8% of decisions against CC1 and 95.3% against CC2 reached six placements in the main search. The planner also finished a check past the preview on 37.0% and 38.7% of decisions respectively. It can return a complete main search when the next check runs out of time.

* **CC1.** The paired gain was 0.78 points [−1.37, 2.93]. Without the two incomplete pairs the gain was 0.59 points [−1.57, 2.76]. CC1 proposed a placement with no verified route at seed 279040 and a spin with no verified grounded rotation at 279087. Counting both as wins or losses shifted the estimated gain to 0.59 or 0.98 points.
* **CC2.** The paired gain was 2.73 points [0.20, 5.47]. All four games per seed finished with a verified winner. The intervals treat the two opponents separately and are exploratory.

I checked all 2,048 games against their saved inputs, traces and hashes. The replay referee accounted for 226,790 locks, including 116 before the two invalid suggestions. The [per-game checks](verification27.jsonl.gz) list the build, opponent, seed, side, lock counts, depth, completed checks past the preview, and the two transcript hashes. The four compressed game files contain the recorded moves. From `tetris`, the following commands replay the matches and recalculate the results.

```sh
a=../docs/validation/arena
for op in CC1 CC2
do
    for build in v27plain v27
    do
        node bench/timed.cjs "$a/$build-$op.jsonl.gz"
        node bench/replay.cjs "$a/$build-$op.jsonl.gz"
    done
    node bench/change.cjs --allow-width "$a/v27plain-$op.jsonl.gz" "$a/v27-$op.jsonl.gz"
done
```


## Give the other engines more time

**Original Cold Clear got harder to beat.** It won 14 games at a 12 ms request delay and 39 at 40 ms. Cold Clear 2 won seven and four. The two trials give little reason to expect a smooth strength curve for every engine. Scheduling, retention, resets and the local rules all matter.

For each engine and delay I used 96 new seeds (280001–280096), both seats, 350 turns and no meter. The local deadline was 4 ms. The v32 host used the same Versus build, width 80 and six-piece limit as the newer player above. I rotated the four setups every eight seeds. A retained native opponent could work between requests. A longer request delay can change its search depth and timing. The actual CPU and response ratios below use valid games. These clocks deliberately favor the opponent.

| Opponent and delay | Z-Spin wins / losses / invalid | Points and 95% interval | Native / local CPU | Mean native / local response |
| --- | ---: | ---: | ---: | ---: |
| [CC1, 12 ms](long32-CC1-12000.jsonl.gz) | 176 / 14 / 2 | 92.19% [88.54, 95.57] | 4.14 | 12.31 / 2.99 ms |
| [CC1, 40 ms](long32-CC1-40000.jsonl.gz) | 153 / 39 / 0 | 79.69% [73.96, 85.42] | 13.31 | 40.35 / 3.05 ms |
| [CC2, 12 ms](long32-CC2-12000.jsonl.gz) | 183 / 7 / 2 | 95.83% [92.97, 98.18] | 4.08 | 12.75 / 3.09 ms |
| [CC2, 40 ms](long32-CC2-40000.jsonl.gz) | 188 / 4 / 0 | 97.92% [95.31, 100] | 13.27 | 40.88 / 3.09 ms |

No games drew. Each invalid game earned half a point and stayed in the seed bootstrap. At 12 ms, the referee could not reproduce an opponent suggestion with legal local inputs on CC1 seeds 280005 and 280089 and CC2 seeds 280048 and 280073, all with seats reversed. Counting all four in either direction gives a range of 91.67–92.71% for CC1 and 95.31–96.35% for CC2. An incompatible move in this adapter says little about whether a move works in a different game.

The [verification ledger](verification32.jsonl.gz) covers 101,630 locks across 768 games, including 356 locks before the four incompatible suggestions. I checked the protocol transcripts, reconstructed both boards and replayed the saved moves. To recompute the totals and verify the saved games from `tetris`, run the following loop.

```sh
for series in ../docs/validation/arena/long32-*.jsonl.gz
do
  node bench/timed.cjs "$series"
  node bench/replay.cjs "$series" > /dev/null
done
```


## Longer searches for Lemon Tea and Sold Slear

These are stress tests. Lemon Tea 2 used about **17 times** as much CPU per answer as Z-Spin. Sold Slear used about **25 times** as much. Timing includes the search the opponent could reuse. The results describe this host’s spawn positions, spins, attacks, hold and meter rules. Neither the clock nor the rules establish a world ranking.

In 56 preliminary games, Lemon Tea failed to return usable results in all 16 trials at delays of 3 and 12 ms. I kept those trials separate. In the main experiment I alternated four-seed blocks. Both seats got each seed, five previews and a 350-turn limit. Neither player saw the pending meter. Versus searched up to six layers at width 80 with a 4 ms deadline. Lemon Tea started fresh with 50 ms to answer. Sold Slear used its base champion and 2,048 selections per turn, retaining one session per game. See the [opponent builds](../../research/methods.md) and [timing protocol](../../../tetris/bench/arena.md).

Each row contains 192 games. The complete-pair score uses only seeds with two legal games. The next column includes every game with half a point per invalid, as for a draw. The last column gives the full range if every invalid instead becomes a loss or a win. The 95% intervals resample seeds, keeping the two seats together.

| Build and opponent | W / D / L / invalid | Complete pairs, points | All seeds, points [95%] | Range |
|---|---:|---:|---:|---:|
| [v36 vs Lemon](challenge36-v36-Lemon.jsonl.gz) | 146 / 0 / 42 / 4 | 92, 77.17% | 77.08% [71.35, 82.55] | 76.04–78.13% |
| [v36 vs Sold](challenge36-v36-Sold.jsonl.gz) | 103 / 6 / 68 / 15 | 84, 59.52% | 59.11% [52.86, 65.36] | 55.21–63.02% |
| [v38b vs Lemon](challenge38-v38b-Lemon.jsonl.gz) | 140 / 3 / 47 / 2 | 94, 74.73% | 74.22% [68.49, 79.69] | 73.70–74.74% |
| [v38b vs Sold](challenge38-v38b-Sold.jsonl.gz) | 120 / 3 / 55 / 14 | 84, 69.35% | 66.93% [60.94, 72.92] | 63.28–70.57% |

The [first series](verification36.jsonl.gz) checked 83,736 locks on seeds 283101–283196. The [second](verification38.jsonl.gz) checked 80,216 on 298001–298096. Different seeds preclude treating the change in points as a paired improvement. Three games in the second series lost their process before completion. I saved the partial traces, then finished those scheduled seats on the original settings. These were Sold 298030 left, Sold 298046 right and Lemon 298061 right. Every other seat kept its original result.

```sh
# From tetris
for f in ../docs/validation/arena/challenge3*.jsonl.gz
do
  node bench/timed.cjs "$f"
  node bench/replay.cjs "$f" > /dev/null
done
```

### How an empty row can prevent a move

Five of the 35 invalid games ended before an opponent could supply a move. I tried the other 30 inputs again using the [original turns](rotations/old.jsonl), the [corrected quarter turns](rotations/current.jsonl), then a separate [half-turn experiment](rotations/alternate.jsonl). Each accepted path had to reach the requested cells on the real board and agree with the independent move checker. The respective counts were **0, 11 and 28**. None of these retries changed an original match score.

The first 11 recoveries exposed three errors in the inherited [SRS quarter-turn offsets](https://tetris.wiki/SRS#Wall_Kicks). The game and the Rust planner shared them. For the next 17 I replaced only the direct half-turn offsets with those used in [Sold’s F14 compatibility table](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/src/f14_compat/tables.json). The experiment has its own file version. The regular game keeps Z-Spin’s original half turns.

Two [ceiling cases](rotations/ceiling.jsonl) remained. On seed 298017, the suggested J has to finish on cells 212, 222, 231 and 232, where cell 212 means row 21, column 2. Move left twice and turn counterclockwise. With a ceiling on the pivot at row 20, an early kick above the visible field fails, so the game can try a later kick into the pocket. With hidden rows, that earlier kick succeeds. The rules stop there. The L on 298046 has the same problem. This experiment normalizes the start after hold to the queue origin. It shows a sufficient rule difference without assuming what the other engine did internally.

```sh
# From tetris, using the current host
r=../docs/validation/arena/rotations
OLD=1 node "$r/retry.cjs" ../docs/validation/arena/challenge3*.jsonl.gz | cmp - "$r/old.jsonl"
node "$r/retry.cjs" ../docs/validation/arena/challenge3*.jsonl.gz | cmp - "$r/current.jsonl"
```

For the other two checks, use a disposable copy of the project. Apply [the half-turn experiment](rotations/alternate.patch) at its root, rebuild the engine, then repeat the second command against `alternate.jsonl` and run `ceiling.cjs` with the same inputs. This diagnostic changes the route of an existing classic I tuck. It still reaches the same four cells, but the regular test for a single-row descent fails because the alternate kicks provide a shorter path.


### Playing again with corrected quarter turns

I froze the repaired game as v40 and repeated the long-search challenge on a new set of 96 seeds, 298201–298296. Both seats played each deal. I interleaved the two regular matchups and a third one using the alternative half turns, in blocks of four seeds. Versus had a four-millisecond soft budget, width 80 and six known pieces, with the pending meter hidden. Lemon had a 50 ms request delay and Sold had 2,048 selections. **CPU costs were unequal**. The native engines used 16.8, 25.2 and 25.3 times the local solver CPU per decision in the respective rows. One incomplete Lemon game on 298285 was restarted at the same seat, seed and delay after its process stopped on turn 17.

| Match | W / D / L / invalid | Complete pairs, points | All seeds, points [95%] | Invalid range |
|---|---:|---:|---:|---:|
| [v40 vs Lemon](challenge40-v40-Lemon.jsonl.gz) | 144 / 3 / 43 / 2 | 94, 76.86% | 76.30% [69.79, 82.29] | 75.78–76.82% |
| [v40 vs Sold](challenge40-v40-Sold.jsonl.gz) | 122 / 7 / 53 / 10 | 86, 68.31% | 67.97% [61.20, 74.22] | 65.36–70.57% |
| [Experimental half turns vs Sold](challenge40-v40h-Sold.jsonl.gz) | 122 / 10 / 60 / 0 | 96, 66.15% | 66.15% [59.38, 72.66] | 66.15–66.15% |

[Request and replay checks](verification40.jsonl.gz) covered 136,614 locks, including 2,496 before an invalid endpoint. The two Lemon failures closed their outputs without a suggestion. Sold proposed four unverified T-spins and six other unreachable placements. I repeated all ten on their original fields with the [usual rotations](rotations/retry40-v40.jsonl) and with [the alternative](rotations/retry40-v40h.jsonl). Every recovery needed at least one half turn. In the complete matches under those rules, Sold and Z-Spin played 192 legal games, and Z-Spin won exactly as many as it had in the regular series. Different legal moves can change the entire game.

Run `node bench/timed.cjs` and `node bench/replay.cjs` against each of the first two archives from `tetris`. For the third use the [experimental build](rotations/alternate.patch) as above. The file version `3/alternate-half` prevents accidental playback under the regular rules.

## Put Z-Spin in the other seat

To run a separate local referee against Z-Spin, launch `node bench/tbp-player.cjs` from `tetris`. The [player guide](../../../tetris/bench/tbp-player.md) explains how to send positions, read moves and reset after garbage arrives. `node bench/tbp-check.cjs` starts the same process, checks the offered placements on a reference grid and plays the first suggestion. The integration run covered 429 locks and 985 candidates across four seeds.

In the wider test the [intetrigence referee](https://github.com/seipass/intetrigence/tree/9facacb487e9837e8020e9c5175b10c78b1ffd03) accepted 4,180 placements across 34 search games. Five games ended in forfeits. Half turns and spin credit differ between the two games. A local proof says which commands work here. It doesn't settle what a different referee can reach or score. The [protocol study](tbp-export.tar.gz) keeps the failed cases, the interrupted batch and the fresh games separate. It contains the player patch against v57g, fixtures, the replay checker and the original referee conversations. Check the extracted files with `sha256sum -c SHA256SUMS` inside `tbp-export/`.

