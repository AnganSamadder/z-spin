# How far should Z-Spin look ahead?

**Use the full visible queue before spending the next millisecond on width.** In one comparison, keeping six positions for five locks and keeping twelve for three both scored about 1,090 candidates per turn. The deeper search finished **222 of 256** fixed-pressure games. The wider, shallower search finished **zero**. The harder test with irregular arrivals exposed weaknesses in both.

The [confirmation tests](results.md) address the stock game. This page compares isolated research variants. Each comparison uses matching seeds, independent piece and garbage streams, no cancellation and a cap of 1,000 locks unless stated. See the [data](evidence/summary.csv), [paired differences](evidence/paired.csv) and [methods](methods.md) for the exceptions. Means include the last lock even on a loss and stop accumulating at the cap.

## What Survival does

The [search code](scripts/beam.rs) uses Z-Spin's row masks, collision test, kicks, locks and clears. Every turn it receives an active pose, the five previews, hold and its availability, and twenty visible rows. The [host](scripts/beam.cjs) can distinguish the one-hole gray rows the player sees. It does not read the future order of the bag, arrival times or future holes.

1. **Generate actions.** Try the current piece and legal hold. Taking empty hold consumes the next preview. A swap spawns at the held-piece height. Low, ordinary positions use straight drops for each distinct rotation and column. The shortcut misses tucks. With any of the top three visible rows occupied, an unusual pose, or an explicit exhaustive request, search from the actual pose using the game's Rust movement graph. Spin policies can add a particular final rotation under a roof.
2. **Rule out immediate losses.** Reject a lock with hidden cells before clearing. Count which garbage rows disappear, clear lines and verify the next spawn. When the last public piece is consumed, require space for all seven possible next types. This is conservative when some types cannot appear. At depth five we normally retain one known spawn. With empty hold, shorten the horizon to four at depth five, or five at depth six.
3. **Score the resulting field.** Count player-created holes above the gray segment separately from the unavoidable gaps inside it. Charge for the number of gray rows left and how many occupied cells sit over the *next* gray gap. Flattening the entire stack can conceal that gap. On an irregular pile, opening the next hole is often worth a less attractive skyline.
4. **Keep a bounded frontier.** A beam of width twelve retains the twelve cheapest distinct positions at each layer. Equivalent boards, queue positions, hold states, gray counts and attack chains merge. Keep the cheaper route, then the earlier one on ties. Survival scores the current frontier. The style policies also accumulate rewards for clear events.
5. **Play one action.** Choose the first move of the cheapest continuation at the deepest completed layer. Reconstruct a legal input path against TypeScript physics and check the actual four locked cells. If even the first layer is empty, play a real drop to adjudicate the loss. The planner can still miss a surviving move because of its generation shortcut or pruning.

[The transition comparison](scripts/differential.cjs) checked 1,000 tall skylines and 512 irregular bit patterns. It tried all seven pieces from both ordinary and held spawn. Of 21,168 attempts, 198 were blocked. Both implementations agreed on **648,877 resting poses**, **190,634 immediate losses**, the rows after each lock and **3,207,701 possible next spawns**. This tests geometry and terminal order on the sampled inputs. It does not certify spin scoring, clock behavior or exhaustive coverage by the fast policy. See [the counts](evidence/differential.jsonl).

## Geometry matters as much as volume

With four rows arriving every ten locks, width six and depth three finished **256/256** when each packet shared a hole, and **0/256** when each row got a fresh hole. Those results repeated on two disjoint seed sets. A vertical I can remove four aligned rows at once. Adjacent gaps in different columns force separate placements. The same incoming line rate can impose a very different digging problem.

On seeds 6,001–6,256 the shallow policy lasted 269.5 locks on average with four fresh holes every ten locks. Raising that to four every eight reduced the mean to 101.5. Hiding the gray identity reduced the four-every-ten mean to 248.6 and the irregular mean from 209.9 to 183.2. Color is useful, but the larger gains came from more lookahead.

## Width and depth, varied separately

Each cell gives **completions / mean locks** for 256 games on seeds 90,001–90,256. In the first table four rows rise every ten locks. In the second, packets of one to seven arrive every five to fifteen locks. Size and interval are uniform, independently sampled from the same dedicated random stream. Both average four rows per ten locks in the long run. The policies never see the schedule.

