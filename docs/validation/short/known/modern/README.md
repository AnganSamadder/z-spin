# Why I kept the current player

**Blind with one preview broke the pattern.** An independent round on the newer release improved six of eight averages. Both speeds did worse in that same setting. The [decision rule](../WHEN.md) required an increase in all four settings for a given speed. Neither passed. I kept the [bag deduction and hint tests](release.patch) and left the [forecast change](experiment.patch) here for research.

The two new sets each contain 768 deals played eight ways. Every deal runs on v111styles and v112short, in Survival and Blind, with zero and one preview. Each game ends on loss or at 1,200 pieces. Survival announces an incoming wave and Blind withholds it. The two builds use the same piece order, pressure and controls for a given deal.

| Quality and mode | Previews | v111styles | v112short | Change in pieces, 97.5% interval | Mean of shortest quarter, old → new |
|---|---:|---:|---:|---:|---:|
| Strong Survival | 0 | 491.39 | 500.41 | +9.02 [−17.88, 35.80] | 116.05 → 118.20 |
| Strong Blind | 0 | 434.65 | 458.64 | +23.99 [−2.93, 50.43] | 100.92 → 104.37 |
| Strong Survival | 1 | 758.85 | 816.76 | +57.91 [28.47, 87.01] | 214.02 → 237.46 |
| Strong Blind | 1 | 735.21 | 720.72 | −14.49 [−45.10, 16.56] | 178.79 → 188.68 |
| Max Survival | 0 | 490.02 | 515.99 | +25.97 [−4.15, 55.21] | 112.32 → 130.66 |
| Max Blind | 0 | 455.59 | 472.77 | +17.18 [−9.27, 44.13] | 104.95 → 116.43 |
| Max Survival | 1 | 825.72 | 843.39 | +17.67 [−12.87, 48.22] | 251.30 → 249.88 |
| Max Blind | 1 | 765.06 | 764.28 | −0.78 [−33.24, 31.16] | 210.08 → 194.88 |

The [Strong results](strong.json) average **+19.11** [4.62, 33.03] across the four settings. The new player lasted longer in 1,237 games, tied 774 and lost earlier in 1,061. The [Max results](max.json) average **+15.01** [0.33, 29.90], with counts of 1,213, 790 and 1,069. These intervals resample whole deals 10,000 times. The separate rows help explain the result. Their intervals do not control the chance of a false alarm across all eight rows.

A lower average in one setting is enough to stop this release under the plan. It doesn't establish that the new policy is reliably worse there. Both Blind intervals with one preview include zero. The gain on Strong Survival with one preview is worth a separate study if we can explain the difference a warning makes.

## Did the port change the moves?

I checked the port against the earlier prototype before opening this sample. [All 8,640 placements matched](agreement.json) across the eight settings. That includes 624 positions with a definite deduction and 27,781 controls. The newer game can also show what comes after the first placement. In the browser test, the last piece of a bag appears in the plan even with the preview strip empty. The test passed from both a local site and an offline copy in Chromium, Firefox and WebKit.

The repeat used 12,288 games, 7,717,961 verified placements and 25,209,560 commands. Fresh field evaluations per lock fell 1.95% on Strong and 1.51% on Max. Measured CPU per lock rose 7.68% and 8.13%. The combined experiment changed more than one component. Those costs cannot be attributed to deduction alone.

[Original result](../README.md) · [Reproduce the repeat](REPRODUCE.md) · [Build hashes](binary.json)
