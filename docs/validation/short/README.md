# Playing with no preview

The following study measures Strong. For the lightest search setting, see [Quick with up to two previews](quick/README.md).

The sixth draw from a seven-piece bag identifies the seventh. That deduction makes an empty hold usable with no preview. It also leaves a piece in reserve that can be swapped on later turns. When several draws remain, the engine prices every possibility. In survival modes it compares up to five first moves on the same hypothetical continuations. The real landing always needs a verified route using the pieces the player can identify.

## What changed

The previous engine averaged **53 pieces** in Survival with the next queue hidden. Adding the deduction and forecasts took the average to **371** over 192 fresh seeds. One seed tied and the other 191 lasted longer. In Blind survival, which also hides the next wave, 190 runs lasted longer, one tied and one ended sooner.

Both versions ran through the TypeScript host and WebAssembly, with the same public information, Strong search and a 1,200-piece cap. The cap gives a lower bound on how long the survivors could play. The intervals use 10,000 paired seed resamples. Each shortest-quarter mean takes the 48 shortest games of its own version. The four comparisons share seeds.

| Mode | Previews | Mean before → after | Shortest quarter | Extra pieces, 95% interval | Reached cap alive |
| --- | ---: | ---: | ---: | ---: | ---: |
| Survival | 0 | 52.77 → 371.36 | 31.02 → 94.33 | 318.59 [278.53, 361.50] | 0 → 3 |
| Blind survival | 0 | 52.30 → 330.19 | 30.42 → 88.98 | 277.90 [242.05, 315.91] | 0 → 4 |
| Survival | 1 | 284.60 → 621.37 | 85.73 → 140.21 | 336.77 [287.95, 386.58] | 2 → 39 |
| Blind survival | 1 | 272.85 → 561.07 | 77.88 → 146.92 | 288.22 [239.86, 338.07] | 1 → 30 |

The 1,536 games verified 488,931 locks and 1,561,440 commands without an alternate target or fault. Search work increased substantially. With no preview, the old planner considered roughly 30 landings per decision. The new one evaluated about 21,600 including hypothetical moves. With one preview the corresponding figures were about 3,840 and 21,300. These runs had no time deadline. A worker that runs out of time keeps the last complete comparison. The experiment measures the whole change and cannot separate the contribution of each part.

## Reproduce

In `tetris`, the first command generates a new sample with the current build. The loop checks the archived December 13 results for seeds 217401–217592. These archives contain one compact game record per line. Each includes a digest of the executed commands, counters and outcome.

```sh
node bench/play.cjs --quality strong --profile Survival --mode burst --previews 0 \
  --limit 1200 --seed 217401 --games 192 > sample.jsonl
d=../docs/validation/short
for pair in zero-burst zero-blind one-burst one-blind
do
    node bench/compare.cjs "$d/$pair-before.jsonl.gz" "$d/$pair-after.jsonl.gz"
done
```

WASM SHA-256 before was `9f2be99eaf42988354ce250538993407995662633024404f411b3790167fccd6` and after was `1e6a494e090d7652e1ba5ff428272af85fc2a0d74b1287a263f40bc618c16b48`. The [deduction tests](../../../tetris/test/deduction.test.cjs) deny the solver and verifier access to concealed pieces. The [independent movement model](../../../tetris/test/oracle/reference.cjs) enumerates legal swaps using the public remainder and resets its uncertainty after the last piece.

## Two to four previews

With two pieces visible, spending some of the search on draws past the queue added 209 pieces on average in Survival. The advantage narrowed with three or four previews. Both engines had the same public information and an initial beam of 24. When the field called for a forecast the second engine compared up to three first moves by playing four more pieces at width eight. With five previews this option already existed.

I used seeds 217701–217796, Strong search and the same 1,200-piece cap. There were 96 pairs per row. The intervals resample seed pairs, with the same streams shared across rows. These 1,152 complete games checked 931,339 locks and 2,974,901 commands. No route failed or used an alternate landing.