| Fixed bursts | 3 locks | 4 locks | 5 locks |
|---|---:|---:|---:|
| Width 6 | 0 / 278 | 73 / 677 | 222 / 945 |
| Width 12 | 0 / 307 | 169 / 866 | 255 / 999 |
| Width 24 | 3 / 330 | 201 / 908 | 256 / 1,000 |

| Irregular bursts | 3 locks | 4 locks | 5 locks |
|---|---:|---:|---:|
| Width 6 | 0 / 204 | 6 / 308 | 22 / 413 |
| Width 12 | 0 / 228 | 15 / 380 | 51 / 526 |
| Width 24 | 0 / 223 | 18 / 399 | 67 / 575 |

On irregular bursts, going from three to four locks at width six gained **104.1 locks** on average, paired 95% interval 79.6–130.0. Doubling width at depth three gained **24.6**, interval 8.4–41.3. At the same approximate candidate count, width twelve and depth five lasted 526 locks versus 223 for width twenty-four and depth three. A candidate here means a placement scored or rejected. Enumeration and path cost still vary.

### The sixth lock

On fresh seeds 110,001–110,256, using all public pieces at width twelve raised irregular completions from **55 to 101**, adding **126.1** mean locks (84.3–168.7). Doubling width to twenty-four gave 109 completions and another **48.3** mean locks (8.6–88.3). On fixed bursts, the same three options finished 253, 256 and 256 games.

An earlier 64-seed pilot tried charging for remaining garbage and high peaks at *every* step. With six locks ahead, raising the extra multiplier from 0 to 1, 3 and 6 reduced mean lifetime from 665 to 652, 598 and 466. A short detour can be the best way to reach a hole. Keep this negative result in mind when adding emergency incentives. See [pilot records](evidence/pilots.csv).

## Could the bot have saved itself at the last moment?

We reran the twelve-wide, five-lock irregular trials and matched all 256 trajectory digests. For each loss, a separate [TypeScript search](scripts/last-chance.cjs) tried alternate legal locks, hold included. It had hindsight about the actual final rise. Survival through that turn and the next spawn counted as an escape, even if the bot would lose soon afterward.

- Of **205** losses, **191** occurred when a packet arrived. In **134**, the packet had six or seven rows. The median final decision began with a stack 16 rows high, 13 of them gray.
- A different last move could rescue **42**. Reconsidering the final two moves could rescue **69** in total. In **136**, the search found no two-lock escape even with hindsight.
- For example, seed **90,004** reached lock 366 with a height of 15 and 13 gray rows. All 26 legal choices survived without a rise. None survived the seven incoming rows. Reconsidering the preceding lock also failed.

This rules out relying solely on a last-second escape button for this workload. Build headroom sooner and measure **time to expose the next gray gap**. A separate mode with a visible incoming meter could use a final veto. The meter would change the information available. Keep its results separate from blind pressure tests. [Per-seed counterfactuals](evidence/last-five.jsonl) include the chosen and alternate cells where available.

## How much can learning buy?

### Tune the field evaluator

We ran a small [cross-entropy search](scripts/fit.py) with ten rounds of twenty candidates. Each round used 24 new shared seeds and a 500-lock cap. Rank by 75% mean duration plus 25% mean duration of the shortest quarter. Update the distribution from the best five and retain a control. Validate the ten round winners, smoothed mean and control on 96 different seeds. The [validation winner](evidence/chosen.json) scored 285.2 versus 226.1 for the baseline on that weighted objective. The [full log](evidence/optimization.csv) records every candidate.

| Cost term | Default | Fitted, rescaled to the same hole cost |
|---|---:|---:|
| Hole above garbage | 68 | 68 |
| Row with a hole | 15 | 10.88 |
| Depth of cover, capped at six per hole | 4 | 5.63 |
| Absolute adjacent height step | 3 | 5.81 |
| Squared step | 1 | 0.81 |
| Sum of heights above garbage | 1 | 0.31 |
| Peak including garbage | 4 | 2.81 |
| Squared height above twelve | 3 | 0.25 |
| Gray row left | 24 | 38.81 |
| Cell over the next gap | 13 | 23.31 |

The fit cared more about moving garbage and less about the peak alone. The coefficients are correlated, so changing one in isolation need not help. On the 90,001 test set, width six and depth three rose from **278 to 334** average locks on fixed bursts, a gain of 55.9 (32.4–79.6). Both finished zero games. At width twelve and depth four the same fit raised completions from **169 to 230**. At depth five it improved irregular duration by 41.7 (5.3–78.8). It also lost one aligned game the original completed. Re-test after changing the feature definitions.

