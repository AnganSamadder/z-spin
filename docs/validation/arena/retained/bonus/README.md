# Change one rule and the winner changes

**With the ordinary combo bonus, Z-Spin won 501 games against Cold Clear 2. Without it, Z-Spin won 69.** Both versions played 512 games. The programs were identical in both. I changed how much garbage the referee awarded for consecutive clears, on both boards.

In Z-Spin, a third consecutive clear adds a row of attack. A fifth adds two, a seventh three, a ninth and later clears four. Removing that single source of attack still leaves the points, combos, base attacks, spin and back-to-back credit. A line clear still stops a rise for a turn. The players still plan for their own game. This test shows how much **the existing strategies** rely on the rule. Training or tuning a player for the new rule could change the result.

## Play every deal on both sides

We played Versus at Max with five previews, a 4 ms cooperative budget and retained search. Each player saw only its own field, pieces and chain. Neither knew how many rows were on the way. Each pairing used 256 fresh seeds with both seats, with a limit of 350 placements per board. The [plan](PLAN.md) fixed the rule, order, delays and comparisons before playing. No settings changed during the run.

| Opponent | Combo rows | Z-Spin wins | Draws | Losses | Invalid | CPU ratio | Reply time ratio |
|---|---|---:|---:|---:|---:|---:|---:|
| [Cold Clear](usual-CC1.json) | Normal | 502 | 0 | 10 | 0 | 0.921 | 1.005 |
| [Cold Clear](flat-CC1.json) | None | 203 | 8 | 301 | 0 | 0.974 | 1.013 |
| [Cold Clear 2](usual-CC2.json) | Normal | 501 | 0 | 10 | 1 | 1.028 | 1.131 |
| [Cold Clear 2](flat-CC2.json) | None | 69 | 1 | 442 | 0 | 1.050 | 1.120 |

The ratios compare visitor to Z-Spin on intact pairs. All four groups met the [clock checks](../PLAN.md) on average. The clocks differed on individual turns, including cases that ran past their budgets. Z-Spin interrupted 9,105 searches in the first row and 17,901 in the second. Games were much longer in the second group. [All clock measurements and outcomes](details.json) are available.

I gave a win one point and a draw half a point. Keep only seeds with four legal games against that opponent. Compare the points on the two schedules, resampling whole seeds 10,000 times.

| Opponent | Complete deals | Normal | No combo attack | Change in percentage points, 95% interval |
|---|---:|---:|---:|---:|
| Cold Clear | 256 | 98.05% | 40.43% | −57.62 [−61.82, −53.22] |
| Cold Clear 2 | 255 | 98.04% | 13.43% | −84.61 [−87.84, −81.18] |

Against Cold Clear 2, Z-Spin's score dropped on 247 deals, tied on eight and rose on none. On the [excluded deal](usual-disputes.jsonl) the visitor requested an O from Hold at turn 87. Its spawn was blocked. The S in play could survive in exactly one of the 17 legal landings. I kept that game invalid. Including all 256 deals and giving that game to either player puts the change between −84.47 and −84.28 points. [Paired results](compare.json).

## Where the attack went

The extra rows changed later play. It would be a mistake to subtract the bonus from a recorded score and expect to know the winner. These are actual attacks per 100 placements, before cancellation, on complete pairs.

| Opponent | Rule | Z-Spin from combos | Visitor from combos | Z-Spin total | Visitor total |
|---|---|---:|---:|---:|---:|
| Cold Clear | Normal | 36.86 | 12.40 | 85.83 | 51.72 |
| Cold Clear | No combo attack | 0 | 0 | 40.74 | 49.00 |
| Cold Clear 2 | Normal | 40.86 | 5.39 | 88.17 | 56.70 |
| Cold Clear 2 | No combo attack | 0 | 0 | 37.79 | 60.32 |

Z-Spin kept setting up streaks that no longer paid out. Against Cold Clear 2, **15,189** placements in the modified games would normally have received a bonus. The visitor had just 1,000. Ordinary clears earned the visitor 31.24 rows per 100 placements to Z-Spin's 11.39. See the [normal](usual-points.json) and [modified](flat-points.json) attack counts.

[Controls](controls.json) cover 448 scoring combinations and the first changed attacks across 16 games. The independent verifier checked 331,352 placements across complete games and 172 more in the disputed prefix. I unpacked the full recordings, verified their digests and regenerated the compact tables. The normal game and scoring are unchanged.

[Repeat the test](REPLAY.md) · [The original clock study](../README.md) · [Play a real comeback](../examples/README.md)
