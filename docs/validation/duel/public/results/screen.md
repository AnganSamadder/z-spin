# Three rules advanced to the second development round

On 192 seeds and both seats, each row covers 384 games. Half the seeds used ordinary Tempo, one quarter width 32 and one quarter Tempo without continuations. All arms share the same opponents and seeds. The table shows match points as a percentage and paired changes in percentage points. Intervals use the paired seed bootstrap. This is an exploratory screen of several arms.

| Rule | Win / draw / loss | Points | Change from base [95%] | Change from blind rule [95%] | CPU vs base |
|---|---:|---:|---:|---:|---:|
| Base | 173 / 98 / 113 | 57.81 | — | — | 1.000 |
| One lock | 197 / 86 / 101 | 62.50 | +4.69 [−0.26, +9.64] | +6.51 [+0.65, +12.24] | 1.015 |
| Three locks | 197 / 102 / 85 | 64.58 | +6.77 [+2.08, +11.59] | +3.91 [−1.82, +9.38] | 1.053 |
| Burst only | 180 / 92 / 112 | 58.85 | +1.04 [−3.78, +5.86] | Same as base | 1.007 |
| Own danger | 197 / 98 / 89 | 64.06 | +6.25 [+2.08, +10.29] | +3.52 [−1.69, +8.59] | 1.011 |
| Rival high | 178 / 87 / 119 | 57.68 | −0.13 [−4.17, +3.91] | +16.67 [+11.07, +22.27] | 1.005 |

The always-send preference lost 16.80 pp against base. That explains the apparent advantage of conditioning this rule on the rival's height. Applying the one-lock forecast gained 10.16 pp against ordinary Tempo but lost 5.73 pp against the narrower one. Neither observation establishes a transferable gain.

Across 3,840 games, both sides executed 5,184,510 commands and verified 1,523,642 locks. No route fallback or command failure occurred. All 889 draws were at the cap. Search discarded 148,994,942 hidden, 20,352,998 blocked and 139,299,044 pressure-invalid possibilities. These are internal expansions, distinct from route failures.

See [the full summary](screen.json), [per-game evidence](screen.jsonl.gz), [identical-position costs](screen-cost.json), [feature costs](features-cost.json) and [the second schedule](../plans/selection.json).