### Learn which first move to prefer

The [ranking plan](ranking-plan.md) left pruning alone. A teacher searched two extra locks for each retained three-lock finalist when at least two first moves survived. A small [ridge model](scripts/learn.py) learned to predict relative teacher costs from [features](scripts/rank.cjs) of each finalist, its next pieces and access to the garbage gap.

Training kept 2,403 of 3,685 sampled decisions. On 1,145 eligible held-out decisions out of 1,730, the fraction selecting a first move tied for best under the teacher rose from **67.3% to 71.9%**. Mean excess teacher cost fell from **6.83 to 4.88**. A single surviving first move offers nothing to rerank. [Validation and test scores](evidence/ranking.csv) and [the frozen model](evidence/ranker.json) are included.

| Fresh games, 33,001–33,256 | Irregular mean | Irregular completed | Fixed mean | Fixed completed |
|---|---:|---:|---:|---:|
| Width 6, depth 3 | 189 | 0 | 275 | 0 |
| Same search plus learned choice | 261 | 1 | 543 | 32 |
| Two extra locks per finalist | 386 | 18 | 949 | 225 |
| Ordinary width 6, depth 5 | 382 | 23 | 941 | 221 |

The learner gained **72.6** mean locks on irregular arrivals (53.3–93.1). Ordinary five-lock search still beat it by **121.0** (90.6–151.9). The teacher and ordinary five-lock results were close, a difference of 4.1 (−26.0 to 34.4). Measure the full cost of producing features, crossing the WASM boundary and constructing inputs before choosing a learner for a browser.

## One uncertain draw

Once visible pieces ran out, we tried one additional lock for every possible reveal. For each draw, choose the cheaper of using the reserve and using the draw. Average those best costs across the public remaining bag. This respects the order of events. The player learns the draw before choosing an action and cannot choose which piece appears. With empty hold, the remaining known active piece provides the alternative.

| Width 12, depth 6, seeds 41,001–41,256 | Irregular completed | Mean locks | Candidates per lock |
|---|---:|---:|---:|
| Stop at visible pieces | 83 | 627 | 2,661 |
| Average remaining bag | 109 | 675 | 4,019 |
| Average all seven types | 100 | 678 | 4,856 |
| 75% bag mean, 25% worst draw | 107 | 674 | 4,023 |

Using the bag added **47.9** locks (16.5–80.5) over stopping. Its difference from averaging all seven was **−3.6** (−36.4 to 29.6), and extra weight on the worst draw changed little. Public bag tracking saved work compared with evaluating all seven. Evidence for an advantage in strength over that simpler forecast remains weak.

## Putting the two gains together

I crossed the frozen field evaluator with the public-bag forecast on seeds 51,001–51,256. The four policies saw the same irregular arrivals. Each retained 24 positions per layer and reached six visible placements when hold was full. The last two rows test more width after this comparison.

| Evaluator / extra draw | Width | Mean locks | Reached 1,000 | Placements scored per lock |
|---|---:|---:|---:|---:|
| Default / none | 24 | 726 | 126 | 5,290 |
| Fitted / none | 24 | 748 | 138 | 5,291 |
| Default / bag | 24 | 762 | 147 | 8,016 |
| Fitted / bag | 24 | **809** | **160** | 8,018 |
| Fitted / bag | 48 | 827 | 170 | 15,736 |
| Fitted / bag | 96 | 813 | 167 | 29,822 |

At width 24, the combined change added **83.1 locks** on average (paired 95% interval 48.1–118.1). It rescued 44 runs the control lost and lost ten the control finished. That is **13.3 percentage points** more completions (7.8–18.8). The interaction in mean lifetime was +25.4 locks (−23.3 to +75.7). The [interaction estimate](evidence/interaction.csv) is too imprecise to conclude that learning and forecasting magnify each other.

Doubling width to 48 added 17.6 locks (−18.4 to +53.3) and doubling again changed it by −13.6 (−47.9 to +19.7). Spend the next engineering effort on testing survival under different arrival patterns. More width is an expensive way to chase a small uncertain gain.

## Surviving beyond a thousand

