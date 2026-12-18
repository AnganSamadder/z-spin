# Offline Z-Spin guest experiments

All times are UTC on 13 December 2026 unless specified.

## 19:39  Freeze the comparison

Checked 182 v50k files and copied the overlay by tar. The stock Wasm hash matches the historical archive. DESIGN.md reserved 1690001–1690128 before testing. The public 4 pps bridge returns six queue entries including the active piece and aggregates known arrivals by lock. Its move requests already suffice for ordinary non-T mini-spins. If a landing cannot move up, down, left or right, the entry had to be a rotation. The bridge can credit that rotation despite an ordinary request. No protocol change planned.

## 19:42  First measurements

On 1640001–1640008 v50k drew five and lost 27. Mini clears per 100 placements were 7.9 for Z-Spin and 15.4 for the opponent. Quads were 7.6 and 7.0. A chain of five or more was active on 13.9% and 48.5% of placements, respectively. The raw attack deficit was 0.147 per Z-Spin placement. A cap of 350 locks makes the late attack multiplier unreachable. The v50a diagnostic first stopped inside the TypeScript response check before finishing a game. Its wire accepts a Boolean B2B, so I restarted with the matching guest.cjs. This driver differs from charge.cjs only in the representation of that public counter.

A bit-for-bit rebuild worked with rustc 1.100.1, locked dependencies, wasm-bindgen 0.2.100 and wasm-opt 130. Cargo used local scratch and Rust remapped its dependency path to the one in the signed control. Without the remapping the panic messages embed a longer source path. This did not require any writes to the controls.

The older v50a finished 0/1/31 with zero invalids on these same eight development deals. It uses drops for many later placements, rewards T mini-singles like normal T spins, uses the home combo schedule, budgets six rows per rise and misses surge and early in-flight cancellation. In 5,167 placements it earned 2.0 surge rows per 100. Almost every mini was a T. With v50k the number of ordinary singles nearly halved, and surge rose to 13.4. Both are still a long way from converting difficult clears reliably.

## 19:46  Chain pilot

Putting more value on the chain, penalizing small breaks and rewarding mini-spins brought the fraction of locks at chain five from 14% to 29% and 33% in the first two trials. Unfortunately full doubles fell from 4.1 to 3.4 and 2.6 per 100. Both trials came in below stock attack. Trading four rollout slots per continuation for speed helped CPU in those trials, which also changed the search. The next speed check removes redundant cell sets and identical hold swaps while keeping the original candidates and budget.

## 19:48  Repeated choices and forecast audit

I removed the second scoring pass over symmetric I, S and Z cells only after the kick graph had already explored all orientations. I also skipped an identical filled-slot swap when it would lead to the same state. On 1640001–1640002, eight games with the original scoring produced identical event digests on all 1,365 Z-Spin turns. Average expansions fell from 46,870 to 33,726. Mean thread CPU fell from 14.92 to 13.40 ms. This was an instrumented replay check.

I saved the public observations of those same turns under scratch, then independently checked how v50k would score the recorded moves. Of 537 clears, it valued one mini-double as a normal T-spin. On nine clears it would have advanced the second packet too early after an attack canceled part of the first one. For example, if two rows arrive next lock and four the lock after that, canceling one leaves one, then four. Taking the minimum of two and the five remaining would deliver two, then three. The correct calculation subtracts the size of all later packets from the remaining total and clamps at zero. The fourteen-lock opening rule can double cancellations under a condition on prior sends. The wire does not expose that counter, so the guest keeps a single-rate forecast. There were no incorrect cancellation amounts on this small diagnostic.

## 19:53  Separate rules check

The second screen increased the penalty for spending a T and tested rising pressure and larger sends. None closed the attack gap. The strongest of those four on six deals won 3, drew 3 and lost 18. All 256 games from the first two groups including controls passed rejudge. I used the original public input and response format for the next group. I tracked the final T kick separately, checked both front corners, removed the automatic promotion for a T double, and simulated the higher post-clear spawn. I also extended the combo minimum and B2B counter past their home caps. The first trial with these corrections and stock scoring finished 1/5/18 against both opponents combined.

