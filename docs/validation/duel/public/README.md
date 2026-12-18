# Can you tell when a rival is about to send?

**Keep the existing Versus player.** In 4,096 games against its own unmodified version, reading the other player's field lifted the score from 50% to 51.43%. That falls just short of the [1.50 percentage points we asked for before the test](plans/criteria.md). On a separate set against two other players, the advantage disappeared.

The score awards one for a win and half for a draw. Ordinary play used the same five previews and the same Strong search. The players sat on both sides of the same 2,048 seeds. Each row represents a separate set of games against the unmodified player. These were simultaneous Duels on the historical [public83 build](../../history/README.md) with 350 exchanges and no time limit per search.

| What our player expected after each lock | Wins | Draws | Losses | Score | CPU µs per decision |
|---|---:|---:|---:|---:|---:|
| No estimate | 1,582 | 932 | 1,582 | 50.00% | 1,726 |
| One row every time | 1,469 | 1,082 | 1,545 | 49.07% | 1,812 |
| Read the opponent | 1,539 | 1,135 | 1,422 | 51.43% | 1,747 |

The [confirmation](results/confirm.json) covered 12,288 games, 5,092,788 verified placements and 17,348,732 commands. The game never needed a substitute target. The gain over ordinary play was 1.4282 points with a 95% paired interval of +0.16 to +2.71. The gain over predicting one row was 2.36 points [+0.59, +4.20]. On a given seat, reading the opponent sometimes cost the player a win. The overall improvement came from losing 160 fewer games while winning 43 fewer and drawing 203 more.

## What the player could see

At the last complete exchange, read the other visible field and the number of rows waiting to rise. Comparing consecutive fields reveals a clear streak. A four-level decision tree uses that streak, ready rows, accessible gaps and signs of a possible T-spin double to estimate the next outgoing packet. The player rounds the estimate and uses it in a private copy of the search. It expects extra rows on 27.2% of turns.

The [observer](scripts/public.cjs) never gets a seed, piece sequence, hidden row, unread input or future gap. The game still proves the actual move on the original field. A forecast cannot change the actual incoming meter. The time measurements include this work through the planning call. The referee, proof, screen and worker delivery are outside the timer.

### How the idea reached the test

1. [Fit and calibration](results/calibration.md) covered 1,200 training games and 600 games on other seeds. On those 600, guessing a constant probability that the opponent would send anything next gave a mean squared probability error of 0.1997. The small tree reduced it to 0.1074. A larger tree achieved 0.0918.
2. [Initial trials](results/screen.md) compared five ways to use the estimates. A [second round](results/selection.md) tested the smaller and larger predictors, alternative triggers and the corresponding controls. The choice reflected cost and performance against both ordinary play and constant estimates.
3. I kept the [frozen selection](plans/freeze.md) after the restart. The [first 5,285 games](results/resume-0036.json) and the [5,493 saved at the second pause](results/resume-0039.json) are overlapping groups. I counted each game once. All of those files matched the [completed schedule](results/confirm-audit.json) byte for byte. I also reran 22 games around the boundaries in the opposite computation order. An independent grid checked [8,984 placements and 30,549 commands](results/boundary.json).

## What changed against other opponents?

Here both scores come from the same seats against the named rival. The paired intervals use 10,000 resamples of whole deals. The two five-preview rows together gave 68.41% with the forecast, 68.46% without it. The 95% interval for the pooled change in points was [−2.88, +2.73].

| Rival | Previews | Seeds | Ordinary | Read opponent | Change in points, 95% interval |
|---|---:|---:|---:|---:|---:|
| [Versus at Max](results/transfer.json) | 5 | 256 | 42.19% | 41.50% | −0.68 [−5.86, +4.39] |
| [Combo](results/transfer.json) | 5 | 256 | 94.73% | 95.31% | +0.59 [−1.66, +2.83] |
| [Versus at Strong](results/one.json) | 1 | 192 | 50.00% | 51.04% | +1.04 [−3.52, +5.73] |
| [Versus at Strong](results/zero.json) | 0 | 192 | 50.00% | 51.69% | +1.69 [−0.52, +3.91] |

With no previews, a small absolute time difference of 4.55 microseconds amounted to an increase of just over 10% in CPU per decision. No short-preview result changes the original decision.


## A forecast mainly prevented losses

I went back to the confirmation games after that decision. With the forecast, 495 losses turned into wins and 466 wins turned into losses. The bigger difference was in the games that reached the cap. A further 440 losses turned into draws, while only 309 draws turned into losses. The table follows the same seat on the same deal across the two policies.