The [endurance test](endurance-plan.md) used 64 new seeds, 65,001–65,064. Each number is how many were alive at a checkpoint in the **same** 5,000-lock irregular games. The full [survival counts with intervals](evidence/endurance.csv) include the fixed and overload conditions. A checkpoint includes any rise at that lock unless it is the final cap.

| Irregular pressure | 500 | 1,000 | 2,000 | 5,000 | Mean locks, capped |
|---|---:|---:|---:|---:|---:|
| Six-wide, three-lock control | 1 | 0 | 0 | 0 | 207 |
| 24-wide, six locks | 45 | 27 | 11 | 1 | 1,179 |
| Same plus fitted weights and public bag | 49 | 38 | 22 | **3** | **1,801** |

The combined policy lasted **622 more locks** than ordinary 24-wide search (232–1,011). The difference in the proportion reaching 5,000 remains uncertain. That endpoint is still hard even for the best tested variant. Counting only completions would conceal much of the improvement.

Timing made a larger difference than many algorithm changes. With exactly four new rows every ten locks, **both 24-wide methods finished all 64** long runs. With four every eight locks and a cap of 1,000, ordinary search finished **4/64** and the combined method **40/64**. The fitted costs and extra draw helped even at a higher line rate. The irregular task has a lower average rate and harsher short clusters.

This suggests two different goals for a survival product. One is sustained throughput, measured by digging under a steady stream. The other is maintaining enough free space for the next unexpected spike. Measure both. A bot that passes the first can still fail the second within a few hundred locks.

## Can a smaller device search less often?

A [final comparison](budget-plan.md) changed width according to the current height, using no future information. Width was 6 for a stack up to five rows, 12 up to eight, 24 up to twelve and 48 above that. All settings used the compact generator, fitted evaluator and public-bag forecast. Test seeds were 115,001–115,256.

| Irregular to 1,000 | Reached cap | Mean locks | Placements per lock |
|---|---:|---:|---:|
| Always 12 | 128 | 726 | 4,022 |
| By height | 151 | 767 | 4,939 |
| Always 24 | 161 | 793 | 8,013 |
| Always 48 | 163 | 802 | 15,721 |

The variable policy used its four widths **81,543 / 57,211 / 43,348 / 14,252** times respectively. It saved **38.4%** of candidates relative to fixed 24. Its mean duration changed by −26.3 locks (−61.4 to +7.8). The lower bound crossed the predefined limit of −50. **It missed the test for replacing fixed 24.** Against fixed 12 the mean gain was 40.9 locks (5.9–76.5). This is a reasonable intermediate option if a device cannot afford 24 everywhere.

Under four rows every eight turns it saved only **1.7%** of candidates, with 168 completions versus 177 and a mean difference of −13.0 locks (−50.4 to +24.6). Hard boards are precisely where a tight deadline matters. Use a deadline-aware backup that can always return a verified first move. Compare the [per-decision timings](speed.md) with live input and rendering before choosing a default.

## Would training directly on bursts beat the old weights?

**The older fit still won validation.** The [second optimization](surge-fit-plan.md) gave the planner twice as much width, all visible pieces and the public-bag average. It trained on 192 new irregular streams after the first fit used fixed bursts. Eight rounds of 16 candidates produced several local improvements. None of the seven distinct alternatives beat the incumbent on the 96 validation games.

| Irregular, 1,500 locks, width 12 | Mean | Mean of shortest quarter | Reached cap | Selection score |
|---|---:|---:|---:|---:|
| Earlier fit | 1,070 | 363 | 45/96 | **893.0** |
| Best different vector | 1,027 | 309 | 39/96 | 847.5 |

The score weights the first two numeric columns 75% and 25%. [All candidates](evidence/endfit.csv) and the [selected vector](evidence/durable.json) make the null result reproducible. The planned comparison therefore ran the same vector twice. All 384 paired replays had identical non-timing outcomes and digests. They count as repeat executions in the archive. They supply **no independent evidence of an advantage**.

On the 128 new test seeds at width 24, the surviving counts over 5,000 locks were **107 at 500, 83 at 1,000, 46 at 2,000 and 7 at 5,000**. Mean duration was 1,804 and median 1,477.5. At width 12, a separate 1,000-lock test completed 62 times. Under fixed overload, width 24 reached 1,000 in 88 games. All three tests recorded zero target disagreements.