## 20:01  Keep the reachability graph, speed up the drop

The six attempts to put extra value on immediate downstacking scored between 4.2% and 10.4% on the first development block of six deals. They often produced mini clears at nearly the opposing rate, but normal T-spin doubles stayed around three per hundred and many chains ended before ten. One example is included as the room probe. In the left seat on development deal 1640002 against neural, lock 40, an I in the second column could clear two garbage rows and a third line. Instead stock held out for a different attack, placed the I with no clear, took two rows and eventually topped out at 53. This is a diagnostic, not proof that the other choice wins.

I timed a different way to find sonic drops. It transposes five rows at a time using Z-Spin's existing height lookup. The number of consecutive legal pivot positions gives the depth of a drop without stepping down. On 300 public inputs sampled from the eight reruns, all six passes produced the same candidates, costs, depths and expansion counts. The original collision path took 14.54 and 14.84 ms per turn. The new drop path took 12.67 and 12.76. Changing the queue as well was unhelpful. I kept the ordinary queue. Those timings are a local speed check, separate from full matches.

## 20:10  Second development block and testing

I moved the next comparisons to 1640311–1640316, twelve games per brain. The same selection criteria apply to every approach. Any invalid on a candidate is a reason to investigate and retest. Compare the actual game points first, including splits by brain and win counts. Use CPU per decision and the attack gap to distinguish costly or fragile changes. Check promising results on more development seeds before freezing a patch.

Stock drew six and lost eighteen. A trial aggressively protecting its charge reached ten on 19.2% of placements, close to the opposing 21.4% in those games. It still lost 23 of 24 because it let ordinary T-spin doubles fall to 1.8 per 100 and lasted only 84 turns on average. Adding a small cost for every turn spent high kept another trial alive for 245 turns and produced 9 draws, but no wins. Paying extra to receive garbage, aligning the first gray row with the ordinary surface and increasing the price of spent lines also failed to establish a clear advantage.

The signed overlay's native tests use the pre-guest Chain API. Cargo reported four calls missing arguments and two literals missing fields. test-compat.patch supplies the missing inputs without changing any assertions. After that adaptation the stock build had 94 passes, 24 failures and one ignored test. The home assertions expect different kick ordering, spawn height, sky boundary and scoring among other things. I kept this adapter separate for a matched comparison. The added guest checks use a row-by-row collision oracle for the sonic drop graph and test attack and transit rules separately.

## 20:23  Material, timing and pressure

The five initial rule tests passed, including the placement oracle over synthetic boards. In the second six-deal block the corrected rules with the faster drop path scored 1/7/16 at 11.83 ms per decision. Moving the forecast earlier, to lock three or four when a sampled gap might matter, yielded 0/3/21 and 0/6/18. Rewarding T doubles lifted their frequency above five per hundred in one pilot, but it only drew three and lost 21. I tried sending smaller separate attacks and avoiding clean four-to-seven-row packets. Two wins and five draws with the stronger adjustment matched the points from the rules-only guest on these deals. A scratch wrapper edit interrupted reporting after the T-double pilot finished. I checked all 24 saved histories through rejudge and resumed the remaining variants.

I counted ordinary cells by accounting for four occupied squares per placement, ten per line removed and nine per garbage rise. Any mino placed inside a one-gap gray row completes it. I checked the resulting gray totals against both players' recorded digs. Across the stock controls and the fast rules trial, after the opening 15 turns, Z-Spin averaged 7.25 garbage rows with 16.9 ordinary cells. The opponent averaged 5.16 rows with 19.0 ordinary cells. In one trial that strongly protected the chain, Z-Spin averaged almost eleven garbage rows. This helps explain the early deaths.

