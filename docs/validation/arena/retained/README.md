# Why Z-Spin wins so often at home

**Three rows are coming and you have two rows free.** Try [turn 27 against Cold Clear](examples/README.md) before reading on. Can you stay alive without sending a single row?

With the v121sprint build on Z-Spin’s rules, Versus won **499 of 512 games** against original Cold Clear and **497 of 512** against Cold Clear 2. Both matchups met the agreed checks for average CPU and reply time. Every game ended in a legal loss for one player. The largest differences were in back-to-back attacks, T-spins and especially clear streaks.

The arena matters. Z-Spin chooses moves for the local scoring system. The visitors bring their own assumptions about attacks, spins and timing. On [Otto’s field](../../otto/strata/README.md), even a version of Z-Spin adapted to the other game earned only 27.73% of the points against the neural player. These are local match results. They give us no world ranking.

[Every matchup and timing table](tables.md) · [Check the recordings](REPLAY.md) · [Play the two comebacks](examples/README.md) · [Try to score a spin with the same four cells](cells/README.md)

[Remove the combo rows for both sides](bonus/README.md) and the matchup reverses. On 256 new deals with both seats, Z-Spin won 501 games against Cold Clear 2 with the normal bonus and 69 without it. Both programs kept the same search settings.

## Two ways to escape

In the Cold Clear example the first two clears remove three incoming rows. The next two take care of two more. The fifth finally sends something back. Press **Swap seats** on the same seed to see a 76-turn game go the other way.

In the Cold Clear 2 example one field has 16 rows free. The other has one. A clear stops the rise on that turn, even if attack cannot pay the whole bill. When the player has room for just a few more pieces, stringing clears together buys time. And each new clear can make the next one worth more.

In the repeat, take the 512 games against Cold Clear 2. Give every clear the ordinary value for that many lines, then add each extra reward. The units below are attack rows per 100 pieces, before cancellation.

| Source | Z-Spin | Cold Clear 2 |
|---|---:|---:|
| Ordinary value | 12.88 | 25.99 |
| T-spin premium | 28.33 | 21.21 |
| Back-to-back | 5.87 | 3.14 |
| Perfect clears | 1.05 | 0.09 |
| Combos | 38.21 | 5.04 |
| **Total** | **86.35** | **55.47** |
| Sent after cancellation | 69.45 | 41.88 |

The visitor earned twice as much from ordinary clears. The combo difference alone was larger than the gap in total attack. Totals use unrounded values. The same pattern occurs in the [larger sample](tables.md#where-the-attack-came-from). This accounting describes the moves chosen. Changing the scoring rule would also change later boards and opportunities.

Z-Spin seldom reached the point of starting a turn with more rows ready to enter than it had space. Against Cold Clear 2 that happened in 18 of 512 games. It happened to the visitor in 357 games. Both players could still clear to stay alive, and the visitor did so in 182 of those games. It won four of them. The [definition](tables.md#first-shortage-of-room) counts just the first such turn and respects the game's six-row cap.

## We missed the clock on the main test

We ran the same bag and garbage seeds in both directions, alternating the order of the seats. Both sides knew the next five pieces, their field and Hold. The pending garbage meter was hidden from both searches. The visitor ran on one native thread. It could keep useful work from an earlier turn. The referee suspended it between decisions. Each game began with a fresh process and stopped by 350 turns. The [clock](../../../../tetris/bench/arena.md) counts earlier work and separates startup.

The main build was v79w. We set the delays with pilots and kept them fixed for [the main sample](PLAN.md). For each opponent, CPU per decision had to fall within 10% of ours and reply time within 15%, averaged over intact pairs. The visitors used 78.6% and 89.1% as much CPU as Z-Spin. Both missed. Reporting those scores as equal-time wins would overstate the result.

I gave the visitors longer in a [separate test](CLOCK.md). Both CPU ratios then came within 1% of parity. A third series gave each visitor 9 ms before requesting an answer, about three times as much CPU. Finally I used the original delays on the reserved v121sprint repeat. That build was faster. In the table, 100% means Z-Spin won every game. Brackets give 95% intervals from resampling whole seed pairs. See the [clock table](tables.md#clocks-on-intact-pairs) for exact rates of late or incomplete answers. The local 4 ms target is cooperative.

| Series | Original Cold Clear | Cold Clear 2 | Both within both timing windows? |
|---|---:|---:|---|
| Main · 1,068 seeds each | 98.55% [98.03, 99.02] | 97.41% [96.70, 98.07] | No |
| Longer visitor delays · 1,024 each | 97.61% [96.87, 98.29] | 97.17% [96.38, 97.90] | Yes |
| 9 ms · 256 each | 93.95% [91.80, 95.90] | 98.44% [97.27, 99.41] | No, deliberately |
| v121sprint repeat · 256 each | 97.46% [95.90, 98.63] | 97.07% [95.51, 98.44] | Yes |

These samples have different seeds. Local play can also change with machine load. Comparing two rows does not isolate the effect of a longer time allowance. Measured costs concern the whole sample, with startup, communication and the Node host reported separately where measurable. Neither implementation has the same overhead on every turn.

## What if neither player can use a half turn?

To keep a placement fixed, we first replaced a direct 180° turn with two 90° turns. When that failed, a search tried every route to those four cells, preserving Hold and any T-spin. Z-Spin needed a direct half turn on 1,979 of its 225,373 placements in the intact primary pairs. In 1,978 cases a quarter-turn path could not reach the cells. In the remaining one, **the cells were reachable but the spin was lost**. We made that one [playable](cells/README.md). No visitor placement in those pairs needed the extra turn.

Even though fewer than one in 100 Z-Spin placements needed that input, it occurred at least once in 1,571 of the 4,258 games. We therefore [played again](TURN-PLAN.md) with the direct turn removed. These were new deals, both seats, with the 9 ms visitor allowance. Every accepted route in the restricted games used quarter turns only.

| 128 pairs per opponent and setting | Usual | Quarter turns only | Paired change, percentage points |
|---|---:|---:|---:|
| Cold Clear | 238 / 256 | 232 / 256 | −2.34 [−7.42, +3.12] |
| Cold Clear 2 | 252 / 256 | 249 / 256 | −1.17 [−3.52, +1.17] |

Both intervals include zero. The [paired results](turns.json) do not rule out a useful advantage, but more than 90% of games still went to Z-Spin under either set of controls. Some other differences, including which spins earn attack, remain.

## Nine disputed endings

The six archives include the calibration games. We checked **1,276,294 accepted placements in 11,632 games** by replaying their traces and commands. Nine of the games have a disputed next move. The checked total includes 582 earlier placements in those games. No invalid move counted as a win. The main score drops both games of an affected pair. For every series the [all-deals range](tables.md#results) also gives each disputed game either zero or one point while keeping its legal mate.

Three replies wanted a blocked hold. Six gave no suggestion. It matters which case you look at. On 1292033 the visitor could legally lock 17 ways and none would save it. On 1294535 all 51 legal placements would have kept it alive. We kept the [independent search on all nine boards](tables.md#disputed-endings). A failure to return a proposal cannot be reliably interpreted as a forced loss.

Two attempts at the longer visitor delays ended mid-game during the interruption. The restart kept all 3,035 completed games byte for byte, played only the missing 1,061 seats and preserved both partial attempts separately. Each of the six compressed archives was unpacked and checked again on disk. The [reproduction notes](REPLAY.md) include both the archive checks and the commands to run new opponents.