## Does the extra draw still help in a long run?

A [separate check](endurance-check.md) kept width 24 and used 128 previously unused irregular streams, 160,001–160,128. It included the best *different* vector from the second fit as a challenger. Each count is the number of games still alive in the same 5,000-lock run. Intervals and terminal causes appear in [endurance](evidence/endurance.csv), [paired differences](evidence/paired.csv) and [the full summary](evidence/summary.csv).

| Field costs and last decision | 500 | 1,000 | 2,000 | 5,000 | Mean locks | Placements per lock |
|---|---:|---:|---:|---:|---:|---:|
| First fit, visible queue only | 84 | 58 | 29 | 2 | 1,309 | 5,290 |
| First fit, one draw from all seven | 89 | 69 | 38 | 7 | 1,594 | 9,689 |
| First fit, one draw from the remaining bag | 95 | 71 | 41 | 4 | **1,618** | 8,016 |
| Best different vector, remaining bag | 95 | 72 | 34 | 3 | 1,510 | 8,010 |

The public-bag forecast added **309.1 locks on average** (101.9–521.7) compared with stopping at the last visible piece. It lasted longer on 73 seeds, tied on 15 and ended sooner on 40. The difference in cap completion was +1.6 percentage points (−2.3 to +5.5). Both counts and duration matter when failure is likely.

Bag tracking reduced the placement count by **17.3%** from the all-seven version. Its estimated lifetime advantage was only 23.6 locks (−249.1 to +294.1). The evidence favors evaluating one more possible piece and suggests bag tracking is a useful way to reduce its cost. We did not establish which forecast is stronger. Switching to the other fitted vector changed lifetime by −107.5 (−358.8 to +133.9).

The first-fit bag arm lost 101 times to a rise, 19 times to a blocked next spawn and four times to a hidden lock. Simply doubling the number of boards kept on every turn has little support from the earlier experiments. I would investigate how early a dangerous rise can be anticipated from only the public information.

## How many of those deaths were still avoidable?

Of the 124 losses in the 5,000-piece public-bag group, **120 came on an arrival**, including 89 packets of six or seven. The median board before the losing move was 16 rows high, with 13 gray rows. At that height, moving the top block sideways can unblock a spawn but cannot absorb seven new rows on its own. Clearing lines before they rise can make the difference.

I used the [separate TypeScript enumerator](scripts/last-chance.cjs) to revisit the last two decisions with the exact arrivals revealed. It found a different surviving final lock in 37 games. Looking back one more turn raised that to **51**. No two-lock escape was found in 73 games under the tested input and loss rules. The judgment here ends at the next spawn.

How long can the saved game last? Following the [intervention plan](rescue-plan.md), I replayed each of those 51 games from the beginning, substituted the *first* solution found and gave the ordinary planner control again. All 51 got through the losing turn using real inputs. No later decision was overridden.

| Intervention | Games | Median extra locks | Alive 10 later | Alive 100 later | Alive 500 later |
|---|---:|---:|---:|---:|---:|
| One turn | 37 | 11 | 19/37 | 10/37 | 9/36 |
| Two turns | 14 | 7.5 | 5/14 | 5/14 | 4/14 |
| All | 51 | **9** | 24/51 | 15/51 | 13/50 |

One game had fewer than 500 turns left before the cap. A single rescue reached 5,000. The mean gain of 453 locks was dominated by a few long runs. The median describes the typical opportunity much better. These are selected losses with a known future, excluded from all policy comparisons. Three [input traces](evidence/rescues.jsonl) show the range.

- **Seed 160,002.** Placing the I vertically followed by a J survived the seven-row arrival on turn 2,076. The next piece locked in the hidden rows. One extra lock.
- **Seed 160,048.** On turn 589 the bot held for an S. Seven rows rose and blocked the next piece. Only two of 34 final placements survived. Keeping the I and issuing `move_to_right,rotate_ccw,hard_drop` put it vertically in column 7, counting from zero. Normal play then lasted to 4,678, a gain of **4,089**.
- **Seed 160,063.** The bot already wanted the held Z. Changing its destination on turn 2,213 was enough. The only surviving placement of 26 took the run to 5,000.

See the [final positions](evidence/last-marathon.jsonl), [escape counts](evidence/marathon_escapes.csv), [counterfactual replays](scripts/rescue.cjs) and [follow-up outcomes](evidence/rescues.csv). The next question is whether a player **without** future information can use these opportunities often enough to justify the other decisions it would change.

