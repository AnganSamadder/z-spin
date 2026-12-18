# Twenty-one more wins, fewer points

**Keep Strata for Otto's field.** Its challenger, Late, won 21 more games and lost 42 more. Strata earned 38.48% of match points. Late earned 37.11%. The paired difference was −1.37 percentage points, with a 95% interval from −5.34 to +2.60. We wanted an improvement of at least three points and evidence that the gain would survive a change of deals.

Both visiting players are offline research builds of Z-Spin. This study leaves the game in the browser unchanged. The field, scoring and referee are [Otto's](../README.md). Both visitors knew five previews and used the same search. The only changes were to the estimated value of the field and the piece left in Hold. We [learned the correction](HOW.md) from games already played by [Strata](../strata/README.md).

## See it happen

Open **Away.html** in the offline kit. On deal **2810001**, Strata holds the first Z and puts an O against the right wall. Late moves left and drops the Z. Choose **Late** to see it. Both games started with the same choices available.

* In the first seat against the hand-tuned Otto, Strata loses on turn 158. Late sends 324 rows over 252 turns and wins.
* Choose **Win → loss**. Same deal, same two openings. Otto now plays its neural evaluator and goes first. Strata wins on turn 169. Late loses on turn 156.

The shortcuts use the [first example of each reversal](viewer/PLAN.md) in deal order. You can see all **768 paired matchups** in the [offline viewer](viewer/README.md). The visitors made different choices on the very first turn in 572 pairs. Try **2810176**, neural opponent, visitor first, for the longest agreement. The visitors play the same 31 placements and split on 32. Both lose. Which opener is better in general is a different question. The test varied the value function for the entire game.

## The fresh games

Every deal appeared in both seats against both opponents. A win earns one point. A draw at 350 turns earns half. An invalid would have earned zero. The [plan](PLAN.md) set aside 192 deals for this comparison. There were 384 games in each row.

| Opponent | Visitor | Wins | Draws | Losses | Invalid | Points | Visitor CPU | Otto CPU | Ratio |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Hand-tuned | Strata | 115 | 126 | 143 | 0 | 46.35% | 7.96 ms | 8.25 ms | 0.964 |
| Hand-tuned | Late | 134 | 100 | 150 | 0 | 47.92% | 8.51 ms | 8.25 ms | 1.032 |
| Neural | Strata | 50 | 135 | 199 | 0 | 30.60% | 7.78 ms | 8.47 ms | 0.918 |
| Neural | Late | 52 | 98 | 234 | 0 | 26.30% | 8.30 ms | 8.43 ms | 0.984 |

CPU is the average per decision. Across both opponents, Late cost 6.80% more per decision than Strata, within the 10% limit. Search effort was fixed. The referee advances each side at four placements a second. The timing here measures computation. It doesn't test two engines racing the same wall clock.

The difference against hand-tuned Otto was +1.56 points [−4.43, +7.55]. Against neural Otto it was −4.30 [−8.85, +0.39], beyond the two-point limit for a drop against either opponent. Those are percentage points. The intervals use 20,000 resamples of whole deals. Across the four games per deal, Late earned more points on 69 deals, the same number on 35 and fewer on 88. Neither individual interval establishes a winner.

### What changed?

| Strata's result | Late won | Late drew | Late lost |
|---|---:|---:|---:|
| Win | 45 | 52 | 68 |
| Draw | 71 | 72 | 118 |
| Loss | 70 | 74 | 198 |

The 70 losses that turned into wins just about balanced the 68 wins that turned into losses. The big difference came from the draws. On the 261 starts where Strata drew, Late won 71 times but lost 118. Those starts alone cost it 23½ points. It gained 13 points on the remaining starts. That left it 10½ short.

The guest generated almost the same amount of attack, 142.65 rows per 100 placements for Strata and 142.55 for Late. Late got more past cancellation, 93.30 sent against 89.66, and still had a little more garbage rise on its own field. Looking at rows sent alone would have picked the wrong player for this test.

## What we checked

The [independent recheck](rejudged.txt) covers all 701,639 locks and 2,593,402 commands on the fresh deals. The 16 repeats on the first two deals reproduced both decisions and event digests. The [separate archive check](records.txt) and [paired statistics](data/primary.json) give the counts, splits, resampling inputs, outcome changes and timing. The release's `dist/evidence/otto-learned.tar.zst` holds the commands and observations.

[Selection and failed approaches](HOW.md) · [Guest fingerprints](data/lock.json) · [Check or rerun](REPLAY.md) · [Build the reader](viewer/README.md)
