# What made Z-Spin last longer

**The largest cheap fix was a backwards row lookup. The largest gain under continuous pressure came from planning several real locks.** A separate route check stopped the game from dropping pieces above the solver's target. Combining the three ideas gives a good starting point for a playable bot.

This page covers isolated survival, digging and style. See the [head-to-head results](versus.md) for attack tests, the [search experiments](search.md) for harder positions, and [methods](methods.md) for seeds and commands. Every number below refers to a lab replay of the audited revision or a named experiment. The checkout's playable game is unchanged.

## What repeated on fresh seeds

All entries are **successful games out of 256** on the same seeds, 1,001–1,256. A dig requires clearing all original garbage in 150 locks. The other columns require surviving to the indicated limit, including the next spawn. Periodic rows rise after the named locks, except on the last turn. Each row gets its own random hole. There is no opponent or cancellation here.

| Policy | Empty, 500 | Dig 10 | Dig 16 | +2 every 10, 350 | +4 every 12, 200 |
|---|---:|---:|---:|---:|---:|
| Stock Balanced | 255 | 234 | 152 | 3 | 0 |
| Stock Defensive | 0 | 1 | 0 | 0 | 0 |
| Stock Cheese | 255 | 251 | 166 | 16 | 0 |
| Stock 9-0 | 120 | 195 | 109 | 3 | 0 |
| Defensive, fix cavities only | 256 | 253 | 202 | 18 | 0 |
| Defensive, three row fixes and route check | 256 | 256 | 234 | 88 | 1 |
| 9-0, change recovery trigger only | 246 | 251 | 165 | 23 | 0 |
| 9-0, new trigger, three fixes and route check | 254 | 255 | 177 | 70 | 1 |
| Survival, width 6, depth 3 | **256** | **256** | **256** | **256** | **256** |
| Right, width 6, depth 3 | 256 | 256 | 256 | 256 | 254 |
| Center, width 6, depth 3 | 256 | 256 | 256 | 256 | 255 |

Cheese won the discovery comparison among the five stock profiles on the two-row test, with 25 successes. Aggressive finished 1 of 256 on that test and 254 of 256 from empty. Its results are in the [discovery rows](evidence/summary.csv). We reserved the confirmation comparison for the controls in the [plan](protocol.md).

