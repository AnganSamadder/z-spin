# What another four pieces bought

The extra search kept 149 of 160 Flood games alive through piece 2,000. The same engine with a one-draw forecast finished 76. Doubling the beam from 24 to 48 finished 133. All three configurations used the same five previews, hold rules, seven-bag draws, garbage streams and release WebAssembly. The TypeScript game applied every command. The [raw totals and paired comparisons](summary.json) cover 2,181,245 verified locks and 7,008,882 inputs. Every first choice passed route verification.

## Fixed limits

The question was whether the gain from the Rust development runner would repeat under the real referee. The primary endpoint was Flood survival through 2,000 locks. A loss on lock 2,000 counts toward the lifetime and fails survival through the cap. Two irregular modes tested whether the result transferred. Survival shows the next amount and arrival. Blind hides both. The game samples the same underlying stream for each.

The comparison uses seeds 252001–252160, separate from the 320-seed Rust confirmation, with no wall-clock deadline. The three configurations use the visible queue plus hold. After ordinary search they evaluate each possible next piece from the public bag. The extra search also compares at most three first moves under the same hypothetical draws and holes, up to four extra pieces each, whenever five or more garbage rows remain. It requires the full preview and no pending duel attack.

| Mode | Width 24 | Width 48 | Width 24 with extra search | Change from 24, percentage points (95% interval) |
|---|---:|---:|---:|---:|
| Flood | 76 | 133 | 149 | +45.6 (+36.9 to +54.4) |
| Survival | 74 | 82 | 99 | +15.6 (+8.1 to +22.5) |
| Blind | 63 | 62 | 79 | +10.0 (+1.9 to +18.1) |

| Mode | Mean gain vs 24, pieces (95% interval) | Mean gain vs 48, pieces (95% interval) | Shortest 40 runs, mean before → after |
|---|---:|---:|---:|
| Flood | +462 (+366 to +559) | +85 (+27 to +148) | 620 → 1,836 |
| Survival | +225 (+125 to +325) | +207 (+115 to +298) | 388 → 604 |
| Blind | +143 (+31 to +255) | +160 (+41 to +280) | 312 → 390 |

Intervals use 10,000 paired resamples of seeds with replacement. Each column's shortest quarter is selected independently. Games stop at the cap. These means cannot estimate unlimited lifetimes. For each mode the extra search considered more placements than width 24 and fewer than width 48. The counts include cached work. Device timings and live deadlines can change which comparisons finish. Each secondary interval describes its own comparison without an adjustment for multiple testing.

## Recompute the tables

The nine compressed JSONL files are the per-game results from the original v5 build. Run the following from `tetris` with Node. The comparison command checks the seed pairs and rejects invalid or partially verified rows. It reports challenger minus control.

```sh
evidence=../docs/validation/continuations
for mode in flood burst blind
do
  for base in control wide
  do
    node bench/compare.cjs "$evidence/$mode-$base.jsonl.gz" "$evidence/$mode-urgent.jsonl.gz"
  done
done
```

To play the same three policies on the current build, run the following from `tetris`. Later search changes may affect new trajectories. The saved data is the reference for the historical result.

```sh
npm run build
for mode in flood burst blind
do
  for variant in control wide urgent
  do
    case "$variant" in
      control) set -- --width 24 --no-continuations ;;
      wide)    set -- --width 48 --no-continuations ;;
      urgent)  set -- --width 24 --continuations ;;
    esac
    node bench/play.cjs --mode "$mode" --profile Survival --quality strong \
      --previews 5 --limit 2000 --seed 252001 --games 160 --budget 0 \
      --no-adaptive "$@" > "$mode-$variant.jsonl"
  done
done
```

## How much does it help to widen early?

A second pass reused these 160 seeds after a separate Rust test on seeds 252501–252756. The new configuration widened the beam from 24 to 64 when the stack reached ten rows or the field held five gray rows. It included the next visible rise in both thresholds if due within six placements. It also ran the extra four-piece search at that earlier trigger. Both players were allowed to finish their work without a clock. The added work varied by mode.

| Mode | Earlier → wider, finishes | Mean pieces gained, 95% interval | Weakest 40, mean before → after | Placements evaluated per lock before → after |
|---|---:|---:|---:|---:|
| Flood | 149 → 160 | +40.9 (+13.5 to +75.5) | 1,836 → 2,000 | 13,521 → 32,081 |
| Survival | 99 → 100 | +2.5 (−77.4 to +85.8) | 604 → 662 | 11,693 → 25,593 |
| Blind | 79 → 84 | +40.4 (−68.0 to +147.0) | 390 → 383 | 11,653 → 18,577 |

The follow-up checked whether widening would transfer to Flood, where the entire weakest quarter now reached the cap. One earlier game lost on the last piece, so ten runs lasted longer while eleven additional games finished. In the irregular modes, the observed gains were smaller than on the separate Rust test. In Blind, 22 new games reached 2,000 but 17 previously successful games stopped earlier. Neither irregular interval here excludes zero.

The [additional totals](adaptive.json) cover 808,761 verified locks and 2,600,096 inputs in the local v6 build. The first move passed every time. A process stopped mid-batch, so I set aside the partial file and ran the complete eight-seed batch again. Each saved table has exactly one record per seed. To recompute these comparisons or play the challenger, run from `tetris`.

```sh
evidence=../docs/validation/continuations
for mode in flood burst blind
do
  node bench/compare.cjs "$evidence/$mode-urgent.jsonl.gz" "$evidence/$mode-early.jsonl.gz"
  node bench/play.cjs --mode "$mode" --profile Survival --quality strong \
    --previews 5 --limit 2000 --seed 252001 --games 160 --budget 0 \
    --continuations --adaptive > "$mode-early.jsonl"
done
```

## Can a small model do this work instead?

The [network experiment](learned/README.md) taught a model to choose among the boards surviving the search. It improved agreement with the larger search. Many of the favorite boards still shared the same first move. Replaying 4,224 games left no convincing survival gain from adding the model. The released player keeps the explicit search.