As a diagnostic, I regressed the next six and fifteen turns of raw attack on charge, combo, height, garbage and recent I and T use in Z-Spin's own pilot histories. The six-turn estimates associated an extra row of ordinary material with about 1.17 attack. A gray row beyond the first four associated with only 0.32. These are noisy within-game associations with survival bias. I used the contrast to test costing ordinary lines and garbage clears separately, together with a second family that values cancellation more. The next development block starts at 1641511. For these trials I save the exact public observations passed to Z-Spin outside the decision timer so I can check board features. The primary run uses the original caller without this diagnostic.

## 20:29  Reproduce the mini-double and separate useful pockets

I made a native test from the public view at lock 115 of the hand game, left seat, 1640002. The T in hold rotates into a two-line mini on the recorded squares. The referee gave it one attack. The test calls the normal expansion with eight waiting rows so the exact amount of cancellation is observable. v50k predicted four. The correction predicted one. This isolates the line-count promotion from a successful last-kick upgrade. The native test process received a termination signal while compiling. The preceding 24-game batch had finished and passed rejudge, so I reran the native check in a separate copy.

On 1641511–1641516, the control drew seven and lost seventeen. The first material trial matched those counts while reducing the attack gap from 0.149 to 0.115 per placement. A later variant distinguished a pocket beside a column open to the sky from a sealed cavity. Allowing a spin into a pocket lifted mini clears from 6.9 to 12.3 per 100, with T-spin doubles rising from 3.9 to 4.4. The attack gap fell to 0.091. The game counts were 2/5/17. Against neural alone this candidate lost half a point relative to the control. At this stage the new feature was a lead worth isolating.

## 20:38  What a reserve is worth

I saved only Z-Spin's public observations for the state analysis. I estimated later returns across six- and fifteen-placement windows from board height, material, charge, combo, surface shape, incoming amounts, held piece and at most three already visible pieces. The inputs contained no seed or information about the opposite player's position. The targets were Z-Spin's own attack, sends and a few alternative rewards with a terminal adjustment. These are exploratory least-squares associations across correlated turns, with a small diagonal regularizer. There was no attempt to reproduce the other solver's evaluator.

One fit used 39,987 windows from nine pilots. The six-lock fit with cancellation discounted and terminal outcomes included valued a held I at around 63 in units where one attack is 40. A pocket with a clear side channel was associated with about 74 more units than an otherwise similar hole. Four aligned, accessible garbage rows with an I ready were especially valuable. I used those observations to design separate tests for held pieces, pockets, clean wells and continuous charge. I deliberately kept the survival cost of a high stack even when a fit correlated height with more short-term attack. Some tall shots already had a long charge or a ready-made counter.

Simply rewarding more cancellation was unsuccessful. Three progressively larger cancellation bonuses finished 0/4/20, 0/3/21 and 0/1/23. The third managed just 1.063 raw attack per placement. The cleanest early comparison between forecasts and two different scorers also passed a dry run of the reporting script. The 48 histories contained 71,720 keys and 19,810 locks. This dry run used development games only.

## 20:54  Isolate the shape term

I removed only the open-pocket discount from the earlier shelf configuration. On the same six deals the result fell from 2/5/17 to 0/3/21, with 3.0 full T-spin doubles per 100 instead of 4.4. Increasing the discount substantially gave 0/4/20. The smallest attack deficit in this set came from a different combination of reserve values, pocket depth, run length and surface roughness. It finished 4/5/15 versus the control's 0/7/17. The gap fell to 0.027 raw attack per placement. Its 11.79 ms of mean thread time compared with 12.55 ms for the opponent in these games. Eight of its fifteen losses included an opposing surge within the last ten locks. Five turns before a loss it averaged 1.67 holes, only 0.53 of which had open sides. This suggested adding room to escape when a stack is high.

