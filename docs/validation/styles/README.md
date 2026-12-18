# Can a style survive pressure and still play its own way?

To see two players handle any deal, open **Replays → Two ways to play → Compare styles**. [Try seed 42](lab/README.md) and watch Combo at piece 25.

The [later paired study](revision.md) compares two engine builds over 7,680 games. This earlier test isolates the effect of switching Practice on.

On Surge, the right-hand player managed 270 four-line clears in its own well during Practice, up from 94 in Auto. The center player went from 66 to 175. The Spin player improved from 595 to 765 scoring spins. All three finished all 64 games under both settings. Against irregular waves, the center player gave up five finishes in exchange for 49 more center-well quads.

I measured the requested well by the actual column of all four locked cells. For 9–0 it is the tenth column from the left. For 6–3 it is the seventh. Each number below is the percentage of all cleared lines that came from a quad in that specific column. A quad in a different column cannot inflate the result.

| Mode | 9–0 Auto → Practice | Change, 95% interval in points | 6–3 Auto → Practice | Change, 95% interval in points |
|---|---:|---:|---:|---:|
| Free play | 99.89 → 99.95 | 0.00 to 0.17 | 99.21 → 99.54 | 0.06 to 0.68 |
| Pulse | 30.97 → 38.87 | 6.09 to 9.75 | 24.03 → 28.00 | 2.41 to 5.47 |
| Surge | 2.26 → 6.54 | 3.53 to 5.03 | 1.59 → 4.24 | 2.14 to 3.16 |
| Survival | 7.63 → 9.89 | 1.58 to 2.96 | 5.85 → 7.41 | 0.87 to 2.24 |

The Spin metric is the number of scoring T-spins per 100 locked pieces. It counts one successful spin regardless of the number of lines.

| Mode | Spin Auto → Practice | Change, 95% interval | Time spent digging, by piece |
|---|---:|---:|---:|
| Free play | 11.92 → 11.93 | 0.00 to 0.01 | 0.02% → 0.00% |
| Pulse | 6.88 → 6.95 | −0.15 to 0.28 | 2.90% → 0.00% |
| Surge | 2.66 → 3.42 | 0.49 to 1.01 | 73.17% → 29.68% |
| Survival | 3.36 → 3.72 | 0.14 to 0.58 | 68.75% → 49.60% |

In Free play, Pulse and Surge every game reached the 350-piece limit. In Survival, finish counts changed from 55 to 56 for 9–0, from 58 to 53 for 6–3 and from 60 to 61 for Spin. Each group had 64 games. The comparison is too small to establish equal strength at longer horizons. Practice allows more holes and garbage before switching to the Survival solver. It also counts an announced rise within the next four pieces against the remaining space.

## Method

I froze the v8 release WebAssembly, used the same five-piece preview, Strong search and no deadline, then paired seeds 254001–254064. Pulse and Surge were the planned style tests. The other two modes checked transfer. Each 95% interval uses 10,000 paired bootstrap samples with replacement. It recomputes the two ratios of totals on each sample. The intervals are for individual comparisons and have no correction for making several. The earlier 48-seed exploration used different settings for recovery and is excluded.

All 530,053 placements across 1,536 games took the first verified choice. The TypeScript game executed 1,684,179 inputs. Run `node docs/validation/styles/report.cjs` from the repository root to check the [original records](games.jsonl.gz) and display the complete paired statistics. From `tetris`, these commands repeat the configurations with the current engine.

```sh
npm run build
for mode in zen pulse surge burst
do
  for profile in Right Center Spin
  do
    for practice in '' --practice
    do
      node bench/play.cjs --profile "$profile" --mode "$mode" --quality strong \
        --limit 350 --previews 5 --budget 0 --games 64 --seed 254001 $practice
    done
  done
done
```
