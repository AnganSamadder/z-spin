# Teach the player the new rule

Against Cold Clear 2, Z-Spin scored **19.06%** when it expected a reward for consecutive clears and **81.25%** when it knew that reward was gone. Both versions played under the same rule. The referee paid no combo bonus to either player.

In the [first experiment](../bonus/README.md) removing that reward reversed two matchups. Z-Spin went on building streaks anyway. This time we changed its mind. Two places in the planner mattered. It could spend imaginary attack to cancel a threat, and it could give itself credit for a streak it was still building at the end of its search.

Only Z-Spin got to adapt. Cold Clear and Cold Clear 2 used the same unmodified builds throughout. This experiment measures how costly it is for Z-Spin to misunderstand one rule. It says little about a contest where both engines know the rules equally well. The regular game still pays combo bonuses.

## What changed

* **Stock** plays the regular Max Versus strategy from v121sprint.
* **Rows** sets the combo component of predicted attack to zero, including for cancellation.
* **Aligned** also stops valuing an unfinished streak at 20 units per link, capped at six. Forty units buy one row of immediate attack.
* **Chains** starts with Aligned and favors back-to-back clears, T setups, wells within reach of an I and quads. It spends cleared lines more freely. Five weights changed together.

The [plan](PLAN.md) names Stock versus Aligned as the main test. The [build script](build.py) lists every change. It reproduced the previous Stock binary byte for byte. Each player saw five previews, could keep 80 positions per layer and could search six layers within a cooperative four millisecond budget. Pending attacks were hidden. We swapped seats for each of 160 deals, rotated the order of the builds and capped play at 350 pieces per side. Both opponents could keep their search between turns under the [retained clock](../README.md).

## Two rematches on fresh deals

A win is one point and a draw is half. For each opponent, use the same deals on both sides of the comparison. Drop the whole deal if either version has an invalid game in either seat.

| Opponent | Intact deals | Stock | Aligned | Gain in points per 100 games, 97.5% interval | Better / tied / worse deals |
|---|---:|---:|---:|---:|---:|
| Cold Clear | 159 | 44.03% | 95.60% | +51.57 [45.44, 57.86] | 129 / 27 / 3 |
| Cold Clear 2 | 160 | 19.06% | 81.25% | +62.19 [55.94, 68.28] | 138 / 21 / 1 |

Both clear the planned tests, including the clock checks. Both scores crossed 50%. The intervals resample whole deals 20,000 times. Including all games and assigning the one missing score first to one player and then the other gives +51.25 to +51.56 points against Cold Clear. The second series had no missing scores. The [comparison](comparison.json) includes every changed deal. A clocked game can play out differently on a repeat.

## Where the attack came from

Against Cold Clear 2, Stock made it to at least the third clear in a row on **30.09 of every 100 pieces**. Aligned did so just **1.75** times. Ordinary clears earned twice as much attack. Bonus rows from spins and back-to-back clears rose too. The referee never paid a single combo row.

Each entry is per 100 pieces placed by Z-Spin across intact deals for that build. The spin column counts **extra** attack over the ordinary value of the same clear. Attack pays down incoming rows first. The rest goes to the opponent. Rounding can leave a hundredth of a row.

| Opponent | Build | Third clear or later | Ordinary | Spins | Back-to-back | Empty board | Attack | Canceled | Sent | Risen |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Cold Clear | [Stock](stock-points.json) | 29.01 | 11.95 | 24.66 | 3.92 | 0.32 | 40.86 | 8.16 | 32.70 | 34.53 |
| | [Rows](rows-points.json) | 1.89 | 23.37 | 32.81 | 8.29 | 0.33 | 64.80 | 6.85 | 57.95 | 24.17 |
| | [Aligned](aligned-points.json) | 0.95 | 24.41 | 33.23 | 9.17 | 0.38 | 67.18 | 5.96 | 61.22 | 24.34 |
| | [Chains](chains-points.json) | 1.12 | 25.60 | 32.52 | 10.01 | 0.43 | 68.56 | 5.99 | 62.57 | 24.46 |
| Cold Clear 2 | Stock | 30.09 | 12.01 | 23.72 | 3.58 | 0.29 | 39.60 | 9.68 | 29.92 | 44.12 |
| | Rows | 2.91 | 23.02 | 31.92 | 6.85 | 0.32 | 62.10 | 8.78 | 53.32 | 34.62 |
| | Aligned | 1.75 | 24.98 | 32.69 | 7.88 | 0.24 | 65.79 | 8.31 | 57.47 | 33.31 |
| | Chains | 2.01 | 25.58 | 32.11 | 8.46 | 0.25 | 66.40 | 8.13 | 58.27 | 33.17 |