I then priced the ordinary cells actually left on the field, with diminishing returns above two to three rows. An ordinary line spends ten of those cells. A gray row spends only its missing cell. The first version, potential, finished 4/8/12 with the same points against each brain. It averaged 10.56 ms versus 11.79 ms, and earned 1.357 raw attack per piece. Adding extra value for having an I and four open aligned rows at once scored 1/7/16 with nearly identical raw attack. The carbon trial kept a stronger reserve and pocket adjustment, scored 3/8/13 and raised raw attack to 1.366. All of this is still on a six-deal screening set used for several comparisons. The next block, 1649011 through 1649018, gets the unmodified control and the three leads potential, carbon and eave before further variations. The 128 primary deals stay sealed.

## 21:18  Repeat on eight new development deals

On 1649011 through 1649018 the control went 1/10/21, potential 7/6/19, carbon 3/17/12 and eave 4/7/21. I use wins, draws and losses in that order throughout. None produced an invalid. Pilot aliases in the archive are ctrl4, pot4, coal4 and eave4. The first three had mean thread times of 13.82, 11.37 and 12.11 ms. On these deals carbon slightly exceeded the opposing raw attack rate, 1.397 versus 1.390 per placement. It still sent fewer rows, 0.892 versus 0.950. Breaking the charge at five and canceling part of a burst can turn gross parity into much less outgoing pressure.

Over the fourteen development deals played by both leading candidates, carbon gained 28.6 percentage points against hand and 3.6 against neural relative to v50k. Potential gained 25.0 and 5.4. This is reason to keep looking at the neural matchup. Both candidates see the same inputs against either opponent. I combined the stronger cell and pocket values with several intermediate chain prices and tested extra rewards for attacks that arrive in a combo.

## 21:25  Check what the scores measure

I added a separate check to the result reader. It uses the recorded cell coordinates and the arrival time of each attack to track how many gray rows have entered, remained or cleared. This is enough to reconstruct the special bonus and raw attack without inferring any unrevealed gaps. The script also counts the rows canceled beyond the ordinary one-for-one rate. The official rejudge remains responsible for every move, attack, terminal state and outcome.

In the development code I moved the shared symmetric-piece mapping into the landing module and made it possible to use the same collision masks for the ordinary movement checks. I added tests for all pivot positions near both boundaries and a separate check that the number of ordinary minos equals the summed column heights minus holes. The tests also distinguish an open-sided pocket from one whose neighbor is blocked higher in the same column. These are changes to the scratch guest only.

## 21:38  Select a larger development block

The 17 campaigns in the eight-deal screen all completed with zero invalids. Steel, a compromise between material, pocket and charge prices, won eight and drew six. Its hand score was 43.8% and its neural score was 25.0%. A larger early attack incentive, spurt, fell to 12.5% overall. The test that tied extra clearance rewards to the current danger level, vault, scored 7.8%. Bronze managed 50% against hand and just 9.4% against neural. I dropped it.

Before the next games I picked five leads. Carbon and potential had both done well on the two smaller blocks. Steel had the most wins on the new block. Alloy had seven wins and favorable results against both brains relative to stock. Burn had fewer wins but the best raw attack margin among the newcomers and a smaller deficit against neural. I will compare them with v50k on 1666511–1666542, a fresh development block of 32 deals. The normal caller runs without a view recorder. The leading criterion is game points. If the differences are small I will also consider neural performance, wins, attack rates and measured cost. This is still selection. Only the predeclared 128-deal block will estimate the final change.

## 21:39  How much flexibility to keep

The cleaner steel prototype passed all ten added native tests. Its inherited failures matched the 24 on the adapted control. The retained evidence will repeat those checks with the selected build. The source deltas for all non-control pilot binaries will also be compressed together. They are exploratory versions, some with inactive terms left by the experiment generator.