## Does a simple safety rule save games?

**A rigid seven-row reserve made things worse.** I gave [the controller](scripts/reserve.cjs) the number of turns since the last visible rise. It knew arrivals were at least five turns apart and the largest packet was seven. It never saw the next amount or date. Starting at the first possible turn, check whether the normal decision would survive a seven-row lift. If it would fail, repeat the search with that survival test required on the first move. Take the ordinary decision if the restricted search has no answer. Wait until hold is full to keep the queue accounting identical.

In this [new test](reserve-plan.md), 256 streams ran up to 2,000 pieces under each rule. The five-row check and a version that waits until turn twelve before checking for seven were secondary comparisons.

| Rule | Completed | Mean locks | Mean difference from control, 95% interval | Changed decisions | Changed games |
|---|---:|---:|---:|---:|---:|
| Control | 96 | 1,287 | — | 0 | 0 |
| Seven | 68 | 1,145 | **−142** (−210 to −76) | 1,296 | 221 |
| Five | 81 | 1,210 | −76 (−123 to −32) | 564 | 180 |
| Late seven | 94 | 1,283 | −4 (−20 to +12) | 47 | 34 |

Seven lasted longer on 54 seeds, tied on 108 and ended sooner on 94. It reduced blocked spawns from 43 to 30 but increased overflow losses from 111 to 139 and hidden locks from six to 19. It ran 5,643 restricted searches. Only 1,296 found a viable replacement. Its retries cost about 33 extra placement evaluations per turn, against roughly 8,014 for ordinary play. Every requested target matched the actual lock. [Complete results](evidence/reserve.csv).

At the first eligible turn a seven-row packet has probability **1 in 77** (one of eleven possible times, one of seven amounts). Different actions can also fail to smaller packets. A certain sacrifice to defend against a rare lift can leave a more fragile field for the next few pieces. This experiment rules out forcing the most conservative choice in this setup. It leaves open the case where the player can already see seven rows in a pending queue.

## Can the bot price the risk over several turns?

The [softer rule](hazard-plan.md) estimates the chance that the first new packet ends the game. For each candidate, test all seven possible lifts after clearing. If the next piece is known, check its actual spawn. Otherwise average over the still-possible pieces. Weight each fatal case by the probability of the packet arriving at that step with that amount. Charge for this risk in proportion to the [fitted cost of creating a hole](evidence/chosen.json), 1,088. The risk enters both the pruning score and the final average over the additional draw.

For example, on the fifth turn after a rise, a placement that dies to six or seven rows pays a probability of 2/77 on the current step. The primary price of eight holes makes that a penalty of 226 in the planner's units after rounding. The same danger on the fifteenth turn costs 2,487 since a packet is then due. These tests model the risk of the first rise only. A surviving lift changes the board too. The model defers that change to the next real observation.

I checked the [Rust calculation](scripts/hazard.rs) against an independent [TypeScript game test](scripts/hazard.cjs). Across 128 fields and 6,272 attempted lifted spawns, 1,960 overflowed and 432 more blocked the next piece. All [368,640 comparisons](evidence/hazard-check.jsonl) of amount, timing, spawn and price agreed.

| Risk price, in hole costs | Reached 2,000 | Mean locks | Change from control, 95% interval | Longer / tied / shorter |
|---|---:|---:|---:|---:|
| Zero | 91/256 | 1,270 | — | — |
| Eight, primary | 98/256 | 1,301 | +31 (−37 to +98) | 79 / 127 / 50 |
| Two | 101/256 | 1,319 | +50 (−7 to +108) | 61 / 157 / 38 |
| Thirty-two | 84/256 | 1,215 | −54 (−125 to +18) | 72 / 100 / 84 |

The primary comparison was inconclusive. The two-hole price had the largest observed increase, but its interval also included zero. All four evaluated about 8,016 placements per turn, and every lock matched. The extra collision checks cost time even when placement counts match. See the [full table](evidence/hazard.csv).

### A longer check on the most promising price