Against Cold Clear 2, fixing the attack arithmetic alone bought 49.69 points per 100 games [43.44, 55.78]. Removing the value of an unfinished streak bought another 12.50 [6.72, 18.28]. The same second change against the original Cold Clear gave +1.58 [−2.22, 5.38] and missed a clock check. These are exploratory 95% intervals. The games also ended at different times. These rates describe how the resulting games looked, without isolating the effect of each type of clear.

## All 2,560 games

Each row includes all 320 starts. The times are means in milliseconds per decision on intact deals. In each pair Z-Spin comes first. The last two columns divide the visitor's cost by Z-Spin's. Planned windows were 0.90–1.10 for CPU and 0.85–1.15 for reply time. The two misses are marked. The full [clock report](clocks.json) separates setup, shutdown, transport and search. These averages allow individual turns to overrun.

| Opponent | Version | Wins / draws / losses / invalid | CPU ms | Reply ms | CPU ratio | Reply ratio |
|---|---|---:|---:|---:|---:|---:|
| Cold Clear | [Stock](stock-CC1.json) | 136 / 10 / 174 / 0 | 2.945 / 2.882 | 2.972 / 3.017 | 0.97854 | 1.01541 |
| | [Rows](rows-CC1.json) | 300 / 0 / 19 / 1 | 3.207 / 2.852 | 3.237 / 3.102 | **0.88931** | 0.95827 |
| | [Aligned](aligned-CC1.json) | 305 / 0 / 14 / 1 | 3.034 / 2.845 | 3.064 / 3.126 | 0.93777 | 1.02030 |
| | [Chains](chains-CC1.json) | 313 / 1 / 5 / 1 | 2.991 / 2.840 | 3.022 / 3.130 | 0.94926 | 1.03575 |
| Cold Clear 2 | [Stock](stock-CC2.json) | 60 / 2 / 258 / 0 | 2.974 / 3.137 | 3.001 / 3.377 | 1.05481 | 1.12526 |
| | [Rows](rows-CC2.json) | 220 / 0 / 100 / 0 | 3.237 / 3.193 | 3.267 / 3.494 | 0.98643 | 1.06956 |
| | [Aligned](aligned-CC2.json) | 259 / 2 / 59 / 0 | 3.044 / 3.173 | 3.073 / 3.486 | 1.04239 | 1.13434 |
| | [Chains](chains-CC2.json) | 281 / 0 / 39 / 0 | 3.008 / 3.173 | 3.037 / 3.495 | 1.05480 | **1.15048** |

Chains scored highest against both opponents. Its second clock ratio against Cold Clear 2 narrowly exceeds the limit. These extra games suggest another experiment with both opponents adapted to the rule.

## Three rulings to inspect

Cold Clear offered no move for the O on [2840027, turn 58](aligned-disputes.jsonl). It tried to bring a blocked O out of hold on [2840130, turn 79](chains-disputes.jsonl) and [2840132, turn 39](rows-disputes.jsonl). The local rules found 35, 17 and 17 legal placements respectively, all losing. All three games still count as invalid.

The [reproduction guide](REPLAY.md) covers the scoring controls, 32 smoke games, independent replay, clock reconstruction and the compressed transcript archive. The 2,557 valid games cover 372,036 placements and 1,238,595 commands from the two sides combined. The referee checked the incomplete games too.