I fitted a second set of diagnostics using 120,495 Z-Spin observations. The source campaigns were potential, carbon, eave, coal4, pot4, eave4, coal, alloy, steel, burn, meter, arcade, spurt, turn, vault, crown, cinder, blast and bronze. A return sums the discounted values from this lock until the end of play. The discounts were 0.8 and 0.935 per lock. The last twelve positions of capped draws were excluded. I used 95 features from the visible field, queue, hold, incoming packets, charge, combo and elapsed opening, including an intercept. I added 20 plus 0.0025 times each column's centered sum of squares to the normal-equation diagonal before solving. I used no future observation or opponent board as a feature.

The columns of returns.csv use 40 units per attack row. Gross is attack minus 1.37. Net is attack minus half the canceled rows minus 1.12. Pressure subtracts 0.7 per canceled row, adds 0.43 for each sent row above seven and subtracts 1.05. The terminal columns add a win or loss of 22 rows to net, 18 to pressure, or 18 alone. Draws have zero terminal value. Several features overlap. Turn-to-turn dependence, selection and survival make these coefficients useful for suggesting experiments, unsuitable as confidence intervals or causal estimates.

For example, a four-deep narrow trough with no held I or I in the next three visible pieces was associated with about 46 fewer units on the shorter net-plus-terminal measure. A ready clean four with an immediately playable I was associated with about 102 more. A J or L in hold was worth another 16 relative to an S or Z. I planned separate checks of troughs, immediate quads, hold flexibility, the cost of finishing rows that block the top gray gap, and a high center near spawn. The prior candidates used one price per blocking row regardless of how many empty cells it still had.

## 21:52  First 32-deal result

On 1666511–1666542, v50k recorded 5 wins, 27 draws and 96 losses. Carbon recorded 18 wins, 58 draws and 52 losses. It scored 41.4% against hand and 32.0% against neural. The corresponding control scores were 15.6% and 13.3%. Carbon still gave up a raw attack margin of 0.066 per piece to neural. In the combined games it averaged about 31,000 expanded placements per decision, down from about 46,400 for stock. Mean thread CPU was 11.30 ms against 11.57 for the opponent during the carbon block, and 14.36 ms against 12.88 during the control block. Since the two reference timings differ, I added a speed test on exactly the same 300 public observations in alternating order.

The opening replay audit reproduced attack, digs and rises on 22,571 locks. v50a made just five non-T mini clears, versus 367 by v50k. The fourteen-lock bonus added only seven canceled rows to v50k across those 32 games. I also took the L placement from the right seat, hand opponent, 1640001, lock 83 for a native test. Its final cells are immobile and dig a gray row. The bridge accepted it as an ordinary request and credited a mini with two attack, one each for the chain and the dig. The guest should forecast that credit. Another fixture checks that the final T kick still gives full attack with just one front corner occupied.

## 22:14  Pick the leading configuration

All 768 games in this comparison passed rejudge. The five candidates all beat v50k on points, with different tradeoffs.

| Configuration | W/D/L | Points | Neural points | Mean CPU per lock |
|---|---|---:|---:|---:|
| v50k | 5/27/96 | 14.45% | 13.28% | 14.36 ms |
| Carbon | 18/58/52 | 36.72% | 32.03% | 11.30 ms |
| Steel | 20/33/75 | 28.52% | 18.75% | 11.09 ms |
| Potential | 19/32/77 | 27.34% | 17.97% | 10.43 ms |
| Alloy | 24/29/75 | 30.08% | 23.44% | 10.71 ms |
| Burn | 20/40/68 | 31.25% | 27.34% | 11.07 ms |

Alloy got six more wins than Carbon at a cost of 23 additional losses. Steel’s raw attack deficit was only 0.008 per lock, yet its score trailed by eight points. Carbon was first against both opponents separately. I picked it as the base. The paired interval of +15.2 to +29.3 percentage points versus v50k on these deals is encouraging, but it comes from selecting among five candidates. The primary comparison will use a fresh set and one frozen guest.