| Ordinary result | Win with forecast | Draw | Loss |
|---|---:|---:|---:|
| Win | 720 | 396 | 466 |
| Draw | 324 | 299 | 309 |
| Loss | 495 | 440 | 647 |

As early as piece 50 the forecast player had lost 124 games, against 172 without it. Each game in that tally still had the same 350-piece limit. The [per-game differences](results/outcomes.json) put the change in average game length at +12.92 exchanges [7.69, 18.12]. The reduction in losses was 3.91 points [2.22, 5.57]. Wins fell by 1.05 points [−0.61, 2.78]. These are descriptive intervals from looking at the games after the primary test.

## Which signals helped?

I ran [seven policies](results/features.json) from both seats on 384 other seeds, 5,376 games in all. Each fitted rule could see a different part of the public field. The same four-level tree from confirmation did well on this sample, and the version using only the meter and recent history did slightly better. Either one might look best on the next sample. Testing several choices on the same 384 deals makes it easier to find a flattering number.

| Opponent information available to the prediction | Score | Points over ordinary play, 95% interval |
|---|---:|---:|
| None, play normally | 50.00% | 0 |
| None, always predict one row | 50.33% | +0.33 [−2.67, +3.39] |
| Ready rows | 50.46% | +0.46 [−2.60, +3.52] |
| Ready rows and stack, including possible drops | 50.07% | +0.07 [−2.99, +3.13] |
| Ready rows and recent history | 54.49% | +4.49 [+1.56, +7.36] |
| Ready rows, stack and recent history, selected tree | 53.91% | +3.91 [+0.98, +6.77] |
| All inputs, including possible drops | 53.39% | +3.39 [+0.39, +6.38] |

The [history features](scripts/features.cjs) include attack size, time since the last attack and estimates of the opponent’s clear streak and back-to-back status. We only get those estimates by watching the public cells and counts over time. A [separate check](results/features-cost.json) compared the inferred counters on 4,388 turns. Neither mismatch counter advanced. The seven games per seat used 2,215,930 verified placements and 7,546,361 inputs in total.

### What if we got the sizes right but guessed the timing?

In 1,200 training games the selected predictor [forecast a positive packet](results/marginal-hist.json) on 26.42% of turns. I assigned the same proportions of zero, one, two and three rows on a fixed schedule based only on the turn number. Over 2,048 new plays of the first half of the confirmation seeds, the schedule actually predicted positive packets 26.21% of the time, versus 27.20% in the games with the forecast.

The scheduled player scored 48.78%. Its counterpart watching the other side scored 50.90% on those same seats. The [paired difference](results/marginal.json) of +2.12 points has a 95% interval of −0.54 to +4.79. The idea that timing alone makes the difference remains open. A turn-based schedule can also accidentally line up with some openings. The number of expanded nodes per placement agreed within 0.3%. The recorded CPU times were 1,336 and 2,169 µs per placement. Most saved games in this half ran before the restart. The schedule ran entirely after it, when the same code was running much faster. Use the paired costs within each stage for speed comparisons.

Across confirmation, transfer, short queues, feature checks and the additional schedule, 25,088 games supplied 9,772,474 checked placements and 33,148,043 commands. Diagnostic runs share some confirmation deals. The confidence interval for the original question uses the original 2,048 deals only.

### Were the predictions right when they changed the first move?

For each seat on the first 512 deals, I played both policies forward from the opening. Each time they agreed, I played the common move. At [the first different command sequence](scripts/divergence.cjs) I took the probability that the opponent would send a packet and then played the opponent's move from that same boundary.

* In 678 games the predicted chance was at least 70%. The other player sent garbage 605 times, or 89.2%. Those 605 games netted just 2½ extra match points in total. The 73 misses cost half a point overall.
* On 298 less confident predictions, the opponent sent garbage 145 times. The net loss over that group was three points.
* The remaining 48 games never differed. No move first changed below 20% predicted chance.

Those [1,024 comparisons](results/confirm-now-small-base-first.json) make a useful distinction. Predicting a packet accurately can change the move today. The whole game can turn on another forecast, another piece or one bad gap hundreds of moves later. The net change on this subset was −1 match point. No game from this check adds evidence to the original sample.

## Reproduce the work

[Reproduction instructions](methods.md) cover full runs and a smaller audit that starts with the stored panels. [Notes from the experiment](notes.md) include the worker correction, both interruptions and the decision. The archive of original panels is separate from the source so you can check the reports without a long match run.
