# The seventh shape is free information

**With zero or one preview, a four-choice forecast kept Z-Spin alive for 15.4 more pieces per game on Strong and 28.6 on Max.** Those averages combine Survival and Blind, with each game capped at 1,200 placements. The new policy cost about 5–7% more CPU per move. It also lost sooner on 2,155 of the 6,144 comparisons. You can play those tradeoffs.

* [One of the biggest gains](raw/replays/gain-candidate.zspin) took Max to the cap. The [old run](raw/replays/gain-stock.zspin) ended on piece 23. Both use Blind seed 1920104, one preview.
* [The worst loss](raw/replays/loss-candidate.zspin) ended at 45. The [old run](raw/replays/loss-stock.zspin) reached the cap. These use Strong on Blind seed 1900480, one preview. In **Replays → Compare two files**, open the two runs and inspect the first different move on piece 9.

## What a player can know

Imagine the first six shapes out of a bag were T, J, L, O, Z and S. You know the seventh is I even if the preview strip is empty. If you keep your hold slot empty until that I arrives, can you swap it out? The rules allow it, but the replacement comes from an unopened bag. A forecast that assumes a particular replacement would be betting on a shape the player hasn't seen. With one actual preview you would see that replacement on the next turn.

The [proposed change](short80.patch) keeps the difference between seeing and deducing a piece. On a simulated sixth draw it allows the remaining shape to affect the reserve decision. In earlier turns, once the reserve has a piece, it compares four possible first moves in depth. Each faces the same hypothetical draws. With the reserve empty, the search still keeps five options. The evaluator discounts holes with a usable entrance, reduces how much the reserve alone can sway the choice, and charges one twenty-fourth of the cost of earlier boards. Short forecasts give more weight to the four-placement continuations than before.

This was one combined intervention. The [development results](raw/combined.txt) record alternatives that tested well in one condition and lost ground in another. They informed the selection and are separate from the following test.

## The first 12,288 games

The [plan](PLAN.md) fixed the decision rule and the [freeze](freeze.json) records both builds, inputs and seeds. These are paired games with a shared piece order and pressure schedule. Every seed contributes four pairs. A gain means more pieces placed, including capped games. Each interval resamples entire seeds 10,000 times. In Blind, the player knows the history of rises and sees no advance warning. **Survival** in the mode column is called `burst` by the benchmark.

| Quality | Mode | Previews | v79w | New | Gain and 95% interval | Reached cap, old → new |
|---|---|---:|---:|---:|---:|---:|
| Strong | Survival | 0 | 498.50 | 514.19 | +15.69 [−4.54, 36.34] | 104 → 101 |
| Strong | Blind | 0 | 448.32 | 462.57 | +14.25 [−5.88, 34.32] | 76 → 76 |
| Strong | Survival | 1 | 823.20 | 835.33 | +12.13 [−10.13, 34.60] | 429 → 449 |
| Strong | Blind | 1 | 738.67 | 758.26 | +19.59 [−5.40, 44.89] | 329 → 359 |
| Max | Survival | 0 | 476.56 | 494.90 | +18.34 [−11.57, 47.77] | 47 → 54 |
| Max | Blind | 0 | 438.53 | 458.38 | +19.86 [−7.19, 47.48] | 34 → 33 |
| Max | Survival | 1 | 793.85 | 828.86 | +35.02 [1.37, 69.17] | 218 → 221 |
| Max | Blind | 1 | 710.14 | 751.17 | +41.02 [8.39, 75.27] | 153 → 179 |

There were 1,024 seeds for Strong and 512 different seeds for Max. All eight means rose. Six individual intervals include zero. The estimated average gain across all four conditions was 15.41 [4.15, 26.83] on Strong and 28.56 [12.70, 44.63] on Max. The shortest quarter improved from 165.32 to 176.98 pieces on Strong and from 139.50 to 159.42 on Max. Those changes had intervals of [3.88, 19.92] and [9.37, 31.12]. Each build supplies its own shortest quarter.

The host verified all **7,736,550 locks** and **25,244,055 commands**. No game used an alternative target or an interrupted search. In 725 pairs, the change cost at least 300 placements. In 875 it gained at least that much. See [the full summary](raw/result.json), [individual losses and gains](raw/losses.json) and [compressed games](raw/confirmation).