I set aside 1672011–1672022 for a final screen. In addition to v50k, Carbon and the earlier rules-only configuration, I will test individual changes suggested by the second diagnostic, two combinations, a few different prices for keeping and releasing charge and separate changes to the size of the continuation search. I will confirm promising results on 1685011–1685034 before using any of them.

## 22:46  Combine the shape changes

The 12-deal block gave v50k 3/10/35, the rules-only guest 3/8/37 and Carbon 6/16/26. The rule fixes have clear unit-test value but did little for the score on their own. The following checks used the same deals.

| Trial | Main change from Carbon | W/D/L | Points |
|---|---|---|---:|
| choice | Vary the held I and T prices with gray height, give J and L more credit | 7/19/22 | 34.4% |
| shaft | Charge a narrow well more when there is no nearby I | 8/16/24 | 33.3% |
| earlyi | Reward immediately playable quads, including all-ordinary wells | 10/15/23 | 36.5% |
| ridge | Count empty cells still needed to remove a covering row and refine the pocket credit | 8/20/20 | 37.5% |
| column | Price high spawn columns, covered gaps and holes at height | 7/23/18 | 38.5% |
| readyi | Combine reserve, ready quad, trough and cover changes | 7/17/24 | 32.3% |
| wedge | Include pockets, center height and a middle price for charge | 15/20/13 | 52.1% |
| strata | Try another mix of reserve, material, charge and cover values | 9/22/17 | 41.7% |

Wedge split its 24 games against neural 7/10/7 and led against hand 8/10/6. It drew level with the opponent on both mini frequency and time spent at a charge of five or more. It averaged 1.442 raw attack versus 1.406 but sent 0.930 versus 0.939. The larger share of cancellations explains the difference. Its thread time was 13.73 ms versus 13.43 for the reference. This is promising on twelve deals, with several different scoring terms changed at once. There is no basis to expect a 52% score on new deals from this result alone.

## 22:59  Keep Max fixed

The three other charge trials, middlebank, rally and strongbank, scored 33.3%, 37.5% and 38.5%. Strongbank averaged 1.398 raw attack against 1.407, yet its actual sends were only 0.878 against 0.965. Rally won eleven and lost 23. Spot widened the continuation from 12 to 15 and managed 8/18/22 at 14.57 ms versus 13.64. I dropped these alternatives. Another prototype, future, tried a fifth continuation lock. The existing Max contract checks the reported continuation length against four. Both calls returned “Invalid planner response” before a game could finish. I discarded this incompatible prototype and logged both errors in screen.txt. There was no exception for it in the caller or the count of valid games.

I picked Carbon, Wedge, Strata and Column for 1685011–1685034. Carbon won the previous larger comparison. Wedge and Strata had the two best overall results on the small screen. Column tied for third with Strongbank, had the better neural score, and adds only a few related terms to Carbon. Each has the normal search and response contract. I recorded the four binary hashes before the control started these 24 development deals. Game points on this fresh block have priority, with the neural result, wins, the preceding twelve deals and cost as secondary evidence.

## 23:00  Test the accounting

I added an explicit six-bucket oracle with 4,096 combinations of waiting and future amounts, including zero, partial cancellation, attacks reaching the next packet and the eight-row cap. It compares the search forecast after a full double, a miss, a charged quad, a miss, an ordinary double and a miss. The test models single-rate cancellation, which is what the guest can forecast without history.

The independent post-game analysis has more information. The referee tests opening eligibility for each event, including separate surge chunks and an all-clear bonus. Its opening counter gets the first surplus only. A gross check against total prior sends can be too strict when a previous clear sent several events. I added explicit event accounting to the analysis so it can test the exact cancellation and actual sends at every lock. This check cannot affect play. The main comparison will also report the matched outcome table, losses by 100 and a secondary interval around the selected guest’s score.

## 23:29  Choose Strata

All 480 fresh development games on 1685011–1685034 passed the pinned judge. Times are per decision, averaged across the two seats and opponents.