| Mode | Previews | Mean before → after | Shortest quarter | Extra pieces, 95% interval | Reached cap alive |
| --- | ---: | ---: | ---: | ---: | ---: |
| Survival | 2 | 616.17 → 825.43 | 126.08 → 247.33 | 209.26 [136.09, 282.35] | 19 → 39 |
| Blind survival | 2 | 545.22 → 736.33 | 109.67 → 175.29 | 191.11 [111.90, 272.31] | 13 → 32 |
| Survival | 3 | 806.07 → 940.75 | 253.58 → 325.33 | 134.68 [66.52, 205.24] | 35 → 57 |
| Blind survival | 3 | 736.58 → 865.59 | 205.50 → 265.17 | 129.01 [69.82, 192.92] | 28 → 44 |
| Survival | 4 | 868.52 → 1016.17 | 270.00 → 478.88 | 147.65 [83.53, 212.01] | 45 → 68 |
| Blind survival | 4 | 826.60 → 918.01 | 238.38 → 306.25 | 91.41 [19.91, 166.68] | 39 → 56 |

The control is the improved build from the first experiment. The next build's WASM SHA-256 is `ee8700b71841773cc17fe6a468277246a653f19273ff4b8f4ac51047d613733b`. To check the rows, repeat the command above with `2-burst 2-blind 3-burst 3-blind 4-burst 4-blind` in the loop.

## Playing at 30 pieces a second

I hid the queue in Survival and alternated which build played each seed first in headless Chromium. On seeds 217601–217632 the mean rose from 50.97 to 313.56 pieces. Thirty-one of the 32 runs lasted longer. The mean gain was 262.59 pieces (95% paired interval 201.56–326.19). Five reached the 600-piece cap, up from zero. The median measured pace after warmup was 29.99 and 29.96 pieces a second.

I saved every replay and checked the placements against full offline search at each actual position. The [earlier build](live-before.jsonl.gz) matched 1,627 of 1,631 choices. The [later one](live-after.jsonl.gz) matched 10,015 of 10,034. All 11,665 locks verified. The provisional move was used 31 and 49 times respectively. In both versions 31 of the 32 games used that fallback on their opening turn. Scheduling can change the answer even on the same seed.

To play one new test and export its recording, use the regular browser benchmark.

```sh
node bench/live.cjs --mode burst --quality strong --previews 0 --pps 30 \
    --limit 600 --seed 217601 --replay live.zspin
```

### Simulated slowdown

I repeated the same browser test with Chromium's CPU throttling set to 4×. The [control](throttled-before.jsonl.gz) averaged 55.03 pieces. The [challenger](throttled-after.jsonl.gz) averaged 298.59. All 32 paired games on seeds 217633–217664 lasted longer, with a mean gain of 243.56 pieces (95% paired interval 180.56–308.13). Zero and five games reached the 600-piece cap. Median warm pace was 29.96 and 29.97 pieces a second. Both builds relied on the provisional move for the first turn of every run. Those choices totaled 32 and 115 across the full games.

The checker replayed all 11,316 locks. The two builds matched the full offline solution on 1,751 of 1,761 and 9,511 of 9,555 locks respectively. Add `--cpu 4` to the command above to run a similar trial. These are Chromium 158.0.8127.107 runs on a desktop with reduced motion. The throttle setting affects browser scheduling and does not reproduce physical phone hardware. Each archive line includes a `replay` object. Save just that object as JSON with a `.zspin` extension to open a recording in the game.

## Can the final shape in a bag buy more time?

The game already keeps track of which shapes are missing. The [next forecast](known/README.md) tried using this knowledge when deciding whether to spend Hold. After the first study, the [second set of deals](known/modern/README.md) failed a requirement for both strengths. The new tests cover the deduction and its hint, and the current search stays in use.
