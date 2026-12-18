# Can Z-Spin win a match?

**The best evidence so far favors training for wins while preserving the board.** A wider search helped, then doubling it again bought little. Changing fourteen coefficients gave a much larger gain. The trained prototype scored 74.8% against original Cold Clear at one short request delay, with a paired 95% interval of 69.6–80.0%. Other opponents and more thinking time are much harder tests.

These were local, offline matches. The audited Z-Spin app has no such competition mode. Its prototypes used the real game for input playback, collision, clear labels and top-out. I added a symmetric [referee](scripts/matches.cjs). The opponents ran their own search with different timing, scoring assumptions and adapters. **These scores cannot establish a world ranking.** See [all series](evidence/versus.csv), [paired changes](evidence/match-deltas.csv) and [reproduction instructions](methods.md#rebuilding-external-comparisons).

## Start with the solo controls

An attack engine might take longer to dig because it is building a counterattack. To separate that from failure, I started the native Cold Clear executables on Z-Spin's actual boards. I gave each a fresh state on every move, five previews and an 8 ms delay before asking for a suggestion. The stock game handled the lock. This early control used quarter-turn routes. Each entry shows completions out of 256 on discovery seeds 101–356, followed by any path failures.

| Policy | 500 from empty | Dig 10 | Dig 16 | +2 every 10 | +4 every 12 |
|---|---:|---:|---:|---:|---:|
| Original Cold Clear | 245 (11) | 255 (1) | 253 (3) | 236 (20) | 229 (6) |
| Cold Clear 2 | 256 | 256 | 256 | 256 | 145 (3) |
| Local Survival, width 6, depth 3 | 256 | 256 | 256 | 256 | 256 |

The first four shortfalls for original Cold Clear came entirely from unsatisfied route requests. In the last column there were also 21 actual deaths. Cold Clear 2 had 108 deaths there including one hold failure. Median successful dig times for ten rows were 40 and 45.5 pieces. The reference results are specific to a cold start and the limited adapter. Repeatedly resetting a graph discards one of its main advantages.

In the early attack tests, that same local Survival won only **4 of 128** games against original Cold Clear and **2 of 128** against Cold Clear 2. Each used an 8 ms delay before requesting a move. Simply switching from Survival to a T-spin specialist did little. At width 12 and depth 5 against original Cold Clear with reuse, Spin had 13 wins, 99 losses, 12 draws and four invalid games. A player that always retreats and rarely threatens is easy to pressure.

## What changed in Tempo

The [first attempts](evidence/versus.csv) with no spin bonus filled the 350-round cap with draws. With only ordinary clears, Right and Center drew 255 of 256 games. A combo rule still left 247 draws. I kept these diagnostic runs separate. The main [rule sheet](versus-plan.md) includes a spin scoring correction for **both** players.

- Both sides take one lock per round with the same bag stream. Each seat has its own garbage holes. Play each seed again with the engines exchanged. Either player can hold or use an allowed half turn. A move needs an executable local path.
- The game awards a spin only when its lock logic recognizes one. A stationary hard drop preserves the last action. Ordinary clears send 0, 0, 1, 2 or 4 for zero through four lines. Spin clears send 2, 4 or 6. The display can replace a spin with a perfect clear. In that case add six to the ordinary attack. Consecutive difficult clears add one. Consecutive line clears add another point every second clear after the first, capped at four.
- The current attack cancels waiting rows first. Clearing delays the rest. A non-clear lets up to six waiting rows rise before the next spawn. Newly sent attacks cross at the end of the round. No rise on the last round. A simultaneous death or a live pair after 350 rounds draws.
- An unroutable or unissued suggestion, plan disagreement, failed hold or playback fault invalidates a spin match. It gives neither side a win. The per-series estimate requires two valid games for a seed. **W–L–D** counts every adjudicated game, including single usable games from a broken pair. This explains why raw counts and the point estimate may differ slightly.

[Tempo](scripts/beam.rs) carries the streak and back-to-back flag with every hypothetical board. It gives 40 reward units per row of attack, pays 28 per line cleared and 30 for spending a T away from a planned spin, and adds 38 for a quad and 12 for a planned spin. Future gains lose four percentage points of weight per lock. A plain double can cost more material than the attack is worth. The same double at the end of a combo can be attractive. A second score values the resulting field, possible well, exposed garbage gap and accessible T slots. The search keeps only surviving outcomes at each layer.

This model has limitations. Only a subset of spin finishes is explicitly generated. A normal path can earn an unplanned spin. Display substitutions, internal chain updates and reference evaluations can differ. Tempo receives no pending total or opponent board. The reference engines receive the public field, revealed pieces, reserve, chain state and inferred bag remainder. They get no forecast of the other player's next attack.

## Did more search help?

The [first planned comparison](versus-plan.md) used width 12 and depth 5, with a shorter horizon when hold was empty. The opponent could reuse its tree until a rise. On the same seeds I tried more width and the last public piece. I then [repeated the 48-wide policy](replication-plan.md) on previously unused seeds.

| Z-Spin policy | Opponent | Delay | W–L–D | Invalid | Complete pairs | Points, 95% interval |
|---|---|---:|---:|---:|---:|---:|
| Tempo 12×5 | Cold Clear | 8 ms | 163–342–1 | 6 | 250 | 32.1% (28.0–36.2) |
| Tempo 12×5 | Cold Clear 2 | 8 ms | 294–218–0 | 0 | 256 | 57.4% (52.9–61.9) |
| Tempo 48×6, fresh seeds | Cold Clear | 8 ms | 270–238–0 | 4 | 252 | 52.8% (48.8–56.7) |
| Tempo 48×6, fresh seeds | Cold Clear 2 | 8 ms | 417–94–0 | 1 | 255 | 81.6% (78.4–84.7) |
| Tempo 48×6, fresh seeds | Cold Clear | 25 ms | 105–147–1 | 3 | 125 | 41.8% (35.6–48.2) |
| Tempo 48×6, fresh seeds | Clys | 25 ms | 106–22–0 | 0 | 64 | 82.8% (76.6–89.1) |
| Tempo 48×6, fresh seeds | Lemon Tea 2 | 50 ms | 32–95–0 | 1 | 63 | 25.4% (17.5–34.1) |

**The main 48-wide replication against original Cold Clear was inconclusive.** Even though there were more wins than losses, its interval includes 50%. In the original matched exploration, moving from 12×5 to 48×6 raised the score against that opponent by 18.2 points (9.5–26.7) on 121 shared valid seed pairs. Against Cold Clear 2 the improvement was 26.8 points (18.9–34.3) on 127. This change bought both width and depth.

At **96×6** the extra width alone added 0.6 points against original Cold Clear at 8 ms (−5.5 to +6.7), 2.0 against Cold Clear 2 (−3.9 to +7.9) and −0.8 against Lemon Tea 2 (−13.5 to +11.1). Against original Cold Clear at 25 ms, it *lost* 10.8 points (−19.9 to −1.3). The 96-wide version also used the [compact generator](speed.md). Native rivals can keep thinking during other work. Treat the last result as a warning to test timing and policy together, without assuming larger widths are inherently weaker.

### Budget and adapter details

An 8 ms delay means the adapter waited before asking for a proposal. Against 48-wide Tempo, the measured mean time per locked piece for the original and second Cold Clear was 8.39 and 8.34 ms. Clys took 32.53 ms at a 25 ms delay. Lemon Tea 2 took 52.39 at 50. The local 48-wide planner plus route averaged 5.45 ms against original Cold Clear in the 8 ms comparison, with 8.6% above 8 ms and 4.2% above 16. Those figures used the earlier generator. [Browser measurements](speed.md) compare the same positions across implementations.

The [adapter](scripts/cc2.cjs) uses the protocol’s bottom-up rows and true rotation pivots, then compares the exact set of four cells with a local path. It advances the two Cold Clear variants with `play` then new reveals. For Clys and Lemon Tea 2, which buffer pieces, it sends new reveals first. Those C++ console adapters offer multiple spin labels for identical cells. A full T-spin is accepted only if it can be routed and recognized on the board. Otherwise their ordinary option for those same cells is used. No alternative landing is substituted.

For example, in the 48-wide replication at 8 ms, original Cold Clear received **42,669** suggestion requests but only **6,690** starts. Its four invalids were unreachable placements. Cold Clear 2 had one failed hold. Lemon Tea 2 received a fresh state on all 10,647 decisions and once had no suggestion. The longer delay is a compatibility accommodation for a minimum search depth. These settings describe the wrappers tested here. They are not native competition configurations.

## Sold Slear 1.4

The [upstream profile](engines.md#sold-slear-and-the-s2-lab) is designed for a longer queue and its own competition rules. I built the unmodified Rust WASM module, used its own JS interface and adapted the visible information to six pieces including the active one. One WASM session per game received a fresh state on each decision. I supplied the reconstructed remaining bag and no pending rows. This [test](sold-plan.md) varied the search budget. Tempo used the compact 48×6 implementation throughout.

| Sold Slear selections | W–L–D for Tempo | Invalid | Valid pairs | Tempo points | Mean time per lock, Tempo / Sold Slear |
|---|---:|---:|---:|---:|---:|
| 256 | 146–88–6 | 16 | 114 | 62.1% (56.1–67.8) | 3.26 / 7.60 ms |
| 2,048 | 22–97–0 | 9 | 57 | 18.4% (11.4–25.4) | 3.12 / 64.61 ms |

On 54 seeds with four adjudicable games, increasing the rival's budget cost Tempo **39.8 points** (−49.5 to −29.6). Awarding Tempo every invalid game at 2,048 selections would still leave just 24.2% of all available points. This is the clearest sign in this series that the prototype has room to grow.

The full profile reported zero retained decisions in 11,957 requests at this queue length. The smaller budget reported 59 in 28,112. Both reported zero credited selections. The different spin rules also matter. In the 2,048 run, the adapter encountered 1,195 non-T spin declarations. It kept the hold choice and exact cells while dropping the non-scoring rotation requirement. It still required a grounded final rotation for a requested T-spin. The local referee supplies no extra points for a non-T spin. This is a portability test for the source as adapted. It does not reproduce the published champion setup.


### Why the 25 suggestions failed

I re-ran **all 25** invalid Sold Slear games from the two initial series. Both players' digests, failure rounds and statuses matched. In every case the four selected cells were empty, in bounds and supported. No legal path reached them under the tested local rules. Removing the final-rotation requirement or raising the initial active pose by one or two rows still recovered none. The [saved poses](evidence/routes.jsonl) and [counterfactual paths](evidence/kicks.jsonl) explain the split.

| Required change in an isolated route test | Games explained | Evidence |
|---|---:|---|
| Use the external engine's native quarter-turn offsets for I | 13 | Its public compatibility table alone recovered 11. The native offset calculation recovered the other two. |
| Substitute the external half-turn list | 9 | Five T placements and four L placements. All nine still had to satisfy the requested spin finish where applicable. |
| Restrict rotation attempts at the proposal ceiling | 3 | Three Z placements at height 19. Each stayed unreachable on the full physical board even with the other offsets. |

Two examples show why changing the scoring system alone would miss the issue.

1. **Seed 61,019, both seats.** The board is three rows tall. An I needs to enter the last four empty cells of the bottom row. A shift to the right wall, soft drop, two counterclockwise rotations and a lock works with the native offset order. Z-Spin's current order cannot reach those cells.
2. **Seed 61,005.** A Z needs to fit into the top of a stack 19 rows tall. With the ordinary 40-row physical board, the first successful rotation can move into the buffer. Rejecting anchors above the visible field lets a later kick move the piece down into the desired cavity. Two left taps, a clockwise turn and a drop then suffice. A legal earlier kick cannot be skipped in Z-Spin. Restricting the frontier changed which rotation the simulator treated as legal.

The [diagnostic](scripts/kicks.cjs) reads [the native quarter-turn calculation](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/src/movegen.rs#L971-L1011), [public compatibility rotation behavior](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/src/f14_compat/reach.rs#L360-L383) and [Z-Spin's lists](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/src/constants.ts#L43-L76). It checks matching cell offsets before changing one rule at a time. The external code itself [distinguishes the exploration ceiling from physical collision](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/src/movegen.rs#L1017-L1033) and includes [a regression test for the distinction](https://github.com/61bi-234469/s2-bot-lab/blob/06ed00b8f8e1361ebfafae0c32a84dcb5933a072/bot/cold-clear-2-s2/src/movegen.rs#L1434-L1464). The last three are a sufficient explanation under the reconstructed rule change. The engine did not return an internal predecessor trace proving the exact path it considered.

Keep the original adjudications. A better adapter should request a ranked set and choose the highest **verified** move under a declared common ruleset, then report fallback frequency and rank. If the protocol supplies only one move, record the incompatibility and preserve the failing position for both authors.

## Ideas that did not win their tests

**Giving the planner an incoming count.** Shield values pressure and projected headroom. It knows the number of waiting rows. It approximates their height without inventing their holes. Against original Cold Clear at width 12 and depth 5, its estimated change from Tempo was −1.4 points (−10.2 to +7.3). Against the second engine it was +6.2 (−2.0 to +14.6). Neither result resolves the question. Test a timed queue and explicit cancellation next. Giving only Shield extra information also prevents a clean comparison of opponent strength.

**Voting by surviving descendants.** [Several bots](engines.md) consider how many successful continuations support a first move. I tried counting every retained child across layers by its first move's occupied cells, kind, hold and spin. The candidate must still have a descendant at the deepest completed layer. At 48×6 the pure vote lost **59–197** to ordinary best-leaf Tempo, for 23.0% of points (18.4–27.7). A softer blend subtracting `60 × visits / width` from the cost lost **104–152**, or 40.6% (34.8–46.5). Neither method scored above half at 12×5 or 96×6 either.

A global beam already favors moves with many cheap immediate children. Counting survivors can reward easy duplication and drown out a narrow best response. This is a hypothesis for why the shortcut failed. It leaves open the value of independent lines of exploration, deliberately reserved root diversity or counts collected over different unseen draws.

## Train for the match result

The [optimizer](scripts/tactics.py) retained four of sixteen candidates per round for eight rounds. Each round played twenty seeds with exchanged seats against default Tempo. After deduplication, seven contenders saw 64 validation seeds. The winner scored 72.7% in validation. I froze its [parameters](evidence/tactics.json) and ran the [test plan](tactics-plan.md) on new games. [All candidate scores](evidence/tactics.csv) include the mirror control.

| Term | Tempo | Trained |
|---|---:|---:|
| Cost per cleared line / using a T without a planned spin | 28 / 30 | 23 / 14 |
| Quad bonus / discount per future lock | 38 / 4% | 36 / 8% |
| Hole / adjacent height step | 43 / 3 | 54 / 2 |
| Height above eight / squared excess above thirteen | 12 / 9 | 25 / 17 |
| Remaining garbage / cover over the next gap | 13 / 7 | 25 / 13 |
| Ready well with an I nearby / T slot multiplier | 13 / 1 | 12 / 0.833 |
| Back-to-back / each streak step up to six | 20 / 5 | 12 / 10 |

On seeds 57,001–57,256 at 12×5, the trained version beat its training opponent **337–132 with 43 draws**. It earned 70.0% of points (66.2–73.7). At 48×6 on the first 128 seeds, it went **172–77 with seven draws**, 68.6% (62.7–74.0). No match in either series was invalid.

The 12-wide winner **sent fewer rows per piece**, 0.448 versus 0.498. It also cleared fewer spins, 4.1 versus 5.7 per hundred locks. At 48-wide both generated 0.771 rows per lock to three decimals, yet the trained version lost to a rise only 58 times versus the original's 141. This is why attack per piece is a diagnostic and winning is the objective.

For the external check, both policies played the original Cold Clear at an 8 ms delay, width 48 and depth 6 on the same 128 seeds. Tempo scored **56.8%** (144–109–0, three invalid) and the trained version **74.8%** (183–58–12, three invalid). On 122 seeds with all four games valid, training gained **18.4 points** (10.2–26.4). This is specific to these budgets and includes variability in an external engine's choices.


## Which coefficients mattered?

Giving more weight to survival produced the largest measured improvement. In a [three-factor test](mechanism-plan.md) I switched three groups of coefficients independently. Every mixture faced ordinary Tempo at 12×5 on both sides of the same 256 seeds. The identical-policy control gave 50% and identical same-seat trajectories. All 4,096 games were adjudicated.

| Group switched to the trained values | Mean change in point share | 95% interval |
|---|---:|---:|
| Board safety, including access to garbage | **+9.2 points** | +6.5 to +11.9 |
| Future attack potential, including chain value | +6.6 | +4.1 to +9.1 |
| Immediate events and how much future rewards count | +3.8 | +1.4 to +6.2 |

Each effect averages the difference across the four settings of the other two groups **within a seed**. Switching everything at once gained 19.7 points (15.9–23.4) over the control. The event and safety terms partly overlapped. Adding the event changes helped 8.2 points less on average with the safety changes already present (3.0–13.2 less). See [all eight contrasts](evidence/factorial.csv). The test changes families of weights. It cannot assign the effect to one coefficient.

| Trained groups at 12×5 | Points | Average peak height per board | Holes per board | Garbage removed per piece | Rows sent per piece |
|---|---:|---:|---:|---:|---:|
| None | 50.0% | 10.21 | 6.93 | 0.193 | 0.489 |
| Events | 58.8% | 9.31 | 6.10 | 0.212 | 0.489 |
| Future | 59.6% | 9.07 | 5.77 | 0.208 | 0.492 |
| Safety | 65.5% | 8.52 | 5.16 | 0.233 | 0.483 |
| Events and safety | 65.8% | 7.79 | 4.52 | 0.246 | 0.465 |
| Events and future | 66.5% | 8.20 | 4.98 | 0.227 | 0.482 |
| Safety and future | 70.6% | 7.98 | 4.65 | 0.244 | 0.472 |
| All | 69.7% | 7.29 | 4.02 | 0.252 | 0.452 |

Height is the highest occupied column after each actual lock, including rises. The hole count includes covered garbage gaps. These are per-lock observations across games of different lengths. The opponent can behave differently in each row. We can say the safety changes won more points. We cannot say how much of that effect came from height versus hole count.

At 48×6, safety alone took 66.2% and all groups 71.7%. The change from safety to all was +5.5 points (−1.8 to +12.7) on 128 paired seeds. There is not enough information to pick a new coefficient set from the small differences at the top. I kept the originally selected vector through the following tests.

## Do different garbage rules change the result?

I varied two rules in [2,048 additional games](transfer-plan.md). The trained and original policies faced each other at 12×5 on 256 new seeds with both seats swapped. Each policy continued to cancel incoming rows with its attack. The changes affect when the leftover rows rise and whether they form a clean channel. No attempt was invalid.

| Clears delay garbage | Holes in a single rise | Trained W–L–D | Both alive at cap | Points, 95% interval | Sent per piece, trained / original |
|---|---|---:|---:|---:|---:|
| Yes | Independent | 332–148–32 | 6.3% | 68.0% (64.1–71.8) | 0.447 / 0.502 |
| No | Independent | 340–172–0 | 0.0% | 66.4% (62.3–70.5) | 0.514 / 0.514 |
| Yes | Same column | 336–72–104 | 20.3% | 75.8% (72.7–78.8) | 0.534 / 0.578 |
| No | Same column | 399–110–3 | 0.6% | 78.2% (74.5–81.8) | 0.610 / 0.590 |

Changing both rules increased the trained policy's advantage by **10.3 points** (4.7–15.7) relative to the first row. Shared holes alone added 7.8 (3.2–12.4). Taking away delay alone changed it by −1.6 (−6.6 to +3.5). A game with a clear delay and tall aligned channels produced many more draws. That makes the round cap part of the apparent strength of a play style.

The result traveled across these local changes against **one opponent**. A different attack curve, unequal placement speeds or a timed garbage queue could still reverse it. Check both rules and rival before promoting a new default.

## A harder external test

I kept all fourteen trained values fixed and switched to [stronger configurations](challenge-plan.md). Both local policies now used the compact generator at 48×6. The test alternated which policy played first in blocks of 16 seeds. Original Cold Clear had a 25 ms request delay and could keep searching until a rise. Lemon Tea 2 had a 50 ms delay and a new board every turn. Sold Slear used its full 2,048 selections, with the same shorter queue and adapter as above.

| Rival | Z-Spin policy | W–L–D | Invalid | Complete seed pairs | Point share, 95% interval | Mean ms per lock, Z-Spin / rival |
|---|---|---:|---:|---:|---:|---:|
| Cold Clear | Tempo | 105–149–0 | 2 | 126 | 41.3% (34.9–47.6) | 3.25 / 25.51 |
| Cold Clear | Trained | 146–95–14 | 1 | 127 | **60.2% (54.5–65.9)** | 3.19 / 25.51 |
| Lemon Tea 2 | Tempo | 27–101–0 | 0 | 64 | 21.1% (14.8–27.3) | 3.26 / 52.31 |
| Lemon Tea 2 | Trained | 50–66–12 | 0 | 64 | **43.8% (35.5–52.3)** | 3.14 / 52.34 |
| Sold Slear | Tempo | 35–78–1 | 14 | 51 | 31.9% (22.5–41.2) | 3.09 / 63.62 |
| Sold Slear | Trained | 44–55–16 | 13 | 53 | **44.8% (36.3–53.3)** | 2.92 / 61.05 |

The best evidence of transfer is against the first two opponents. Against Cold Clear, training raised the score by **18.0 percentage points** (9.4–26.6) across the 125 seeds with all four games valid. Against Lemon Tea 2 the increase was **22.7 points** (11.7–34.0), with 64 complete seeds. The trained version still lost more games to Lemon Tea 2 than it won. The interval around its absolute strength includes parity.

Against Sold Slear, **only 44 of the 64 seeds** were fully comparable. The trained version scored 42.0% against 31.3% on that subset, a gain of 10.8 points (−2.3 to +23.3). Excluding problematic games can select easier or harder positions. These data leave the true direction of the improvement uncertain. The [paired estimates](evidence/match-deltas.csv) use the intersection, which is why subtracting the table's two individual scores gives a different number.

### What if the invalid games all went one way?

Give every invalid game zero points for Z-Spin, then give every one a full point. Under these two extreme assignments, the original and trained point shares span **41.0–41.8% and 59.8–60.2%** against Cold Clear. Against Sold Slear the corresponding ranges are **27.7–38.7% and 40.6–50.8%**. Lemon Tea 2 had no invalid game. These are bounds on the recorded attempts under the stated assignments. They are separate from the uncertainty intervals across seeds.

### A new check on the route diagnosis

The 27 invalid Sold Slear games in this harder comparison are separate from the original 25. I reran each match up to the failure, including the trained weights where applicable. Both trajectory digests and the failure turn matched every time. Removing the spin requirement or starting one or two rows higher still fixed none. The [additional positions](evidence/challenge-routes.jsonl) and [rule tests](evidence/challenge-kicks.jsonl) gave these counts.

| Change sufficient to reach the requested cells | Cases |
|---|---:|
| Alternate half-turn kicks alone | 18 |
| Alternate native quarter-turn kicks alone | 7 |
| Both kick changes together, neither on its own | 1 |
| Also enforce a ceiling on the anchor during movement generation | 1 |

The remaining case at seed **59,054** was an L on a stack 19 rows high. With the stricter ceiling it reaches the left wall and rotates. With the 40-row physical board the earlier successful kick prevents that landing. This repeats the earlier phenomenon with a different piece. The diagnostic identifies sufficient simulator changes and does not read the rival's internal move trace. All 52 attempts across both studies remain excluded under the original rules.

### What I would take from the matches

The current prototype has a credible target to build on. It can beat a particular configuration of the original Cold Clear under a reproducible local scoring system. There is still no demonstrated advantage against the tougher Lemon Tea 2 and Sold Slear configurations. A head-to-head claim needs agreed inputs and timing, reliable paths, robust results over opponents, and an independent rerun. The [roadmap](roadmap.md) sets out that test.