| Player | W/D/L | Points | Hand | Neural | CPU |
|---|---|---:|---:|---:|---:|
| v50k | 1/22/73 | 12.5% | 11.5% | 13.5% | 15.30 ms |
| Carbon | 15/32/49 | 32.3% | 42.7% | 21.9% | 13.09 ms |
| Wedge | 18/32/46 | 35.4% | 42.7% | 28.1% | 12.07 ms |
| Strata | 25/34/37 | 43.8% | 57.3% | 30.2% | 12.85 ms |
| Column | 11/39/46 | 31.8% | 36.5% | 27.1% | 12.70 ms |

Strata led on the fresh block against each brain and won seven more games than Wedge. Its raw attack was 1.430 per placement versus 1.406. Against neural alone the gap was still negative at 1.423 versus 1.470. Pooled across these 24 and the previous twelve deals, Strata scored 43.1% and Wedge 41.0%. Wedge had a small advantage on the pooled neural score, 35.4% against 34.7%. Those results are close enough that another selection might have chosen differently. Strata met the timing goal, led on fresh points and wins, and scored consistently between the blocks, so I chose it. I will make no further evaluator changes.

The selected version charges for the loss in ordinary cells when clearing lines. A placed piece adds four cells. Filling a garbage gap spends one, while a line of ordinary cells costs ten. I value the first twenty cells more highly and charge extra for a dangerous tall stack. The low column gets a gentler slope cost. A deep single-column well with no nearby I carries a penalty. A quad ready on the next piece or from hold is worth more than one a few locks away. An accessible overhang can be a spin opportunity. Sealed holes and costly cover still count against the board. The small separate center-height penalty tested in Wedge and Column is absent.

One row of attack is worth forty. Canceling still protects the board but costs sixteen units of potential pressure per row. I adjust the score for the change in stored charge, paying for the release and removing the previous stored value. This reduces the temptation to count the same charge several times. The score for the field and the immediate reward use the same time discount. I used hand-set integers in this patch and kept the original forecast and Max width. The CPU savings come from the movement masks, scoring each equivalent landing once, and skipping a redundant hold swap at spawn.

## 23:34  Rebuild and probe decisions

I separated the well and garbage calculations from the final board score, consolidated the landing code and rebuilt the local patch. The selected raw and clean builds replayed exactly the same 48 games on 1672011–1672022. All 24,666 locks, 90,912 keys, event digests, expansion counts and non-time statistics agreed. I rebuilt both players again in new directories. v50k matched the supplied Wasm byte for byte and the new build matched the cleaned binary. Stock Clippy stops on two terms multiplied by zero in the signed v50k scorer. I checked for precisely those two diagnostics in the control. The candidate had neither error and retained the original warning for the number of Chain arguments.

Both guests still chose the same first move in the three opening probes, including the missed triple in the room example. The mini and FIFO fixes concern predicted outcomes, so the separate native tests measure the intermediate results. For a broader look I reset the planner on each of 320 public development boards. First choices differed on 85. I added four fixed examples to probes.cjs. On view 45 the new guest clears three garbage lines with the held I. On 86 it asks for a T double with ten incoming. On 208 it clears a line with an L when a miss could lift the field eight rows. On 259 it defers an available quad with six rows in flight. These are snapshots from a common starting state. They give no information about who would win the rest of the game. I corrected the hand-transcribed square indices for 259 after the first test caught the mistake and reran both players.

The event-level opening audit counted nine bonus rows for v50k in the original 32 games, correcting my earlier aggregate estimate of seven. The missing two rows canceled a packet early enough for a later event on the same lock to be sent. The bonus remains uncommon in these matches.

## 23:35  Lock the candidate and plan the removals