**Keep the original forecast as the blind default.** After seeing the short tests I froze the two-hole price and compared it with zero on [512 new seeds](hazard-plan.md#longer-follow-up-selected-after-the-first-test). This time the limit was 5,000 placements. The estimated difference was **−5.5 pieces** (paired 95% interval −94.0 to +81.8). The early gain did not hold up as a gain in mean lifetime. All 1,723,619 placements agreed with their targets.

| Frozen cost | Alive at 500 | At 1,000 | At 2,000 | At 5,000 | Mean locks | Shortest quarter, mean |
|---|---:|---:|---:|---:|---:|---:|
| Zero | 397 | 292 | 163 | 32 | 1,686 | 277 |
| Two | 406 | 294 | 167 | 30 | 1,680 | 307 |

The two-hole version lasted longer 153 times, tied 235 and ended sooner 124 times. It traded 31 fewer blocked spawns for 30 more overflow losses and three more hidden locks. The shorter quarter improved descriptively, but we chose mean lifetime as the primary outcome. Before changing the policy for players who want fewer short games, test that objective directly. [Checkpoint counts and differences](evidence/long.csv) and [game records](evidence/long.jsonl.gz).

## What changes with a visible garbage meter?

**A real warning made the last-move check useful.** This test changes what the player knows. The [referee](scripts/meter.cjs) announced how many rows were due immediately before the affected lock. The player saw no future pieces or hole positions. The second version announced the packet one turn earlier as well. On every turn the referee checked past announcements against the number of rows actually injected. [Test design](meter-plan.md) and [results](evidence/meter.csv).

| Warning | Reached 2,000 | Mean locks | Gain over no warning, 95% interval | Longer / tied / shorter | Placements checked per lock |
|---|---:|---:|---:|---:|---:|
| None | 102/256 | 1,332 | — | — | 8,020 |
| This turn | 109/256 | 1,377 | +45 (19–74) | 40 / 216 / 0 | 8,021 |
| This turn and one earlier | 115/256 | 1,403 | +71 (37–110) | 65 / 191 / 0 | 8,820 |

The one-turn player received 35,216 notices. Its usual choice failed the lift test just 177 times. Retrying with the known amount found 45 replacement moves in 40 games. In every changed game the first intervention happened **exactly on the control's losing turn**. The 40 longer games were genuine rescues. Seven reached the cap. The average cost per turn is small, but a specific turn requiring a second search still needs time for it.

The two-turn version also filtered the second layer when it saw a packet one turn in advance. It changed 46 moves early and 48 on the due turn. Compared with one turn of warning it gained 26.5 locks on average (2.0–55.7), improved 32 games and shortened three. It spent about 10% more placements per decision. All three groups recorded zero disagreements. These results concern a **public** warning in this solo scenario. They give no advantage to the unannounced version. A two-player game also needs cancellation and delay logic.

### A decision you can inspect

[Change the rise from six to seven rows](spawn-check.html) on the actual position from seed 160,048, turn 589. The horizontal boundary separates the hidden buffer from the visible well. The active piece is I, hold is S, the next five are T J L O Z. There are ten gray rows, and the top gray row has a gap in column 7. The two legal paths have different consequences.

| Decision | Actual commands | Cells occupied before clearing | Result on a seven-row rise |
|---|---|---|---|
| Hold for S | `hold,move_right,rotate,hard_drop` | 275, 285, 286, 296 | No clear. Three of the four T spawn cells are occupied. |
| Keep I | `move_to_right,rotate_ccw,hard_drop` | 277, 287, 297, 307 | Row 30 clears. The stack drops one row and the T fits. |

Cell IDs equal `10 × row + column`. The next T needs 194, 203, 204 and 205. With the S, the original two blocks on row 27 plus the new cell at 275 rise into 203, 204 and 205. With the I, that row moves down once before rising and leaves the spawn open. Both actions pass the check for every smaller lift, including six. The [position record](evidence/position.jsonl) includes the full starting board, both post-clear fields, all 16 lift outcomes and exact conflict cells. [Rebuild the fixture](scripts/position.cjs) to test a future change.

This example comes from the separate 5,000-piece hindsight study. The meter comparison used different seeds. A player learning to dig can use this case to see why the shift of a single row is sometimes more important than the shape of the surface.

## Where I would start

For a first implementation, use **width 12 and five locks** where sustained pressure is modest. Keep a width-six, three-lock fallback with a verified path. For a dedicated survival setting, try **width 24 with all visible pieces, the frozen fit and one public-bag draw**. Run the costly stages in a worker with a deadline. Treat all current weights as starting hypotheses after the production rules change.