## Cost on identical inputs

I replayed 26,760 paired requests on Strong and 27,328 on Max. On Strong, average search CPU rose from 0.582 to 0.617 ms. The 95th percentile of elapsed time rose from 0.832 to 0.881 ms. On Max, CPU rose from 0.855 to 0.920 ms and the 95th percentile from 1.372 to 1.491 ms. Mean verification took 0.034 ms in both versions at either quality. A small reduction in fresh evaluations did not cover the extra work inside each evaluation. [Measurements](raw/common.txt) and [request data](raw/common.csv.gz).


## How often did the full choice arrive?

All 96 Chromium runs produced downloadable replays. I checked 16,489 placements and 53,340 commands. For each position I asked that same version to plan again without a timer, including when the live worker fell back. A fallback can agree with the full answer.

| Schedule at 30 pieces/s | Original, same commands | Candidate, same commands | Fallbacks, old → new | Late plans, old → new |
|---|---:|---:|---:|---:|
| Strong | 2,686 / 2,686 | 2,667 / 2,667 | 0 → 0 | 1 → 0 |
| Max | 2,635 / 2,635 | 2,741 / 2,741 | 0 → 0 | 1 → 0 |
| Strong, 4× slower | 1,432 / 1,440 | 1,437 / 1,440 | 9 → 5 | 16 → 14 |
| Max, 4× slower | 1,440 / 1,440 | 1,440 / 1,440 | 4 → 7 | 10 → 18 |

Medians were 29.91 to 30.01 pieces per second. The median of the slower games' 95th percentiles for chosen-answer latency rose by 0.15 ms on Strong and 0.55 ms on Max. The browser tests used four normal seeds and two slowed seeds per condition. Runs can stop early and individual latencies depend on the machine. Here are the [timings](raw/timing.txt) and [complete games](raw/live.jsonl.gz).

With the worker alone, I forced one in four turns to expire. Both versions answered all 128 requests each and played the provisional answer precisely when forced. I also repeated a cycle of deadlines from immediate expiry to 12 ms. On Strong the original supplied 125 full searches out of 192, the candidate 119. On Max that dropped from 106 to 94. At these short deadlines a player can feel the cost of the extra work. The game under its own clock still played the same moves as full search on more than 99.7% of each candidate sample.

The original [decision rule](PLAN.md) supports trying the candidate at both qualities. The [build checks](raw/tests.txt) cover 399 host tests, 131 native Rust tests including the separate exhaustive case and 149 browser tests. The release adds a later check on fresh seeds and the hint interface, as specified [before the first results](WHEN.md).

## Did one decision really cost 1,155 pieces?

I replayed the biggest loss and gain in each of the eight settings. This time I could change who controlled the pieces **after** the first different move. Each game started from the same deal and every move went through the real controls. The 64 runs included [47,193 placements](raw/switch/switch.json). This is a look at deliberately extreme games.

| Who played through the first difference? | Who finished? | Strong, Blind 1900480 | Max, Blind 1920104 |
|---|---|---:|---:|
| Original | Original | 1,200 | 23 |
| Original | Candidate | [1,200](raw/switch/blind1-1900480-stock-then-candidate.zspin) | [68](raw/switch/blind1-1920104-stock-then-candidate.zspin) |
| Candidate | Original | [376](raw/switch/blind1-1900480-candidate-then-stock.zspin) | [68](raw/switch/blind1-1920104-candidate-then-stock.zspin) |
| Candidate | Candidate | 45 | 1,200 |

On Strong the original tucked an L on piece nine. The candidate turned the I upright against the left wall, giving up two rows of headroom. Handing the candidate the board after the L was enough to keep it alive to 1,200. Even the old player struggled after the I.

On Max the split was just a tap. Move the second piece, a Z, one space right or slide it all the way to the wall. The tap leaves two extra rows of headroom. With that start the candidate reached 1,200. Each mixed team ended on piece 68. The advantage depended on how the player handled the rest of that game.

[Reproduction instructions](REPRODUCE.md) · [Development notes](LOG.md)

## A second set of deals changed the answer

The [independent repeat on the newer engine](modern/README.md) passed the overall lifetime test at both speeds and missed a separate requirement in each. Blind with one preview fell short. I kept the current policy and added tests for deducing the last piece and seeing it in Move analysis.
