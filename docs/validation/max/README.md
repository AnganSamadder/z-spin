# Where a larger search helps

In Torrent, Z-Spin held on for **255 more pieces on average** when it could consider more continuations. The same change barely affected Climb. On Survival, the middle setting gave no measurable improvement. In both cases the cost of the extra search was substantial.

## First comparison

I used Survival style at Max with five previews in the release host and no deadline. Each search considered up to six placements in the public queue. When the planner was under pressure, it compared several possible first moves by playing on past that queue. Each choice faced the same hypothetical draws. The numbers in the search column give the main beam width, the number of first moves, the width of each follow-up and its extra depth.

| Mode | Search | Mean through 2,000 | Shortest quarter | Extra pieces, 95% interval | Evaluations per lock |
| --- | --- | ---: | ---: | ---: | ---: |
| Torrent | 80 + 3×8×4 → 112 + 5×20×6 | 476.84 → 731.57 | 225.83 → 304.46 | 254.73 [156.94, 353.80] | 38,064 → 103,311 |
| Climb | 80 + 3×8×4 → 112 + 5×20×6 | 199.03 → 199.16 | 186.58 → 187.83 | 0.13 [−2.19, 2.49] | 33,165 → 78,668 |
| Survival | 80 + 3×8×4 → 96 + 4×14×5 | 1,727.10 → 1,719.67 | 926.71 → 884.46 | −7.44 [−97.39, 74.27] | 34,659 → 55,226 |

Each row used seeds 217801–217896, with 10,000 resamples of the 96 game pairs per row. One Torrent game reached the cap in the wider build, up from zero. No Climb game reached it. Survival had 69 finishes in the control and 70 in the wider build. Across all 576 games, the host verified 485,124 locks and 1,562,162 commands. No route failed or required an alternative. These measurements include cached evaluations. At a live deadline, the worker may deliver a shallower result.

From `tetris`, recheck the paired archives.

```sh
d=../docs/validation/max
for mode in torrent climb burst
do
    node bench/compare.cjs "$d/$mode-before.jsonl.gz" "$d/$mode-after.jsonl.gz"
done
```

The two WebAssembly SHA-256 hashes are `1e6a494e090d7652e1ba5ff428272af85fc2a0d74b1287a263f40bc618c16b48` and `ee8700b71841773cc17fe6a468277246a653f19273ff4b8f4ac51047d613733b`. The same upgrade also affected queues of two to four previews. See the [short queue study](../short/README.md).

## After changing the field score

On the newer evaluator, the widest search saved an average of **312 pieces in Torrent** and **128 pieces in Survival** compared with width 80. Survival's gain over the middle setting was less certain. The interval for that difference ran from −17 to +217 pieces. Climb lasted about two extra placements. Its waves arrive every eight placements and become one row taller every forty, so even the wider build usually lost around the fifth increase.

I froze one WebAssembly build for all nine conditions. In each mode, the same 192 seeds (219201–219392) played to a 3,000-piece limit at Max with five previews. The widths 80, 96 and 112 included the corresponding follow-up searches shown above. Every interval below compares with 80 within the same mode. The shortest quarter is the mean of the shortest 48 games in each group. Evaluations include cache hits.

| Mode | Width | Mean | Shortest quarter | Reached 3,000 | Extra pieces, 95% interval | Evaluations per lock |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Torrent | 80 | 843.25 | 310.60 | 0 | — | 37,712 |
| Torrent | 96 | 1,011.14 | 367.77 | 4 | +167.89 [56.88, 280.14] | 63,486 |
| Torrent | 112 | 1,154.79 | 393.67 | 8 | +311.54 [189.89, 437.42] | 101,492 |
| Climb | 80 | 201.99 | 187.79 | 0 | — | 32,817 |
| Climb | 96 | 202.31 | 188.81 | 0 | +0.32 [−1.53, 2.13] | 51,229 |
| Climb | 112 | 203.74 | 191.81 | 0 | +1.76 [−0.05, 3.54] | 76,645 |
| Survival | 80 | 2,278.56 | 771.71 | 108 | — | 34,202 |
| Survival | 96 | 2,309.25 | 784.96 | 111 | +30.69 [−99.14, 160.22] | 54,133 |
| Survival | 112 | 2,406.26 | 907.02 | 122 | +127.70 [13.85, 246.23] | 83,344 |

The host verified 2,037,369 locks and 6,576,257 commands across 1,728 games. No decision was interrupted or needed an alternative. These are exploratory, paired bootstrap intervals without a correction for the six comparisons. On Survival, moving from 80 to 112 saved 26 runs and lost 12 runs that had previously reached 3,000. The search costs more than twice as much work on average. The extra work is optional. Strong and Quick use smaller searches.

To check the archives from `tetris`, run the following commands. The v20 WebAssembly SHA-256 was `fd8a5ec4b410e84041abdce84000fea735e7b6e25ef3dd2198ceee2121b91bbc`.

```sh
d=../docs/validation/max
for mode in torrent climb burst
do
  for arm in middle deeper
  do
    node bench/compare.cjs "$d/v20-$mode-default.jsonl.gz" "$d/v20-$mode-$arm.jsonl.gz"
  done
done
node bench/compare.cjs "$d/v20-burst-middle.jsonl.gz" "$d/v20-burst-deeper.jsonl.gz"
```


The [later test of balanced batches](samples/README.md) isolates how many possible futures to compare for each move, with a separate browser timing check.