I froze Strata, the analysis and the test drivers at 23:35:45 UTC. The clean patch begins f8fedfb1 and its Wasm begins 8208c276. All seventeen new tests passed. Together with the compatibility adapter, both players failed exactly the same 24 pre-existing home assertions. On the fixed positions, v50k made 14,041,903 expansions in each pass and the guest made 9,855,082. Mean thread CPU was 13.205 then 9.725 ms for stock, 8.757 and 9.075 ms for the new guest, in stock, guest, guest, stock order. The shift between the stock passes shows why I also report times measured against the reference during the actual games.

Before the primary run I arranged four separate removals on the previously used 1672011–1672022 block. Sealed removes only the credit for side-accessible pockets. Nohold removes the reserve price, keeping actual hold and well readiness. Nomass removes the value of the remaining ordinary minos. Nobank removes the reward for the change in stored charge, keeping the rules for actual surge attacks. No result here will change the frozen selection. The removal builds start from my scratch control with its test-only call adapter. That affects the historical test hunks in their saved diffs, with no effect on the release solver.

## 23:47  Verify development and open validation

The full frozen player scored 9/22/17 on the twelve repeated development deals. The change column compares each removal with that player. All intervals here are descriptive, and the effects can interact.

| Change | W/D/L | Points | Change in percentage points, 95% paired interval |
|---|---|---:|---:|
| No pocket credit | 5/14/29 | 25.0% | −16.7 [−26.0, −7.3] |
| No reserve price | 9/11/28 | 30.2% | −11.5 [−28.1, +3.1] |
| No ordinary material value | 11/15/22 | 38.5% | −3.1 [−20.8, +13.5] |
| No stored-charge adjustment | 1/20/27 | 22.9% | −18.8 [−32.3, −7.3] |

Credit for pockets and the charge adjustment gave the strongest signals. Removing the ordinary-cell value even won two more games while losing five more. It is difficult to isolate a benefit for that term or the reserve price from these twelve deals.

I sent every development history through the pinned rejudge a second time and checked each lock’s raw attack, cancellation, sending, rising garbage and digs from the events. All 4,544 games, 1,880,321 locks and 6,881,182 keys passed with zero invalids. The 121 campaigns cover 96 distinct development deals. The compressed index contains 99 distinct non-control Rust overlays. The opening games are part of these totals. No games that failed to complete are counted.

The large shift between the first and second stock timing passes motivated a separate speed diagnostic. I ran the same 300 positions twice more on one core. The two players alternated which ran first on each view, reversing the order on the next pass. I checked each hash against the earlier fresh-process measurements. They all agreed. Stock used 10.613 ms per decision, Strata 9.531 ms, with Strata faster on 361 of the 600 paired measurements. That is 10.2% less total thread CPU. This supplementary comparison reuses the same boards. It does not enlarge the gameplay sample.

At 23:47:15 the primary run began with the signed control on deal 1690001. The reserved block gets both players, both seats and both brains at the frozen settings. The replay sample repeats both players on the first two deals.

## 14 December, 00:38 UTC  Recover the stopped run

A T3 server restart around 00:32 interrupted the seventh validation block. At 00:35 I found no active runner, packer or bridge for these games. I checked the frozen player, tool and protocol hashes, then verified all 182 signed v50k files. I kept the original launcher log and made a separate local snapshot of all the completed output before resuming.

The first six packed blocks each had 128 games and matched the six hashes from the original log. The block starting at 1690097 had all 64 v50k games, 15 Strata games against hand and 16 against neural. Every one of these 863 records had its matching compressed trace. There were no abandoned temporary records. I checked the study settings, player identities, deal and seat order and event digests, compared the full blocks against the individual histories and passed all 863 to the unchanged rejudge. It confirmed 385,093 locks, 1,406,287 keys and no invalids.

I resumed with the frozen run.sh main at 00:38:08 UTC. The shipped caller verifies its study header and skips every completed game. It repacks the completed blocks and plays only the 33 missing games in the seventh block plus the 128 in the last block. This preserves all prior timing samples as well as the outcomes. A restarted process runs its first new decisions cold, which may affect thread times. Search is work-limited, and all deals and the selection stayed fixed.
