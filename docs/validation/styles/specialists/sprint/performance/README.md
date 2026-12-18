# Buying two milliseconds near the finish

On pieces 88 through 94 of a Sprint, the seven searches together took **16.30 ms of CPU**, down from 18.16. The saving held across 256 matched openings. The largest practical gain came on piece 90, about 0.57 ms. The last one, 94, ran 0.017 ms slower on average. These are processor times inside WebAssembly. They say nothing on their own about which move reaches the player.

The trigger was [a lost finish on 2160403](../late/README.md#can-the-answer-arrive-on-time). The clock cut off the full answer on piece 88. We tried to make the existing solver cheaper while keeping its choices, work counts and response to interruptions identical.

## What changed

In the ending search, each of six rows occupies ten bits in a 64-bit word. A one marks an empty square.

* **Clear rows.** The old code copied each surviving row in turn on every landing. Now the high bit of each group of ten tells us which rows vanished. Adding 511 to the low nine bits puts a one in bit nine exactly when at least one of those nine bits was set. Combine that with the old high bit. The sum cannot spill into the next row. Shift down only when a completed row has gaps above it. A test checks all 64 sets of cleared rows and all 1,023 nonempty patterns.
* **Hold.** On the final two draws, the engine needs to know which ordered pairs can clear the field. Each byte holds a set of possible second pieces. One bit in each byte tells us whether the first piece and the hold can clear in either order. In that case any legal second draw works. The new code checks all seven bytes together, then masks out draws that cannot occur in this bag. The order matters when one draw finishes the bag. The test compares all 43,561 combinations of one possible pair, a held shape and a nonempty bag with the explicit rule.

The [source change](adopt.patch) adds 4,002 bytes to the release WebAssembly file. There are no changes to the TypeScript interface. We also tried reusing temporary lists while ordering the boards. That saved just 0.08% in the development run and made 88 slower, so we left it out.

## Selection

[The plan](PLAN.md) names the turns and deals. We first measured seeds 2520001–2520096. There were two passes, one in each order. A positive value means less CPU time.

| Experiment | On 88 | On 88–94 |
|---|---:|---:|
| [Hold](screen-h.summary.json) | 4.75% | 2.54% |
| [List reuse](screen-a.summary.json) | −1.52% | 0.08% |
| [Row clears](screen-r.summary.json) | 6.44% | 8.67% |
| [Hold and clears](more-hr.summary.json) | 13.71% | 10.72% |

We [picked both](selection.txt) and [recorded the hashes](selected.sha256) before the next 256 openings, seeds 2521001–2521256. The eight warm-up games came from development. The sample for the next table was new.

## Confirmation

Each call used the same public position, active piece, queue, hold and fixed work budget. We reset the cache before each set of seven. We alternated which build ran first across deals and passes. All four passes compared the full response with the saved plan. We averaged the four times for each opening, then drew 16,000 bootstrap samples of whole openings. Both prespecified CPU checks passed.

| Decision | Before, CPU ms | After, CPU ms | Saving, 95% interval |
|---|---:|---:|---:|
| 88 | 3.013 | 2.640 | 12.40% [11.28, 13.48] |
| 88–94 together | 18.161 | 16.297 | 10.27% [9.97, 10.56] |

[All 7,168 paired measurements](confirm-hr.jsonl) · [Per-piece breakdown](confirm-hr.summary.json) · [Input and expected responses](held.jsonl.gz)

### Interruptions

I made an error in the first [test clock](interrupt.cjs). It gave the reference a billion milliseconds as an effectively unlimited budget. The [wire limit](../../../../../../engine/src/planner/wire.rs) is 500 ms. The reference rejected the request as designed, before we could compare an interruption. [Original failure](interruption-failure.log).

The [corrected test](ticks.cjs) makes each call to the clock advance by exactly 2⁻²² ms and scales all the budgets by that same factor. The billion-call control is now about 238 ms. This keeps each synthetic boundary at the same clock read. For each position, the two solvers must give the same result and read the clock the same number of times. Then we interrupt them near the beginning, at 37% and 82% of their clock reads, and at the last two cutoffs. All 1,792 complete requests and [8,960 interruptions](ticks.json) matched, including the original proof inputs, expansion counts and reported depth.


### Entire games

On the [two full integrated builds](whole.sh), each player started from an empty field on every one of the 256 reserved deals. Both runs reached 100 pieces 252 times and 101 pieces four times. We compared every game's fingerprint and the last seven setup requests and responses with the original v106sprint captures. The compressed files were identical, with SHA-256 `e6435d805027b4e7b42d8ff070ad513cea0dd66d0df47ba719f9d1dca5483b96`. There were 25,604 verified locks per run. Both integrated builds use the same host. The newer one has the two speed changes.

The combined build passed all 143 native release tests, the release WebAssembly suite, strict Clippy on both targets, 466 Node tests and 203 headless Chromium checks. [How to reproduce the measurements](REPRODUCE.md)


### Playing at 30 pieces per second

I also ran both offline pages in headless Chromium with a 4× CPU slowdown on deals 2522001–2522032. All 32 would finish in 100 pieces without a clock in either build. At speed, the original finished 31 in 100 pieces and one in 101. The new build got 32 in 100. Median speed was 29.95 pieces per second for both.

| What happened in the 32 new games | Original | Faster search |
|---|---:|---:|
| Provisional moves used | 47 | 35 |
| Inputs different from full search on the same board | 30 | 20 |
| Differences in the seven optimized decisions | 6 | 2 |
| Of those, on piece 88 | 5 | 1 |

The single changed finish, 2522019, already had a different move on piece two. The small number of differences and variation in browser scheduling make it hard to attribute a finish to the optimization. On the earlier pilot deal, 2160403, both finished in 100 and both deviated once, on piece two. All 6,601 placements across the 66 runs passed replay checks.

[Summary](browser/summary.json) · [Move differences](browser/pages.jsonl) · [Timing](browser/live-slow.jsonl) · [Repeated deal](browser/live.jsonl) · [All 66 recordings](browser/recordings.tar.gz) · [File hashes](browser/snapshots.sha256)