- **Fixing cavities** added 252 ten-row completions and lost none on matched seeds. The difference was **98.4 percentage points** with a paired 95% bootstrap interval of 96.9–99.6. Median duration from empty went from 63 pieces to the 500-piece cap. Only one board read changed. [The four-row example](z-spin.md#1-defensive-can-see-36-cavities-in-a-clean-field) explains why this mattered.
- **Survival** added 240 two-row completions over Cheese and lost none, a gain of **93.8 points** (90.6–96.5). Against Defensive with three row fixes and the route check, it added 168 and lost none, **65.6 points** (59.8–71.5). The median ten-row dig took 24 pieces, compared with 48 turns to termination or completion for Cheese and 43.5 for corrected Defensive.
- **Right** added 136 empty-field completions over stock 9-0 and lost none, **53.1 points** (46.9–59.0). The cheaper trigger change alone rescued 128 seeds but lost two that stock completed. It deserves a place in the first patch if deeper search must wait.

A 256/256 rate has a Wilson 95% interval of about 98.5–100% for this sampled challenge. A perfect paired difference can give a degenerate bootstrap interval. Neither calculation guarantees a future run, and tests on the same seeds share information. [Rates](evidence/summary.csv) and [paired differences](evidence/paired.csv) retain both counts and intervals.

## The solver can be right while the piece is wrong

In the Balanced empty-field confirmation, the actual four cells differed from the selected target on **825 of 127,892** locks. At least one went wrong in **238 of 256 games**. The [guarded route](z-spin.md#3-the-solver-can-choose-a-tuck-and-then-drop-above-it) had **zero disagreements in 127,776** locks and no missing targets. Both versions finished 255 games.

The route check handles a real defect. Its immediate payoff is that the remaining measurements mean what they claim. Across all five confirmation tasks the guarded Balanced run checked 235,097 locks. The checked Defensive and adaptive 9-0 variants together checked 498,315 more. Neither group missed a target. An unguarded cavity-only build still had 855 disagreements in 128,000 empty-field locks. A better evaluator cannot ensure its own inputs play correctly.

## A trap one piece from the ceiling

We constructed 1,000 fields with nine solid columns of heights 15–19 and an empty right edge. Hold is unavailable for the first decision. A separate enumeration using the TypeScript rotation and collision code found **991** with a path through two locks and a third spawn. Repeating with a tighter bound on vertical movement gave the same feasibility vector.

| First decision on those 991 fields | Died on lock | Blocked next spawn | Survived the first turn |
|---|---:|---:|---:|
| Stock Defensive | 500 | 110 | 381 |
| Stock 9-0 | 58 | 61 | 872 |
| Stock Balanced | 6 | 61 | 924 |
| Stock Aggressive | 6 | 62 | 923 |
| Stock Cheese | 0 | 26 | 965 |
| Defensive, cavity only | 1 | 28 | 962 |
| Defensive, three row fixes | 1 | 27 | 963 |

On the **two-turn** task the experimental search kept one candidate and saved 981, kept two and saved 990, then kept three and saved all 991. Widths 4, 5, 6 and 12 also saved all 991. This is a narrow, reproducible trap set. It tests spawn order and pruning. It says little about long-run attack. See [the enumerator](scripts/ceiling.cjs) and [counts](evidence/ceiling.csv).

## Distinct styles can survive

A high completion rate can hide a bot that abandoned its style early. We measured what it actually built. Four-line share counts **lines**, so a four-line clear contributes four to the numerator. Well availability measures the fraction of post-lock boards on which that entire column was empty.

| Empty-field confirmation | Reached 500 | Four-line share | Well availability | Recovery share |
|---|---:|---:|---:|---:|
| Stock 9-0 | 120/256 | 91.9% | 91.1% right | Internal |
| 9-0, trigger only | 246/256 | 85.6% | 93.0% right | 8.2% |
| Right | 256/256 | 99.2% | 99.7% right | 0.4% |
| Center | 256/256 | 96.7% | 99.2% column 6 | 1.0% |
| Survival | 256/256 | <0.01% | 38.4% right | Always |

Right builds 9-0. Center builds 6-3 with six columns to the left of the well and three to the right. Both can leave their preferred plan when holes, garbage or height demand it. Under two-row pressure they used recovery on about 85% of turns. They should look different when building and play similarly in an emergency. An attack specialist needs a different decision rule so it can threaten during recovery.

### The spin experiment

On 256 additional empty-field seeds, the Spin planner made the same moves on both scoring builds. Preserving a final rotation on a zero-distance hard drop changed the game's displayed spin clears from **zero to 10,988** in 128,000 locks. There were 4,235 singles and 6,753 doubles. The planner deliberately requested 10,975 spin finishes. Ordinary paths can also end with a qualifying rotation. Balanced on the same scoring variant earned 27 displayed spins. A scoring fix alone does little to teach setup play.

The prototype recognizes a limited down-facing T slot and checks for an executable final rotation. The [built-in triple](z-spin.md#4-the-built-in-t-spin-triple-loses-its-spin) tests scoring independently. The style itself finished all 256 empty and two-row runs and 255 of the 256 four-row runs. Its two-row recovery share was 83.5%. Displayed spins fell to 631 across those two-row runs. See [attack experiments](versus.md) for the cost of that retreat.

## The longer test breaks the tie

On 64 additional seeds per style, **all three** policies reached 10,000 pieces from empty and 5,000 under two-row pressure. Right still earned 99.3% of its lines from four-line clears and Center earned 96.9%. The 5,000-piece trial with four rows every twelve locks exposed failures the short tests hid.

| Four rows every twelve | Reached 5,000 | Median locks, capped | Mean locks, capped |
|---|---:|---:|---:|
| Survival | 16/64 | 2,532 | 2,785 |
| Right | 15/64 | 2,214 | 2,593 |
| Center | 23/64 | 2,928 | 3,049 |

These means stop counting at 5,000. The longer runs describe these samples, without establishing that one style consistently outlives another. For the next survival target, use the [irregular bursts and longer horizons](search.md) that still separate candidates.
