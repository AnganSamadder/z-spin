# Rebuilding Z-Spin

This is the working log for the implementation that follows the [engine study](research/roadmap.md). Times are UTC. The study describes the original build and its prototypes. Measurements below come from the changes in this checkout unless a section names another build.

## 13 December 2026

### 04:56 · Find a trustworthy starting point

I saved an untouched copy of `f384b598` for comparisons. Both existing Rust tests passed. The original release build completed with an external wasm-pack, but the game server returned HTTP 404 for both `/` and `/index.html`. The JavaScript and both engine assets returned 200. Adding a temporary page to the comparison copy got Chrome through 40 hard drops. The log contained 89 solver decisions and nine replans. A decision count clearly cannot stand in for a lock count.

I split the first repairs between four independent worktrees covering board measurements, legal legacy moves, physical locks and movement routes. The first integration target is a browser test that starts the built game, plays through the engine, pauses, resets and gives control back to the player. I will keep the original strategies selectable while testing the new search.

The evidence I want to keep includes losing seeds, the occupied cells before a clear, the garbage that actually arrived and the turn on which a planned move went wrong. A replay of the first discrepancy is more useful than the final score alone.

### 05:02 · Give the build a front door

The first server test failed twice. The server reported port zero instead of its assigned port. After fixing that, the test reproduced the missing page. Rollup now emits the host, stylesheet, icon and engine pair alongside the bundle. One build script handles both old command paths. Chrome loaded the result and switched the engine on and off with no failed requests or page errors. This first shell exists to test the wiring.

### 05:04 · Split the random streams

Seed 42 starts with `SZIOJLTZLJOSTIZLSOITJTLISZOJ`. Its first ten garbage gaps are `0 1 1 5 5 7 2 8 5 6`. I read those from the original game using the study's independent random streams, then wrote five failing tests against the live code. All five pass, including reset after a kick, a rise past the ceiling, and clearing mixed puzzle and garbage rows. The planner can reconstruct a bag remainder from draws and the selected preview length. A custom puzzle reports an unknown remainder.

### 05:09 · One lock, one score

The first Rust spawn test caught a two-coordinate disagreement. The I arrived at (3, 19) in Rust and (4, 20) in TypeScript. The new Rust tables use the game pivots and compile all legal column masks ahead of time. Every valid mask has four in-bounds cells, including a vertical I at anchor −1.

The rules worktree exposed a scoring split in the built-in triple. A zero-distance hard drop erased the final kick, producing 516 points. Direct lock paid an early back-to-back bonus and produced 1,816. Either path now gives 1,216, including the 16 soft-drop points. The second difficult clear earns the multiplier. A hidden lock still loses before a clear.

The route worktree checked 25,638 targets independently. Its immutability test then failed on integration because my new random streams used closures. Moving the generator state into class instances restored cloneable state. All 42 integrated game tests passed. A planner request will carry an explicit public observation, never the private generator state.

### 05:13 · Search real positions

I moved the bounded search into the engine. It reads the active pose, hold permission, up to five previews, the public bag remainder, occupancy and garbage masks, the chain and any visible warning. At the root it follows legal moves, records final rotations and checks for hidden locks before line clears. A partial layer cannot displace a finished one. The first 24 Rust tests passed both debug and release. The compiled web engine found the triple in Spin mode at (6, 38), rotation 1. The same board produced a hold and a single under Survival. These objectives already disagree on an interesting position.

I also integrated the classic search worktree. It caught the J then I tuck that started the original execution audit. A known limitation remains on the old single-preview interface when an empty hold consumes the one revealed piece.

### 05:17 · Replay the bad decision

The first run of the rescue puzzle failed the archive comparison. I'd transcribed one gap at column seven instead of eight. The test now checks the literal before and after grids from the study, plus the reserve, queue and next spawn. At turn 589 of seed 160048, swapping for S blocks the next T after the seven-row wave. Dropping the I down column seven opens the gap and the T spawns. Both routes reproduce the archive.

All four independent repairs have been integrated. The new one-ply profiles use the classic evaluation and the same public preview and safety checks as the deeper planner. This lets an empty hold check the next spawn whenever a second preview is visible. Cheese now has its own mapping, distinct from 9–0 recovery.

### 05:21 · A useful failed assertion

The first full browser-engine binding test expected the vertical I from the study. It failed because the new six-ply search chose S. I replayed the result before changing either the code or the assertion. The old S at x=5 blocked the T. The new S at x=6 reaches into the gap and clears one row. Both that move and the vertical I survive with one row of headroom. The test now requires a real lock, one dug row, a successful T spawn and the surviving board. This is the clearest scene for the film.

### 05:26 · First integrated campaign

I froze a build of the engine, game rules and benchmark before launching seven low-priority workers. Each action had to pass through `Round` and the same proof used by the browser. Across 2,688 games the harness compared 1,132,542 actual locks. No path or post-lock mismatches were reported.

The first group covers all ten profiles on seeds 1001–1048. Four-line clears supplied almost all the lines in both new well styles from an empty field. Spin averaged 11.84 credited spins per 100 pieces. On two rows every ten pieces, all five new profiles reached 350 pieces in all 48 games. The best classic profile there was Defensive at 22/48.

The second group used 128 seeds starting at 24001 with a cap of 1,000 pieces. Strong Survival survived 128/128 on four rows every ten pieces, 86/128 on visible irregular waves and 79/128 on hidden waves. Quick Survival reached 128, 40 and 39 respectively. Strong changes both width and the chance evaluation, so this comparison cannot say which helped most. I started a separate comparison on seeds 27001–27128 to isolate those choices. These are development seeds.

The replay channel now verifies versioned inputs and lock fingerprints before playback. Duel boards wait for one another, then exchange uncanceled attacks. A replay can stop between actions and branch into a fresh game. Tests include simultaneous top-outs and a corrupted checkpoint.

### 05:35 · Make the controller interruptible

The new worker publishes a shallow answer first. Each board owns one active request and at most one replacement. The host runs only verified inputs from its frame clock. Tests cover a reset while the worker is busy, a late refinement, a manual input before an answer, and a pause between hold and hard drop. The input suite checks actual elapsed DAS, ARR, gravity, grounded resets and storage failures.

I chose Canvas 2D and native controls for the browser shell. The old scene bundled 7.9 MiB of JavaScript and carried separate timers and physics callbacks. The new renderer consumes the same round and lock events as tests and replays. Its raised tiles take their edge colors from the original project mark. The narrow layout has its own touch controls.

### 05:44 · More time to think

The width experiment finished 2,304 games and 1,721,111 verified locks. On the 128 hidden-wave seeds, increasing depth from five to six at width 12 took us from 39 completions to 74. Widening from 24 to 128 at full depth moved 85 to 89. On announced waves that last comparison went from 91 to 102. These results belong to the first build, which still had a flaw after a wave.

I integrated the faster Rust candidate and reproduced its exact binary, `654dfac8…`. It derives straight drops from the four cells and the column tops, tests movement with row masks, compacts only affected rows and stores only visible rows in each surviving branch. I ran another 80 alternating pairs on each of six groups of boards. Time per decision fell 55–62% on this computer. The comparison checked exact outputs after each timed batch. The release WASM grew by 458 bytes.

### 05:47 · The missing two rows

Eleven new checks failed on the working build. In seed 6120 the next piece could spawn, but the planner forgot the height of a two-row rise when planning its moves. The old decision leaves 24 distinct placements. Eight lock above the field and sixteen block the next spawn. We tried every possible pair of new gaps. None saved the game.

Search now translates future spawns, hold swaps and the hidden boundary together, including the chance evaluation. It still cannot see future holes. Both variations of the 6120 test pass. Fast search uses exact T moves at the root, including a qualifying rotation already made by the player. The host checks spin credit in both directions. A known loss cannot pass as a living plan. A private next draw or blind rise stays unknown in the projection.

The host binds each request to its original round and revision without serializing either the round or its generators. A changed preview can no longer spend a hold. I also fixed the study's last-round no-rise convention, preserving uncapped duels. Two tests now use recorded moves because the improved search took a different route. All 89 TypeScript and 47 Rust tests passed. I started independent replay and a new comparison using the same development seeds.

### 05:48 · Check the checker

The independent grid and random-stream model made it through 3,000 games, including 154,595 locks, 30,783 attempts to act on an interrupted plan and 19,582 high boards. Two further groups of 1,000 games checked 238,676 more locks, including 600 duels. Across those three runs, the scorer, spin flag, pressure and occupied cells agreed. I kept the independent implementation in the test suite.

### 05:55 · Put the game back in front of the player

The opening position now comes from the first 27 locks of seed 26, played by the Versus style under Survival rules. The 6,794 points, queue, reserve and incoming four rows all come from those inputs. You can play the position or rewind the whole opening. Start game uses a fresh seed. Replay takeover and assisted play stay out of the local personal bests.

The first release test with the new interface failed while it was still serving the old scene. After the switch, headless Chrome loaded the normal page and the release worker. It played forty real locks, stopped on pause, resumed, reset the seed and accepted a human drop. The initial combined JavaScript for the new page, shared planner and worker is about 149 KiB before compression, down from the old 7.9 MiB bundle. This excludes fonts, source maps, CSS and WASM on both sides.

A second width trial ran 1,536 games against the pressure repair. Its 1,271,748 verified locks included no route or confirmation faults. Width 24 at six layers reached 1,000 pieces in 92/128 visible and 85/128 blind games. That is one additional visible completion and the same number blind. Results at higher widths went both ways. I kept the fix because ignoring raised rows makes an impossible move look possible.

### 06:02 · Small screens and real controls

At a width of 320 pixels the left 44 pixels of the play area were off-screen. The desktop minimum width was still reaching the board through a grid wrapper. I fixed the sizing at the wrapper, moved the miniature opponent under Hold, added a short landscape layout and made the mode descriptions fit a small dialog. The first phone accessibility pass found a hidden control label. I supplied a permanent accessible name. A second automated pass on ten desktop and ten phone states found no violations of the selected rules. This is browser emulation.

Chrome ran the spin puzzle with key presses and again through a worker, then saved the archived seven-row position. I verified a damaged import, replay branching, changed keys after reload, two simultaneous workers, each profile, touch controls and a deliberately unavailable worker. The latter stopped with zero unintended locks and recovered on the next request. The Free play test exposed a readout hiding the ten rows we just added. I fixed that and made the touch test wait for the next painted frame.

### 06:11 · The cost of keeping options open

I built a fast native experiment runner and compared it against the browser rules and compiled WASM. All ten recorded counters agreed on 256 games and 215,044 locks. This lets me test larger variations before spending time proving every input in the game.

The first 1,920 development games compared ten search policies on the same 96 seeds per mode, with a 1,200-piece cap. A strict limit of three continuations per first move raised the average number of first moves left at the end from about two to eight. Blind survival fell from 903 pieces to 510. Paying more to dig early also failed to help consistently.

A more promising idea is to price each move twice. First, pick the safest continuation before seeing the next draw. Then allow the continuation to change when that piece becomes visible. Giving each calculation half the vote raised average capped survival by 71 pieces blind and 73 with warnings. Those are exploratory results. I set aside 320 new seeds per mode to check the apparent gain.

### 06:17 · Count the positions twice

I gave each legal horizontal position one bit and propagated whole rows through the movement rules. Rotations need an extra step. When the first kick works for three positions, those three must come out of the set before trying the next kick. Otherwise the search invents impossible routes. A pose can be reached by both a slide and a rotation, so I track the final-turn evidence separately.

The initial hard-drop-only control missed eight of nine O positions on the first example. The completed version matched the one-pose-at-a-time search on 230,104 starts, 8,163,854 landings and 6,204,476 distinct cell sets with spin credit. In two native timings the exact traversal took 872–877 ns per field, down from 5,435–5,459 ns. That is the time for generating landings, one part of a decision. A separate game test is comparing how far down the search it helps.

A two-draw forecast also showed promise in 768 development games, especially when I kept just the eight lowest-cost positions going into that forecast. I started a fresh comparison with the current search and a width-48 control.

In a reuse check on 96 short games, about 32–36% of scored placements had an equivalent field and price calculation on the previous turn. Only 19–22% still had the same next-spawn requirement. This is a reason to cache the geometry and price separately from the forecast. It gives an upper bound on savings before storage and lookup costs.

### 06:23 · A result vanished on fresh games

The 1,280-game check of the blended forecast came back. The difference was just +0.8 pieces blind and +1.0 with warnings, with both 95% intervals spanning zero. The original advantage almost disappeared. I left the blend out.

The exact movement search looked more promising. In 96 games per mode, using it throughout the beam raised the weakest quarter from 371 to 564 pieces with warnings, and 273 to 343 without. A larger 3,840-game study is checking it against the prior search and a wider one at similar cost.

### 06:26 · Twenty-four should mean twenty-four

Chrome at 60 Hz placed 20 pieces a second when the slider said 24. Each lock landed on the next available frame. Starting the next timer from that late frame lost about eight milliseconds again and again. In a simulation at 30 PPS there were only 80 locks in four seconds.

I kept a running target between locks. Pausing, changing speed or stalling for a long time starts a fresh interval. Both duel workers now begin the next search on the same frame. In Chrome, after 12 warm-up locks, requested rates of 4, 7, 12, 17, 24 and 30 delivered 4.00, 6.99, 11.97, 17.00, 23.93 and 29.92. The 99th percentile frame interval was 16.8 ms in that run. Other devices and display rates can differ.

The first opponent trials ran both seats against four external engines. All 3,766 locks replayed in an independent rules model. These trials used mixed budgets. The [protocol](https://github.com/tetris-bot-protocol/tbp-spec/blob/31a589f4d1b53e4ce24c9fcc052865407d849457/text/0000-mvp.md#L125-L155) has a spin request independent of the line count. A new test caught the referee rejecting a legal T rotation in a slot with no clear. It now requires the rotation and three corners, then awards zero attack. Sixteen arena tests passed.

I added timings for the first verified answer, final choice, validation and actual lock. The Chrome test that breaks the worker now saves a public diagnostic before recovering. A failing job reports its input and the command it reached. The file leaves out the seed, private queue and hole stream.

### 06:35 · Keep the price, recheck the spawn

I kept a small table of placement prices and the pieces that could spawn afterward. Each worker owns 2,048 entries. Collisions replace an entry only after the board, pose, garbage count, rise, wave and weights have been compared. The caller checks the next piece every time. Attack cancellation, current-piece inputs and route proofs still run fresh. A versioned response now reports how many evaluations were reused. The previous request format stays available.

A pair of WebAssembly runs on the integrated build compared every candidate, score, search depth and rejection count on 22,587 live positions, with 266,702,361 placement evaluations per setting. The cached version reused 78,936,245 of them. No decision differed and the game verified every selected route. Across the narrower searches, average time went from 0.694 to 0.478 ms. At width 80 it went from 2.275 to 1.744 ms. These are local Node measurements on the same machine with fixed work. They include checking for cache hits.

The release tests also caught a timing assumption in a pause fixture. It mixed simulated reply times with the real time needed to verify a route. The fixture now controls both clocks. A second case spends nine milliseconds verifying a reply that arrived four milliseconds before the deadline. It correctly keeps the earlier move. At this point 121 Node tests and 48 Rust tests passed. The new inspection command also reads a saved public position, rechecks its legal route, and validates complete replay files.

### 06:37 · Bigger samples changed the decision again

The 3,840-game check finished. On Flood, keeping 32 positions finished 262 of 320 games through 1,200 locks. Keeping 24 finished 227, and checking every reachable position at every layer with width 24 finished 248. Across the blind tests, average survival at width 24 was 936 with both movement methods. A second study of 2,560 games found no decisive benefit for the two-draw forecast. I kept the two new traversal and forecast experiments separate from the shipping defaults.

I started a different trial. Keep a few promising first moves and play each through the same hypothetical bag orders. In some variants, a future public wave receives sampled gaps. The game seed stays out of the experiment. This is a way to value the field we leave ourselves when all five visible previews have gone.

### 06:41 · What happens after the previews run out?

The most promising of the new search policies finished all 96 Flood games at 1,200 pieces. The width-24 control finished 68. On the irregular Survival schedule that policy finished 80 games and the control finished 63. Both comparisons use the same 96 development seeds. Picking the winner of several experiments can inflate the apparent gain. I set aside 320 different seeds for a four-way test to 2,000 pieces, including blind play. I also ran the browser engine through TypeScript rules without a clock. The counters matched the experimental simulator across 52,798 locks for the two leading policies.

### 06:49 · Rewind to a position you could actually change

I added **Pressure** to the replay controls for wave and digging modes. It finds the first piece where even the best two legal placements fail a six-row test. You can compare the board with the one just before it, inspect the actual drop, see a different route, jump back and play. This is a stress test. It replaces the usual schedule with a single rise and makes sure the next piece can enter. A board that fails the test may still recover in time.

The review checks hold spawns, tucks, kicks, clears and hidden locks. It needs three previews to cover two plays, a possible empty hold, and the following spawn. It reconstructs the published position without the original random state to check the suggested inputs. I reused that reconstruction for offline diagnostics. An independent input traversal on 4,388 high boards checked 8,968,519 landings. All maxima agreed. TypeScript replayed 12,846 suggested placements. There were 112 positions without a two-piece continuation, even at zero additional rows.

At seed 6120, eleven straight drops end the game. The warning appears at piece nine. One turn earlier the recorded drop left room for four rows, while a wall move and turn could protect six. In Last Chance a straight drop protects five rows. Going to the right wall, turning left and dropping survives all seven. Both paths through the review worked in Chrome, including a manual rescue after taking control. Accessibility and horizontal bounds checks passed at four widths from 320 to 1,250 pixels. At this point 125 Node tests and 51 Rust tests passed.

### 06:56 · Following the same possible futures

The new search compares up to three different first moves. It first completes the ordinary evaluation for every possible next draw. When there are at least five garbage rows, five visible previews and no waiting attack, it can then continue each contender up to four extra locks. It uses the same scenarios for all contenders. The remaining public bag determines the available next pieces. Sampled gaps appear only in these scratch runs. If the clock interrupts the comparison, it keeps the completed one-draw result. Interruptions at the beginning, midpoint and last expansion passed tests. The real game seed never enters the search.

The preregistered second batch used 320 fresh seeds, 251501–251820, with a 2,000-piece cap. All four configurations used the same rules and five previews. These are the experimental Rust runner's results, with no clock deadline. The table counts games that reached the cap.

| Mode | Width 24 | Width 48 | Extra search on all boards | Extra search at five gray rows |
|---|---:|---:|---:|---:|
| Flood | 151 | 241 | 275 | 299 |
| Survival | 129 | 150 | 165 | 183 |
| Blind survival | 93 | 101 | 127 | 146 |

The two continuation settings also used different beam widths and weights, so this comparison cannot isolate the trigger. Against width 24 the last version added an average of 447 pieces in Flood, 205 in Survival and 221 in Blind. The averages for the worst 80 runs per mode rose from 630 to 1,815, 435 to 627 and 346 to 494. The full batch covered 5,832,371 locks. Blind play still lost 174 games. It is too early to call this solved.

I replayed 60 of these games with the integrated release WebAssembly and TypeScript referee. All ten checked counters agreed over 101,217 locks and 325,196 commands. The extra comparisons finished 30,784 times. I started another 1,440 games through the shipping rules on untouched seeds 252001–252160. The search remains an explicit option until the new batch checks out.

The benchmark now writes playable recordings. On Survival seed 251501 the first six-row weakness appeared at piece 1123. The next piece finally failed to spawn after piece 1556. This run kept going for 433 pieces after that warning. The warning identifies a place to practice and cannot establish the cause of death.

### 07:15 · The first warning was hundreds of moves early

Seed 251501 recovered seven times after its first warning. On turn 1555, even the best two placements could make room for only one row. Two arrived on 1556. Review now lets you jump between the first warning, the preceding piece, any later turn and the final drop. The test lifts the board once after a placement or pair. It cannot see the next hidden gap.

A hint can now teach a move. Choose another verified landing, play one input at a time, or finish the selected route. After a manual move the guide finds a new path to those same cells or disappears if it cannot prove the route. The triple can be learned slowly without spending the lock delay. I checked the small-screen controls at widths down to 320 pixels.

I tested whether a deeper search could keep more early alternatives by going back up to three layers. Across 1,536 development games the alternatives mostly cost extra time. None gave a convincing gain over continuing from the last complete layer. A different idea, widening the search when a large stack or a visible wave threatens it, is in a separate confirmation run.

### 07:15 · A tenth of a second cost the player 1.74 seconds

The movement clock caps catch-up at 100 ms so one long frame cannot throw a live piece across the board. That limit also applied to the stopwatch. On Dig 10 seed 16, a simulated 1,840 ms gap produced a 2,244 ms best instead of 3,984 ms. The fix separates time played from movement catch-up. The same 13 locks still give 2,758 points.

I reproduced all nine reported browser failures on this build. A failed hint with four milliseconds left now pauses before the piece can lock. Two failing duel workers need one resume. A stale tab re-reads saved runs before it writes. The storage test covers successive saves, not simultaneous writes. A blocked hold after eleven pieces in Survival seed 29 still ends the run. The counter now reads eleven.

The browser suite passed 32 tests. In a separate headless Chrome check I opened a 131,072-piece recording with 384,857 inputs. Rewinding one piece near the end took a median 3.6 ms for five steps, down from 791.5 ms in the earlier build. The branch retained all 384,853 prior inputs and replayed to the same result. Import took 1,020 ms and could be canceled. JSON parsing is still synchronous. The longest task was 62 ms.

### 07:23 · Paying attention before the next rise

I widened the search from 24 to 64 whenever the stack reached ten rows or the garbage reached five. A visible wave due in the next six pieces counts toward either threshold. On Blind, only the current field can trigger the change. The comparison also kept a width-80 player as a control for simply searching more everywhere.

On 256 new seeds, 252501–252756, the mean capped lifetime in Blind rose from 1,371 to 1,468 pieces. The paired 95% interval for the gain was 25 to 174 pieces. Survivors through 2,000 rose from 118 to 141. Width 80 gave 136 survivors and a mean of 1,480. The adaptive player considered about 18,419 placements per lock against 30,887 for width 80. In visible Survival the corresponding completion counts were 145, 176 and 169. Twenty games of each mode through the actual TypeScript referee reproduced the experimental counters at 56,558 locks.

### 07:29 · A better prediction is still only a prediction

I collected 705,973 candidate boards from self-play. For each group of positions, a second search played the same hypothetical pieces and gaps for up to six more locks. Neither the labels nor the predictor needed the real future. I kept training games separate from the games used to check the predictions.

The first small network chose a lowest-cost continuation for 45.6% of 7,434 six-way comparisons, against 41.0% with the old one-draw forecast. Then I played 1,920 development games. Replacing that forecast with the network reduced Blind completions from 38 to 31 out of 80. A linear model helped Flood reach 73 instead of 51. The extra search already reached 78. I kept the models in the lab. The larger fit used 84,306 six-way groups for training and 25,793 for validation.

### 07:31 · The referee confirms the gain

The [second WebAssembly trial](validation/continuations/README.md) finished all 1,440 games. The additional four-piece comparisons improved all three modes on new seeds. In Flood, 149 of 160 games reached the cap against 76 with the original one-draw search and 133 with twice its width. The weakest quarter improved in all three modes. Blind still lost 81 games. This comparison fixed the amount of search and disabled real-time deadlines.

Strong and Max now use the extra comparison in wave games. Survival and Blind also widen under pressure. Quick remains a smaller search.

### 07:34 · Let the player see the change of plan

The demo has three garbage rows and four covered holes. My first browser test expected Practice to keep building the well. The game correctly switched to digging because of the four holes. On the same single-hole board in Free play seed 42, Auto dug and Practice kept building. I kept both tests.

Move analysis now credits a quad to the actual column of the I piece. It counts a well only if no block covers the path to it. Spin practice tracks how many T pieces made scoring spins and separates singles, doubles and triples. A recorded run reconstructs these numbers from the moves.

### 07:45 · Same moves, shorter wait

I packed ten column heights into a single word, skipped impossible spin slots and added a quick check for duplicate positions. A positive hit still compares the whole field, hold, queue cursor and chain. The newer module grew by 10,309 bytes. All 66,639 valid requests and 9,000 rejected requests agreed. Median paired planning time dropped by 18–20% for Survival and 26% for Versus. Classic stayed about the same.

In the [browser comparison](validation/latency/README.md), the earlier build used the shallow answer on six turns. The newer build played all 1,920 turns exactly as the unrestricted search would on the same boards. The test covered four modes at 17 and 30 pieces a second, with a single seed. All 34 browser tests passed. I also checked the Practice switch and Move analysis at six widths, from 320 to 1,440 pixels, with no horizontal overflow or automated accessibility failures.

The larger neural model picked the best hypothetical continuation 48.4% of the time, against 41.7% for the existing forecast. Over 128 games per mode to 1,500 pieces it still finished fewer games than the four-piece extension alone. Combining them gave 76 instead of 71 completions in Blind and 85 instead of 82 in visible Survival. The paired lifetime intervals included zero. I started a second comparison with the adaptive beam.

### 07:46 · Holding on to a style

I tried six ways to decide when to stop building and dig. On Pulse, Practice raised the fraction of lines cleared by a quad in column ten from 30.9% to 40.2%. In column seven the corresponding change was 24.8% to 29.7%. Each policy finished all 48 games per style. Waiting even longer before digging in irregular Survival cost the right-hand player eight completions out of 48. I kept the two existing settings for a separate comparison using the release module and the exact defaults in the game.

### 07:50 · Count the move that actually happened

The [release comparison](validation/styles/README.md) used 64 fresh seeds with 350-piece limits. On Surge, the right well produced 270 quads in Practice against 94 in Auto. Spin produced 765 scoring spins against 595. Every player finished all Pulse and Surge games. On irregular waves, 6–3 traded five finishes for 49 more quads in the requested column. That cost is a reason to leave Auto as the initial setting.

I verified the development simulator against 48 release games before looking for new ways to dig without losing a nearly complete well. Twelve measurements matched across 15,340 locks. I also started timing cold requests and individual route checks in the browser. With Chromium set to a fourfold CPU slowdown at 30 pieces per second, the Survival player used the fallback on 209 of 275 turns. At 17 per second it used none. The test measures the browser's emulation on this computer.

### 07:59 · Flood reaches the limit

I ran [the earlier widening strategy](validation/continuations/README.md#how-much-does-it-help-to-widen-early) on the same 160 seeds per mode as the WebAssembly comparison. Flood finished 160 games, up from 149, with 2.37 times as many placements considered per lock. I enabled it on Strong and Max in Flood. The test stops after 2,000 pieces. I do not know the ultimate survival limit. Quick keeps the smaller fixed search.

The irregular results were more mixed. Survival gained just one finish and Blind gained five. The paired time intervals on these streams included zero. In seed 252121, 44 rows arrived by piece 64 and the engine managed to dig 24. The field could still absorb seven after piece 59. An immediate five-row rise and another seven just five pieces later ended the run. I saved that example for a closer look.

The slow-browser tests led to two changes. Short turns now give the deeper search more time to finish. The renderer keeps the preview canvases and progress meter between turns. On a two-turn check the previous game resized the five preview canvases 30 times. The new game did not resize them at all. I checked that each preview still had the same pixels when it moved up a slot, including when I changed the pattern setting.

### 08:03 · What did piece 42 have to do with piece 64?

I went back through the loss on seed 252121. Starting at the last piece and working backward, I tried 942 different combinations of hold and landing across 23 decisions. I changed only that one placement in each run, then handed control back to the same Strong player. I counted a new footprint once, even if more than one rotation could reach it. I stopped each experiment after piece 80 or a loss.

None of the 592 alternatives on turns 50–64 survived the 64th piece. Piece 42 offered a way out. Hold, send the J to the right wall, rotate clockwise, then drop. I let that branch play past the limit. It died on 86, 22 pieces later than the [original run](../tetris/public/runs/first.zspin). Watch the [second attempt](../tetris/public/runs/second.zspin) alongside it. This is hindsight. The player could not see all the waves to come, and changing more than one move might work too.

### 08:09 · A model that passed the wrong test

I tested four ways to play three modes on 160 new seeds apiece, 1,920 games in all. The neural network could rank short continuations more accurately, but using it on its own finished fewer games in all three modes. Mixing the model and the original evaluator gained about half a piece in visible Survival and 13 in Blind. The paired intervals were −70 to +74 and −78 to +103 pieces. Both versions finished all 160 Flood games through piece 2,000. I kept the simpler evaluator in the game.

### 08:12 · Budgeting one frame at a time

My first timing change was fast enough but started too many turns. A simulated 60.4 Hz display delivered 906 pieces in 30 seconds at a setting of 30 per second. I kept each target relative to the original schedule and checked the clock again when a frame began within half a millisecond of a deadline. With Chromium at [fourfold CPU slowdown](validation/latency/README.md#slower-browser-simulation), the revised game used six shallow answers in 1,200 turns. The earlier game used 410 in 1,175. Every saved replay verified. Physical phones remain untested.

### 08:19 · Another 4,000 pieces

The [longer Flood run](validation/survival/README.md) used 64 new seeds, each with four rows coming up every eight placements. All 64 reached piece 6,000. Across those games the engine dug 191,576 of 192,000 rows. That leaves an average of 6.625 garbage rows on the board at the stop. I'm keeping the final unresolved rows in the count. A clean row can be hard to reach when the pieces above it interlock.

### 08:24 · Try the finish yourself

The short exact search can find a way to empty the field in one to six pieces, including holds and twists under a roof. Across [25,186 early positions](validation/clear/README.md), every one of the 3,803 finds played through and reloaded. The default limit missed one, which took 1,023 nodes. I chose the 1,000-node default because all but that one fit there. The larger search is still available for experiments.

I saved a dozen positions as playable puzzles in Clear lab. You can undo an input sequence, replay a hint one button at a time or inspect the whole line. Puzzle 12 starts with a T that needs to rotate after reaching the bottom. The first version lost the puzzle goal when I copied the board for analysis. A test now checks all six steps against the recorded solution.

### 08:26 · Check the starting line

A second run of the same opening was doing 4,082 evaluations after doing 408 on the first. A retained search had survived the change of games in the arena. I now clear the cache for the opening decision and test for 408 on both sides of the swap. The opponent adapter also rebuilds the state after a Cold Clear 2 clear to restore the combo. I added a count of how long an opponent can keep thinking after its last reply. These fixes matter for the upcoming timed matches.

### 08:33 · When four rows become five

I tried increasing the garbage rate a little in the native experiment. In 48 games per schedule, the engine held four rows every eight pieces for 2,000 pieces on every seed. With five every nine, it lost all 48 games and averaged 465 pieces. With four every seven, it averaged 312. I'm testing how much more search buys on those two harder schedules.

### 08:38 · Let a 6–3 player finish the well

The 9–0 and 6–3 players were giving up on a nearly ready four-line clear when the stack was still safe. I separated the height of the well from the roughness of the other columns and checked which column a vertical I actually fills. In the first 6,912 development games I also varied how strongly each style values garbage access. I compared the simulator to the release engine on 90 more games. All 14 measurements agreed across 40,109 locks and 128,763 inputs. A separate set of streams will test the final choices.

### 08:46 · Rewind to the decision

I replayed the 942 alternatives with a command other people can run on their own losses. The J on 42 reached the same position on piece 80, down to the recorded inputs. The game now includes both endings. Open Replays, step the pair once, then jump to the first loss. You can take either side back to piece 41 and try another move. The pair follows pieces instead of seconds, so runs at different speeds stay together.

The first layout put the jump buttons off the bottom of a short phone screen. I moved the controls beside the boards in landscape. The browser tests also found an unfinished last piece missing from the shorter replay's end marker. The counter now includes that piece and the controls disconnect when the comparison closes.

### 08:52 · Freeze the well and spin choices

On the second group of 6,912 development games, preserving the open well led to more quads in the correct column under every tested pressure and recovery setting. A few more Blind runs ended early with this choice. The 6–3 player varied in the other direction too, finishing 72 Blind games in Practice compared to 47 before the search changes. I froze these choices before checking the separate 128-seed series. The comparison uses the real game and release WebAssembly on 3,840 runs per build.

### 08:58 · Watch an arena game from either side

I converted the opponent traces into replay files. One final attack in an eight-game trial would have made garbage rise in normal Duel play. The benchmark ends just before that rise. A finite round limit now follows the recording and its branches. An existing Last Chance replay test caught a mix-up between the selected seed and the challenge's fixed seed. The same test passed after I restored the challenge's own garbage stream. I stepped a capped duel in the browser, went back one turn and took over. Both original and branch reached the same draw.

I checked 1,260 locks against all four opponent adapters. Letting Z-Spin see its waiting garbage in a separate calculation changed its preferred move on 18 of the 148 positions that had a pending attack. Both sides will continue playing without the meter in external comparisons.

### 08:59 · Spend more on the short continuations

In 1,200 overload games I varied 15 settings. Keeping 14 positions instead of eight during the short continuations raised mean lifetime from 457 to 607 with five rows every nine pieces. The mean rose from 321 to 387 with four every seven. Searching the main position more widely also helped on the first set, but on a separate 64 seeds its change was −17 pieces. I started a fresh 128-seed test before promoting a setting. Searching every tuck deeper in the tree showed no consistent benefit across 896 games. The first move retains its full legal search.

### 09:04 · Put a clock on both opponents

The [48-game pilot](validation/arena/README.md) checked about 7,200 placements without an invalid proposal. Both opponents met the CPU and reply-time thresholds. Z-Spin exceeded its two-millisecond soft limit on most turns. For Cold Clear 2 the local mean was 2.100 ms, while the native response took 2.005 ms. Both figures include every overrun. Restarting the search each time makes the clock easier to measure, but it can take away useful work from an opponent that usually keeps a search tree. I started testing a clock for that case too.

### 09:09 · Where constant pressure breaks the field

I added Torrent, five rows after each nine pieces, and Climb, two rows after each eight. Climb adds one row per wave every 40 locks until it reaches seven. Rewinding through the first increase restores the previous warning. Twelve Torrent games agreed with the independent simulator through 5,476 locks. A live Climb run at 30 pieces a second lasted 193 placements and all 588 inputs replayed.

### 09:12 · Protect the working well

All [30 paired style comparisons](validation/styles/revision.md) moved toward the requested technique, including every test on a clean field. The revision survived every Pulse and Surge game in the holdout. I want to recover the time Spin practice lost against hidden waves, particularly on the shortest games. I started a separate experiment on when to call in Survival.

The extra modes pushed Start below the bottom edge at 320 × 568. The list now scrolls on its own and moves beside the controls in short landscape windows. Starting a game and reopening the chooser keeps the selected tile visible. The browser suite passed 43 tests, and 204 host tests passed.

### 09:16 · Check the experiment as well as the game

The script passed a second width flag in three exploratory variants. The simulator took the first value. The main comparison had one flag and remains valid. I started the affected trials again with one value per setting and made duplicates fail before launch. The follow-up that reran the early part of the search also showed no reliable gain on either pressure schedule. Replacing the first move that way lost 86 pieces on Torrent on average.

For a live match I chose one second of travel time and separate play speeds. A packet joins the cancelable queue at the exact millisecond it arrives. A clear blocks any rise on that placement. An empty placement raises at most six ready rows. A second clock should never run while the player studies a hint. The original one-drop-per-side Duel keeps its own rules.

### 09:24 · Two players, two clocks

Live duel now gives each board its own pace. The recording includes each lock, each packet in transit and the time at which play stopped. The referee checks the remaining inputs again if an animation frame arrives late enough to change which rows are ready. A test pauses the game in the middle of a delivery, waits longer than its entire travel time and checks that neither side moved.

A public packet can be due on the fifth drop even if the next drop has nothing to cancel. The planner now accounts for those announced arrivals up to the end of its visible search. The gaps stay hidden. I set up a comparison that removes only the later arrivals from one player's view and swaps sides on every seed.

### 09:33 · Find a place for the replay controls

In a two-board replay, the idle engine controls occupied space needed by the timeline. I moved Move analysis into the replay controls while both boards are visible. The take-over button, timeline, speed, analysis, exit and both fields now fit across the tested range, including 320 × 568 and 568 × 320.

### 09:37 · When more search doesn't travel

Keeping fourteen continuations instead of eight helped on the two fixed schedules. On 128 fresh seeds, Survival ended up 32 pieces shorter on average with visible bursts and 60 longer in Blind. Both uncertainty intervals included zero. The bottom quarter got worse on visible bursts. I kept eight as the default and started checking a separate set of larger searches for Max.

The [Live duel comparison](validation/duel/README.md) was almost even. Seeing the advertised later arrivals scored 50.6% with 390 draws in 512 games. The second referee agreed on 318,466 locks. I kept the arrival information because players can see it and it changes the legality of some predictions. This comparison gives no clear evidence that it wins more games.

### 09:39 · Finish the next clear, too

The visible solver only promises an empty field when it can show every move. When it cannot, the All clear player now tries to leave a compact shape that a later piece can fill. Repeating the 499 reserved games on the integrated build reproduced every command digest, clear number and search count. The improvement came to **3,030 additional empty boards**. The exact solver reached its node limit more often, 164 times in 149,700 turns versus 11.

On seed 342501 the browser reached 29.95 pieces a second. One cold-start fallback changed the first move. From then on all 299 choices matched fresh full searches on their actual positions. A human can step through the same seed from the start. The first hint describes a setup. After four placements the hint shows a proven six-piece finish.

### 09:41 · Show the row counts

Move analysis now shows both sides' sent, canceled, received, ready and risen rows. Live duel adds the rows in flight and the time of the next delivery. The replay checks failed before the table existed, then matched both saved boards. The accessibility test caught an explicit name hiding the button's visible description. Using its own text fixed the mismatch. All four affected browser checks passed.

I started two more clock trials with Cold Clear. This time the bots can keep earlier search work. They pause between requests so one side cannot think for free through the other's turn. I also started measuring how much time the browser spends before it can accept a verified move under CPU throttling.

### 09:45 · Make the input count matter

[Finesse](validation/styles/finesse.md) saved a little over one command every two pieces on clean boards. It changes what the engine builds. Across the primary games the number of credited spins fell from 1,321 to one. I made it a separate style and kept Survival as the default.

I rejected the heavier garbage costs for Spin. They took the mean Blind practice game from 790 to 799 pieces on 192 new seeds, but the weakest quarter barely changed and automatic play slipped from 866 to 843. A better result on the training seeds did not carry through.

### 09:49 · Put the shortcut in the player's hands

The coach uses the last actual drop. It reverses line removal and any subsequent rise, finds a short route and plays it on a copy. That lets a player study a move without paying for another search on every turn of a long replay. Two different instructions worked for the leftward move in the triple. I changed the test to prove the same final cells and the same spin in five commands. It had been checking for a particular spelling of the route.

A phone-size browser test now plays left, right and drop on seed 23. The coach shows the original I and a one-command solution. The saved replay gives the same advice. A second test checked each landing against the earlier board through a real exchange of attacks, holds, clears and spins.

### 09:52 · Attack or cancel

The Versus experiment rewarded rows reaching the other board and put less value on hypothetical combo points. It also spotted vertical T finishes along a side or under a roof. Across 1,536 untouched seed pairs at Strong it scored 63.8% against the earlier engine. I brought the ranking and the extra moves forward. The actual cancellation rules stayed the same. The tests compared the extra spin landings against full movement search.

A 46-turn win on seed 332003 exposed an old reporting bug. The offline player called every surviving seat capped, including a winner who stopped long before turn 120. The arena already distinguished the two. The benchmark now agrees with the arena for all six seatings across three seeds. All 83 release Rust tests, 227 host tests and 47 browser tests passed.

### 09:56 · When self-play and outside matches disagree

The [two small retained pilots](validation/arena/README.md#retained-search-pilots) favored the earlier version. The rematches went from 44 to 40 wins against Cold Clear and 43 to 37 against Cold Clear 2. Neither opponent exposes pending rows through the protocol, so both planners in these trials had to work without the meter.

I added a [paired comparison](../tetris/bench/selfplay.cjs) that can withhold the same information from both local builds. The first tests confirmed the game still applies those packets and checks the final inputs. I started fresh comparisons of 512 seed pairs with and without the meter, 384 Live duel pairs, and 2,048 external games in rotating groups of eight seed pairs. These studies address different questions. Playing an earlier version well does not settle what to do against another engine.

### 09:59 · Count the extra moves

The integrated Finesse build reproduced all 1,497 of its Free play and survival recordings. The [All clear report](validation/clear/README.md#set-up-another-finish) now checks repeats with a full ten-piece observation window. The count includes a wait that never ended. Omitting those misses would overstate how often the engine stays on its streak.

### 10:08 · The meter is part of the game

The [five integrated comparisons](validation/versus/README.md) verified nearly 1.5 million locks. With the meter visible, the new Versus build scored 63.7% in Duel. Concealing the same incoming packets from both engines brought the result to 49.9%. At zero previews the earlier engine even won more games. I started a new study of tactics under missing information. The new comparison command also handles invalid games by showing the most favorable and least favorable results they could have produced.

On the Survival side, I checked a short-preview simulator against 48 games across all six preview counts. The host agreed on 17,622 placements, down to the expansion and rejection counts. Zero previews exposed a problem that more search width cannot fix. The planner never uses an empty hold, so it has no held piece to swap in on subsequent turns. I started a test that counts the pieces already seen and lets the player infer the seventh.

### 10:19 · The missing I

With the preview hidden, seed 2 reached a point where the six drawn shapes left exactly one I. The test puts a throwing getter on the private next piece and the bag. The planner can still propose holding the L and placing that I. The verifier constructs its own copy from the public history and proves the commands. When the live hold reveals the last piece, the mask resets. Locking the I then reveals a new piece. My first test checked for a full bag one step too late.

I checked 12,883 decisions interrupted by 3,839 gravity steps and other controls, including 1,873 independent movement enumerations. The zero- and one-preview search matched a second simulator across 12,958 locks on 32 games. In 1,536 additional full games the mean length on Survival with no preview rose from 53 pieces to 371, with both results capped at 1,200. [Short queue results](validation/short/README.md) include the cost of comparing more moves.

An intermittent failure in the All clear test caught a separate UI race. The hidden Next button stayed enabled and the old analysis was available while a fresh hint was pending. Opening it canceled the search. I held the first worker response back to reproduce this on demand, then tied both controls to a verified move.

### 10:26 · Pack a whole game into one file

The first offline file loaded the fonts and sample replays, then stopped when the player requested a hint. Chromium could create a blob worker, but the worker could not import its bindings from the local file. The current package gives each worker the compiled bindings and WebAssembly as data URLs. I copied only the HTML into a new directory, cut the browser's network connection and tested the sample comparison, replay takeover, a hint, the pressure review and a two-worker duel. All 49 browser tests passed. The delayed hint case and All clear test passed six consecutive paired runs.

At Max on Torrent, the native comparison of 128 new seeds added 183 pieces to the 2,000-piece capped mean. The same setting added fewer than one piece on Blind survival. I left the Blind budget alone. Torrent and Climb got the deeper search. Survival with warnings uses the middle budget. New end-to-end tests are running.

Three new field tests caught a different issue. Paying attention to the first garbage gap alone can miss a blocked second one, and a narrow wall trench can leave few ways to fill it. I brought over the independently fitted [field evaluation](../engine/src/planner/scoring.rs) for a new round of comparisons. A row that covers several gaps only needs to be removed once. I kept Finesse's own trade-off between clean moves and the stack.

### 10:32 · Choose a landing

The first hint used to be the only move you could inspect on the board. I put up to four verified alternatives next to one another and gave them the same scale. Each one shows the lock before the rows vanish, how many inputs it needs and how high the stack can rise after the clear. If the next draw is unknown, the number has to work for every shape still possible. You can tap a different move without placing a piece. I checked it on a 320-pixel screen by selecting the held S in Last chance and then playing just that move.

I ran both [short-preview builds](validation/short/README.md) in Chromium at 30 pieces per second with no preview. The big improvement held even with the clock running. More than 11,600 placements replayed. The first move used the provisional choice in 31 of 32 games on both builds.

### 10:36 · A loss that self-play missed

On the four larger [external match sets](validation/arena/README.md#two-milliseconds-256-fresh-seeds), the new Versus player broke even with the original score against Cold Clear. It lost five percentage points against Cold Clear 2. Most players would see only that it won 406 of 512 games. The older policy won 432. We still need to improve the response to threats that don't appear on the meter. Six games failed in the external adapter. The remaining 2,042 games replayed exactly, including 22,338 credited spins.

I tried allowing four to sixteen milliseconds. The local planner ran out of positions in about 2.9 ms with a beam of 128 and six public pieces. At eight milliseconds the native engines spent more than twice as much time answering. I kept those games as clock measurements only.

### 10:43 · Look down column six

In Dig 10 with seed 42, piece four uncovered a new target in column six, but one block sat over the gap. The next two moves left it in place. The seventh cleared the path and the eighth took out two gray rows. The Dig panel now shows those opening times. During replay each entry goes back to the start of that gap, where you can take over. The live version stops at the current move. The test checks that a takeover after seven pieces can't see where the eighth piece went. The recorded game's digest stayed at 1926296802.

### 10:51 · Play the last T

On [Dig 10, seed 3](../tetris/test/fixtures/dig-last.zspin), the T over column nine wins immediately. The old engine held it for an O. Six turns later it preferred the cleaner board in the O line. I taught it when Dig actually ends and kept its cached scores separate from the scores for endless play. Rewarding every early dig made the runs slower. Stopping at the first complete layer containing a finish helped. The [6,144-game test](validation/dig/README.md) caught just four slower finishes. All of them are named in the report.

### 10:56 · When two beats three

The browser chose a three-piece estimate instead of a two-piece finish in seed 632. It compared search depths, so a better search that ended sooner looked worse. A second test put one overhanging block above the last gap and gave the player a J. The provisional route left it playing. The new rule accepted the tuck that ended the game. Both routes still need verification. I also checked that a replay pressure test using a Dig board and an added attack runs with ordinary Survival rules.

### 10:58 · When the reply is already waiting

In a separate browser study, the worker finished its calculation long before the main thread read the message. I moved the landing check to the moment the route finder discovers a new pose. The first result still follows the same breadth-first order. Adjusting the player's pace now starts loading the worker without sending any position. When the very first answer was late and the complete one has already arrived before the first input, both have a chance. A timely first answer keeps its deadline.

I also repaired the replay checker. In Live duel an incoming packet can change the plan between a tap and a hold. The old reference path only looked for hold at the start. The checker now scores the earlier motion too, rejects a second hold and checks every intervening move.

### 11:03 · Harder to read in the dark

I tried using time since the last wave to guess when the next one might hit. On 80 short Blind runs, the control reached 1,432 of 1,800 pieces on average. Sampling the next wave reached 1,456. Widening early based on the time since the last wave reached 1,340. The intervals included zero in every comparison. I left the predictor out.

On 256 new seeds per mode through 4,000 pieces, the new field score increased visible Survival from 118 to 138 completions and added 195 pieces on average. It changed Blind from 68 to 65 completions. The mean there rose by 31 with a paired interval of −138 to +206. Even with the same seeds, giving the player less information changes which placements help.

### 11:06 · Catch the worker at the door

One of the 57 browser checks timed out. The controls now ask the browser to load the worker when someone adjusts the profile. The test installed its observer afterward, so it never recorded the request it was waiting for. I attached the observer first. All 57 passed on a second run. I also checked the 34 bottom-aligned T shapes on fields that would go completely empty if the T fit. Only eight could be reached from spawn. None also earned a spin.

### 11:09 · The Dig result that shrank

I tried 24 rounds of weight tuning. In each round I played two controls and 16 opposing pairs of variations against the same queues. The training run used 130,560 games. Generation 23 looked good on 512 fresh seeds per depth. It cleared Dig 10 in 0.16 fewer pieces and Dig 16 in 0.20 fewer. On a second independent set of 1,024 seeds per depth, both gains shrank to 0.05. The paired interval for the combined metric crossed zero. I kept the existing weights.

### 11:14 · When a stronger move misses its train

The first reply from a worker is an insurance policy. I let the game take a later verified move if the animation frame that would place the piece has yet to run. Under sixfold CPU throttling, the solo worker used the insurance move 97 times in 1,800 turns. The earlier version used it 633 times. The [browser runs](validation/latency/README.md) also show why we should count late replies separately. Some stronger moves arrived after the intended time but before the player saw the piece lock.

### 11:16 · Play the same imaginary future twice

Two reasonable moves can leave very different fields after a bad run of pieces. I used the public bag remainder to give the leading moves the same few futures and let them adapt as each piece arrived. The native match simulator first had to reproduce 7,776 real decisions, including each landing, hold, score estimate and resulting field statistics. Then I tried full width, shorter searches with a few extra turns, extra samples and extra depth. A width of 32 with two candidates, six continuations per layer and three extra turns took about as many evaluations as the plain 48. It earned 67.5% of the points with a visible meter and 72.2% without, on 100 pairs per condition. These were development games.

### 11:23 · Draw the problem

I wanted a way to try the last ten seconds of a difficult run without first playing for an hour. Board lab starts from the visible field in a game or replay. It can also take a blank field, a pasted position or a hand-drawn one. Pick the hold, up to six opening pieces and a goal. An empty recording saves the setup. A played recording saves the attempt, including where each piece went. You can take over either one. The setup uses a new bag after the opening and never counts toward records.

One test exposed the difference between placing a piece safely and surviving a wave. A spawn could be blocked after the last rise. The escape must survive that spawn. I checked the editor at ten display sizes, including keyboard editing, touch drags, replay import and the transition to results. All 263 host and 59 browser checks passed.

### 11:27 · Same score, different pressure

The field evaluation also added 206 pieces on average in Torrent through 2,000. Climb gained under four. Flood improved from 126 to 128 completed games out of 128. It is easy to hide this spread in a single average.

### 11:31 · Move the match into the game

The first Versus experiment reused one set of holes if a second packet rose. I gave later packets their own repeatable pattern. The game now tries the three leading moves on Strong and four on Max when five pieces are visible. Quick keeps the shorter search. The engine passed 92 release checks and the host passed 265. I froze both builds for a new test with the actual match rules, swapped sides, both kinds of meter and a separate live clock.

### 11:33 · The cost of looking past the queue

I gave each engine its own width setting in the comparison runner. It follows that engine when the seats switch. A narrow search with longer continuations and a wide search that stops earlier can now play at a similar number of evaluated placements. I checked the faster native simulator against 14,204 real locks in 60 games before using it to explore ideas.

### 11:37 · A one-bit failure

The release build for wasm32 disagreed with a constant in the old field tests. I could reproduce it on the original scorer. A fractional power rounded down to 3.82842712474619 at runtime and up to 3.8284271247461903 in the constant. Two fractional checks now allow one representable step. Integer and response checks stay exact. I added a command to run the release tests on the actual WASM target.

### 11:42 · Count every move

Versus scored 78.4% against its previous version on Strong with the meter visible and 73.1% without. At the same width it needed roughly 1.6 times as many evaluations. With the new beam narrowed to 32 against the old 48, it scored 67.2% and 68.6% with about 3–4% more work. The [eight series](validation/versus/README.md#what-happens-after-the-fifth-preview) cover 817,399 locks. These games used deterministic work limits. Wall time comes next.

I also checked the [five-gap change with short queues](validation/field/README.md#shorter-previews). Without any previews, Survival lived 134 pieces longer through 1,200, Blind 61. The Blind results at one to four previews remain inconclusive.

### 11:44 · Spend less time counting holes

The scorer now tracks adjacent gaps together and measures the cover above each from packed masks. In [paired Torrent games](validation/latency/README.md#scoring-the-same-field-faster) that cut Strong search time by 39.8% and Max by 39.3%. All 43,301 test responses matched, and all 72 game pairs produced identical moves and events. A second simulator for the next survival experiments reproduced 7,600 decisions on six modes with the old and experimental paths set to the same options.

### 11:49 · Two moves from the ceiling

I searched 1,400 Blind games for positions where one or two moves could rescue an apparently lost board. The [eleven new Last chance puzzles](validation/rescue/README.md) include a wall twist, two hold swaps in two turns and two back-to-back tucks. I wrote the tests before wiring the puzzles into the game. They first failed on the old single rescue. An independent walk through 455 first landings and 7,868 possible replies found just one saving first landing for each new puzzle.

### 11:56 · Hold the result up to a phone

A failed solution now gives a short cue, and the menu remembers the selected puzzle and solo solves separately in each pack. At 320 pixels the added text pushed the title and replay control outside the board. I fixed the cramped layout, checked five sizes in the regression test, and put both landing diagrams side by side. Accessibility checks across 50 screens at ten sizes found no reported violations. The visual check caught something the automatic checks missed.

### 11:59 · Two real opponents

I froze a comparison against the first two Cold Clear engines, 256 new seeds and both seats per opponent and build. At a four-millisecond target the older Versus player gets width 128 and the new one gets 80. The widths come from preliminary timing runs. The main series will check both CPU time and observed reply delay, and replay every game.

### 12:03 · Show what the player earned

The first full run exposed a regression. The result showed the puzzle number twice and lost the original “1 row free” after the seven-row save. The result now shows the remaining headroom. I also tested a Board lab escape with hidden previews. The worker used to skip its deadline even when it could not see the spawn after the second lock. It keeps the ordinary deadline unless it can prove the whole line. A test deliberately understates the predicted capacity by one row and checks that the host rejects it.

### 12:06 · How soon should a guess replace a preview?

I tried starting sample play two turns earlier. On 60 Torrent seeds our current version averaged 771 pieces through 1,500. The earlier start managed only 417. In a second series on different seeds, skipping the full one-piece expectation to save time cost 154 pieces on average. The visible queue and every possible next draw are doing useful work.

### 12:12 · Change what the engine cares about

I started 42 rounds of field tuning with 14 pairs of opposite changes per round. Each plays the same 48 games as its control. Half the games use two fixed pressure patterns. The others use identical irregular pressure distributions with and without a warning. These two schedules are tougher than regular Survival. I am tuning on quick searches and will judge the winners on new seeds with the real player. An early lead during training is not a reason to ship anything.

### 12:15 · A clock that stopped at the wrong moment

An independent playtest reported seven bugs. On the current build I reproduced 13 failing checks out of 15 on both the website and the standalone file. One recording locked at 32 ms, paused at 128 ms, then froze during playback. The player reached its last recorded input, advanced to 128 and tried to move the garbage clock backward. The other time bug ran in the opposite direction. A Dig run that took 2,663 ms earned a best of 2,160 because its final keypress came after a slow frame. I separated the input clock from the gravity and key-repeat interval.

### 12:17 · Bring back the controls and the recording

Rotating a tablet above 950 pixels wide could remove all but Hold. The pad now follows a coarse pointer on wider displays too. Hint notices let taps through, bindings scroll clear of sticky controls, and compact timed layouts show the target and the clock. I kept these checks in the [browser suite](../tetris/test/play-browser.cjs).

Retry could lose a branch larger than the local storage limit. The tab now keeps a downloadable copy in recent runs, labels it and tells the player to save it. Another tab updating the saved list no longer removes it. When storage can accept writes again, the next run can save smaller pending recordings too. An oversized copy is still temporary. Save it before leaving or playing more runs.

### 12:18 · Faster, at a price

Shifting more work into the first few layers cut time, but the shortest quarter of 96 Blind games fell from 736 to 477 pieces. Another variant preserved more choices at the start of a continuation and smoothed the prices over several turns. Torrent improved by 88 pieces on average with a paired interval of −17 to +189. I left the search in place and started a larger test separating those effects.

### 12:20 · The last line in the log

A deliberately empty opponent reply caught the timing process writing its exit record after the harness had computed the checksum. I verified 3,921 existing games across five studies, including eight invalids. Every saved trace and native transcript matched. A responsive opponent now receives the normal stop and quit messages after an unusable suggestion. The harness drains the streams and checks both hashes on the first run as well as on resume. The regression passed ten consecutive times. The earlier comparison keeps its original harness for both arms.

### 12:24 · Turn your own recording into a drill

The combined fixes passed 276 host tests, 91 browser checks and 94 native release tests. The WebAssembly release tests and both Clippy targets passed. Then I added a way to play the board in the pressure graph. On seed 6120 with eleven straight drops, piece nine left two rows of space where five were possible. Choose **Try 5 rows** to play that one- or two-piece challenge without a timer. It uses the visible queue and selected test rise. The original replay still owns the actual schedule. You can undo, retry, then return to the same piece. I checked one- and two-piece versions on Survival, Blind, Dig and Last chance, plus 40 layouts on ten viewport sizes.

### 12:33 · Make Max worth the wait

Across 192 paired seeds on the new field evaluator, a wider Max [lasted longer](validation/max/README.md#after-changing-the-field-score) than the narrow setting in Torrent and Survival. In Survival it reached 3,000 pieces 122 times, up from 108. The gain over the middle setting was less certain and the biggest search costs more than twice as many evaluations as the smallest. I switched Survival to the larger search for Max. Strong and Quick keep their own budgets. I set aside more seeds to see how often the browser can finish at high speed.

### 12:36 · Show where the selected mode went

Firefox reopened the mode picker with the selected tile clipped on a 720 × 360 screen. I made the dialog scroll its focused element into view. One layout check also mistook a hidden return button for a control outside the field. The mobile cancellation test now uses a captured pointer with a cancellation event on engines without Chromium's touch protocol. The first full Firefox pass on the new build came back clean on all 92 checks. Small window tests in desktop Firefox cannot establish how mobile Firefox renders the viewport.


### 12:38 · Three ways to play

Chromium, Firefox and WebKit each passed the same 92 tests in the release build. That includes both a local HTTP server and an offline copy. WebKit used two additional libraries from a private test directory. I did not modify the system installation. On Linux, the WebKit runner and desktop Firefox do not reproduce iOS Safari or Android hardware.

### 12:39 · Give the other side more time

The [four-millisecond comparison](validation/arena/README.md#four-milliseconds-two-ways-to-spend-them) used the original opponent inputs to check 226,790 placements in 2,048 games. The new build won 498 of 512 against Cold Clear and 494 of 512 against Cold Clear 2. The change over the prior build was clear only against the second opponent. Winning so often made me want to make the comparison harder. I set up 768 games that deliberately give the other bots much more time. They use different seeds.

### 12:44 · A wider start can matter more than a deeper finish

At Strong, I let each first move keep as many as twenty possible continuations between the known queue and the hypothetical draws. In a development simulator this added 120 pieces [57, 192] to the capped mean in Torrent and 47 [15, 83] with four rows every seven turns. A combined score adjustment lost most of the gain on the second pattern. I kept the original score for the next trial, which also tests what happens if the planner keeps every candidate still in the beam.

### 12:48 · Giving the player a rival

A completed Dig 10, Dig 16 or 40 lines recording can now become a ghost race at any of the five replay speeds. The recorded board follows active game time. The winning drop sets the target, even if the recording includes a later pause. Races count as practice and keep solo bests intact. To give people a run to chase on day one I recorded a 17-piece Survival solution for Dig 10, seed 42, paced at one piece a second. It travels inside the offline file. I checked 65 race layouts across thirteen screen sizes and did a complete run, a retry, and a return to the original replay.

### 12:50 · Where the extra search fits

Across [48 browser games](validation/latency/README.md#can-the-larger-max-search-play-live) the wider build kept up at 30 pieces per second, but it made more choices that differed from the offline answer. With sixfold simulated slowdown, 21 of 1,056 moves differed at 30 pieces per second and only three at ten. Every actual move passed the referee. The wider search is still optional.


### 13:02 · When the repeat is smaller

The apparent gain from keeping twenty starting leaves shrank from 120 to 31 locks in Torrent. The 95% paired interval now runs from −54 to +116. The change in Blind was only four pieces. Keeping all 64 cost more and hurt some of the other games. This is why I wanted the second set of seeds.

### 13:09 · Spending memory on yesterday’s work

I tested six alternatives to the 2,048-slot table. More slots increased the hit rate, especially at Max. The biggest used 14.5 MiB of linear memory instead of 2.0 MiB and usually took longer. A smaller table lost useful hits. I kept the existing size. Five ways of specializing the field score also failed to beat the existing code consistently.

### 13:13 · Check a race from both sides

All 281 host checks and all 96 browser checks in each of Chromium, Firefox and WebKit passed with ghost racing, including the tablet controls, replay recovery, late-frame clock, pause and retry paths. A recorded best stays separate from a coached challenge. These browsers used simulated touch input.

### 13:15 · The four rows that matter

During survival search a common move changes four rows or fewer. Keep the original rows handy and restore them after pricing the placement. When a row clears, restore the whole board. At the top of the stack, the first occupied cell still has to pass the raised ceiling. I checked the shortcut against a fresh board for every sibling on 512 generated fields, covering zero through four cleared rows. The new binary also matched 26,251 complete planner responses. Native release and optimized WebAssembly tests passed.

### 13:16 · Where forty milliseconds went

The [longer-clock comparison](validation/arena/README.md#give-the-other-engines-more-time) produced 39 losses to original Cold Clear with a 40 ms delay. All 192 games in this condition replayed to completion. Four other games at 12 ms ran into suggestions the local referee could not execute. I kept all four. Rule matching and opponent behavior deserve as much attention as the win count.

### 13:17 · Play one move from your own recording

I asked the new finish scanner to find nothing in a 9–0 stack with a T and no previews. It found a T-spin single against the wall. The first test was wrong. I changed the starting piece to J to isolate the empty-hold case and kept the T for a lesson.

The first round of [search experiments](validation/frontier/) also finished. Starting the extra search at the wave and filling in hypothetical gaps made the four-every-seven test worse. Keeping several different pieces in reserve looked worth trying again, but neither early result was clear. I started a four-way check on new seeds.


### 13:21 · A finish worth trying

On piece 54 of the shorter bundled run the player used an O. The T in hold could have scored a single. The same slot survives to piece 55. This makes a good first lesson because the player can try the original position with previews turned off. I put it in Replays and added a finish scan to Move analysis on any solo replay. Each exercise freezes the starting board and ends on one drop. It says nothing about how the next wave would have changed the game.

### 13:27 · Keep the goal on the way out

The command-line position reader lost the exercise goal. It reported an unknown spawn for a completed quad with no previews. A regression now checks that the copied position ends on that lock. Run `node bench/inspect.cjs --finishes public/runs/first.zspin` in `tetris` to get both lesson numbers.

### 13:30 · The fourth column

At 568 × 320 the controls looked like a crushed accordion. A style rule put the takeover button in column four after landscape mode had already changed the layout to three columns. The new tests exercise the controls, check their hit areas and test for overlap on six sizes online and offline. The review panel passed at all six. The spin goal also stays visible on the short board.

### 13:32 · A second opinion on every finish

The [reference grid](../tetris/test/oracle/finishes.cjs) found the same set of available finishes as the planner on 30,000 generated positions. It explored 1,884,044 landings. Of the starting poses, 27,459 differed from a normal spawn. Another 121 tests offered a hold that collided at spawn. The host replayed 45,886 commands for 11,417 proposals, 594 with hold. No mismatch. To repeat it from `tetris`, run `node test/oracle/finishes.cjs 30000 282001`.

The [placement optimization](validation/latency/README.md#put-back-the-rows-a-piece-touched) saved 8.7% at Strong and 9.2% at Max in Torrent in the repeated game test. The previous test of alternate weights and the direct cache-size tests were useful controls. Changing a lower-cost operation first had barely moved the whole-game timing.

### 13:35 · Hold out the middle

Checked another 6,383 decisions for the research preview runner against the game. Now testing a different allocation of search work with two or four previews. Three previews stay out of the first round to check transfer. In parallel I extracted the native simulators from the evidence archive and replayed eight games from four studies. All 7,510 locks matched the records.


### 13:44 · Different clocks

All 102 checks passed in Chromium, Firefox and WebKit. Firefox exposed an assumption about the text of a collapsed select. The corrected test reads the selected value and its option label. It still checks that the coach found the right turn.

A second run of the hold-diversity idea used four variations across three modes and 160 more seeds each. The combined change cost extra work with little evidence of strength. Left it out. The [development results](validation/frontier/README.md) now cover 14,000 games and 12,304,999 locks.

Sold Slear's default 2,048 selections took 79–97 ms per move across four initial trials. It won two and lost two against a 4 ms local budget. The opponent reported no inherited work. I inspected a separate 512-selection run. It could match prior states but had already expanded speculative pieces on most turns, which makes its own search discard the tree. The new clock records CPU inside the sandbox, the public position including the turn, all four runtime hashes and the split between inherited and new work. A four-turn fixture caught the missing selection option before implementation. All 70 benchmark tests and the independent replay of twelve exploratory games passed.


### 13:59 · A sideways T

Pulse exposed a bad incentive. Simply giving Spin the side rotations already known to Versus raised scoring spins per hundred pieces from 11.23 to 13.60. At the same time, doubles fell from 7.36 to 6.09. The player had learned to spend a T on a small clear before a large one was ready. A second screen tested an increased preference for doubles and triples. It also found a worse lower tail in Blind, so a few spectacular plays cannot settle this decision.

I tried moving every possible T at a given height together. Four groups of ten bits represent all columns of the four orientations. A failed kick leaves the source available to the next kick. A successful one removes it. A rotation can reach a position already reached by sliding, so spin credit waits for all the edges. The first random test produced no triples. Adding both orientations of the actual Spin lab pattern at varied heights brought this to 27,845 triples in 500,000 boards. All 20,913,056 landed poses and 426,387 final-rotation flags agreed with the ordinary move search. The starting player matched TypeScript on 15,679 placements before the study.

Versus had another promising result with the older search. In the integrated build three new tests first failed on the control, including the case where a J builds a needless third row with no previews. Adding the new gap-access and well prices fixed all three. Rechecking this against the current player, which also compares several possible futures. The Linux timing verifier now recalculates fresh clock totals from the raw events. It caught a one-millisecond edit and passed the original 56 pilot games, including all 16 early exits by Lemon at 3 or 12 ms.


### 14:05 · The close event arrives late

Two regressions reproduced in the game itself. Closing a panel and opening it in the same frame let the playing engine advance from piece 4 to 12 under the reopened panel. In replay coaching the same sequence removed both diagrams. A close notification can arrive after the next opening. The panel now releases its own callbacks when it starts closing and ignores a delayed event while open. Three browsers passed the focused checks, including a key change, pause and reopening the same lesson. Replay searches share a cancellable loop that gives control back every six milliseconds.

### 14:15 · Counting to one hundred

Forty rows means 400 cells. With four cells to a piece and an empty start, even a perfect Sprint needs 100 locks. One example can empty the board on 95 and ruin the finish on 100. The new specialist looks specifically for the fortieth line. Five of its six checks failed against the older WebAssembly. With the specialist and Combo built together, 101 native and 298 host checks passed. The menu still needs to give this goal a home. Free play should retain its own selection.

Combo uses a different kind of patience. The isolated player's first Free play clear typically came 25 pieces into the game. It built a median best run of 16 consecutive clears, then lost 62 of 64 turn-based duels. I am keeping it as a choice for practice. Both specialists need another run against the integrated game.

A separate endurance study reproduced lost saves, stale endings and slow review. I am rerunning those cases with a 308,616-piece recording, the new dialog handling and the worker startup changes together. The new Replay coach introduced another control that also has to let go of the previous game.


### 14:21 · What a replay costs

The signed build with the new styles, route changes, earlier worker loading and six long-session repairs passed 306 host checks and all 115 Chromium checks. Debug Rust passed 101 with one stress test reserved for release. Release passed 102 including that test, plus release WebAssembly. Firefox and WebKit then passed the same 115 browser checks. Sprint appears only in 40 lines. In the browser test I changed Finesse to Sprint, played a race with the actual worker, inspected its pace, opened Free play, saw Finesse again, then came back to Sprint.

On a 308,616-piece game the latest rehearsal needed 30.5 to 43.3 ms per Undo from the offline file. The site took 38.1 to 46 ms. Sequential playback of all 919,121 commands added 18 MiB of heap. I opened Replays, Move analysis and Board lab one at a time, retried and checked how much old state was still alive. All three ended at 36.2 MiB, equal to skipping the dialog. The earlier separate check had shown a roughly 52 MiB penalty. At the 32 MiB boundary we keep the full review in memory. The download currently warns and preserves a replayable prefix. I want to see how far we can extend full saves without putting ordinary recordings at risk.

### 14:26 · Does the new Versus player travel?

Yes in self-play. Across 512 fresh paired Duel seeds it scored 461 wins, 228 draws and 335 losses, for 56.15% of points. Without the meter it scored 57.13%. All nine tests favored the change, down to 79.17% with zero previews. The host checked 1,791,357 locks and 6,044,835 commands. One interrupted process resumed from the completed match blocks. I re-ran 76 games with the new specialists compiled into the module, checking 24,473 placements against the earlier comparison. All results, work counts and digests matched. On 9,824 identical public-meter positions, mean single-thread search time went from 1.30 to 1.41 ms. The corresponding hidden-meter check went from 1.26 to 1.31 ms. I still need to measure this against separate engines.

For Spin I picked the version that takes a little extra space before risking a big finish. The native simulator and both Practice settings of the shipping TypeScript host agreed over 48 games on the test seeds. The first Rust run caught my stale assumption that Spin ignores the second covered garbage gap. Its price now rises from 140 to 162. Two new Practice checks failed on the old rule and passed on the new one. I am comparing the change on a separate batch and testing whether the full turn search can also replace the remaining special cases in Combo.


### 14:38 · What the new moves bought us

The slow turn-by-turn reference and the short bit operations agreed on 20,913,056 T landings, including 426,387 spins and 27,845 triples. I kept one implementation for Versus, Spin and Combo. On 256 Pulse games with Practice on, Spin went from 7.50 doubles or triples per hundred pieces to 8.84. It found 102 triples where v37 found none. The price came in Blind. Through 1,100 pieces the new version lost 40 on average, with the paired interval running from an 85-piece loss to a gain of five. I picked a countermeasure in a separate 96-seed screen. A fresh three-way comparison will check whether digging at four garbage rows helps when you cannot see the next wave.

In 2,656 separate specialist games I checked every move and replayed the recordings. Sprint hit the mathematical minimum of 100 pieces on 235 of 256 races. The average was 100.098, spending about one more command per race than Finesse. In Free play, Combo took a median 25 pieces to clear its first line. It ended up putting 35.41% of pieces in streaks of at least eight, with a median best streak of 16. The new complete T search changed the rate by less than a tenth of a percentage point. I kept it for the simpler rules and the extra legal choices. Two initial tally checks failed because my counter carried a streak into a hidden loss. The game correctly ends before processing a clear on that piece. I fixed the counter and repeated those blocks.

### 14:43 · Find me the turn

I found a triple in a real Pulse game. Try seed 290001 with Practice on, Spin and five previews. On piece 32, hold, drop, turn left, flip and lock. I want that move to be a place you can go in a replay, with the board ready for your first input. I am collecting a handful of highlights from actual locks, keeping them in memory, and testing whether they survive stepping backward, saving and starting a new line from the same position.


### 14:54 · One extra row

I kept the earlier switch to digging in Blind Spin Practice. The [new check](validation/styles/spin/README.md) used 512 unrelated seeds, a cap of 1,500 pieces and the release WebAssembly. Starting at four garbage rows reached the cap 259 times, up from 232 when waiting for five, with a mean gain of 54.7 pieces. The immediate cost is real. Big spins fell from 3.428 to 2.922 per hundred. The older v37 player made 2.821. Regular Practice still waits for a fifth row when a warning is available.

### 14:57 · Time can pass after the last input

The first replay highlight tests caught the missing functionality, and a new packet fixture caught a mistake in my first pass. Pressing Play on a final attack skipped from the send at 36 ms to the recording's end at 1,536 ms. The opponent had four rows waiting before the viewer had seen them arrive. I now stop at the last command timestamp for a clip or a single step. Start playback again and the packet finishes its trip one second after the send. Using the timeline to go to the end still includes the idle time.

The first phone test counted the new position button and the span inside it as overlapping controls. I made the existing counter the button. The original check passes unchanged. On a 390 × 844 screen the board, replay controls and single-input step all fit above the fold. The rest of the list sits below it. I also checked 320 × 568, landscape, tablet and desktop sizes.

### 15:03 · Three playable examples

Replays can now jump to a T-spin triple, sixteen consecutive clears ending on an empty field, or the last piece of a 100-piece Sprint. I recorded the actual moves for Pulse 290001, Free play 294013 and Sprint 296001. They play at one, two and four pieces per second respectively. Open another run and the host rebuilds its own highlights during verification. Duel cues wait for a whole exchange. Live duel cues follow the selected board. Rewinding does not reveal events from an abandoned branch.

The signed v39 rebuild matched the standalone file byte for byte. All 322 host checks and all 118 browser checks in each of Chromium, WebKit and Firefox passed. These checks include opening all three samples with networking disabled. A separate external match process stopped during Sold seed 298030, left seat. I kept the unfinished trace and the first three completed games and resumed the missing seat on the same settings.

### 15:06 · The work I left out

I went back through the [search experiments](validation/frontier/README.md). I reconstructed all 42 rounds of training scores from 60,480 actual games, checked that every update reached the next round and matched all six frozen weight vectors. The last one bought little on unseen seeds. In another test we retried 2,420 apparent dead ends with a wide search and every reachable landing. Seven games got longer. The more interesting result came from estimating unseen pieces. In Torrent, adding three more layers to Max cost about 253 pieces. Trying more possible futures at the same depth looks better in the first screen. I am checking it on fresh seeds.


### 15:21 · The two engines agreed. Both were wrong.

Sixteen external proposals in the v36 trial failed the route check. I tried each again after deriving the quarter turns from the [SRS wall kicks](https://tetris.wiki/SRS#Wall_Kicks). Nine started working. The inherited tables disagree with SRS on 2 → L for J, L, S, T and Z, and in both directions between 2 and L for I. Rust, browser physics and the old grid check all trusted the same numbers. I kept Z-Spin’s direct half turns.

I reduced all three errors to six-input recordings. The Rust test and all five new host tests failed first. The fixes preserve the old positions through the last recorded input, even if the player branches in the middle of a piece. Take over on seed 11 after the soft drop. Turn right. The I now finishes the turn at column 5 instead of 2. On seed 6120 I had to find a longer way to place the losing J on the same four squares. The new tables leave 1,993 second placements to check in Double tuck, one fewer. The unique first answer survives.

The long-recording experiment on v39 also finished. A 350,000-piece Pulse run and 180,000-turn Duel both reopened with their original totals. The old downloads stopped at 297,282 pieces and 149,900 turns. I’m combining compact inputs with the new rule marker so one reader can handle both kinds of file. These particular measurements used the old kicks.

Two more incomplete external games lost their process. I retained the partial traces for Sold 298046 right and Lemon 298061 right, then resumed at the missing seats with the same schedule. No complete game was replaced.

### 15:25 · The corrected game is playable offline

I rebuilt the single-file game with the corrected turns and the compact reader. Rust, the release WASM checks, 332 host tests and 120 browser checks apiece in Chromium, WebKit and Firefox passed. The comparison with the independent move generator covered 500,000 positions. Small examples still matter. A test can agree on millions of landings and miss one shared mistake in the table.

### 15:29 · What comes after the preview?

I started a matched run on Burst, Climb and Torrent. Max normally tries three guesses at the unseen future. The challenger gets seven, keeping the answer from three if time runs out. With one or zero previews I’m also testing a different bet. It gives the piece left in hold a price and makes the engine pay attention to bad draws from the public bag. I kept the two experiments separate.

### 15:39 · A wall where the player sees air

The second Lemon Tea and Sold Slear series finished with 140 and 120 wins respectively in 192 games each. I took every rejected target from both series back through the actual game. Of 30 proposals, the corrected quarter turns explain 11. A different half turn explains 17 more. The two left over make sense if the top of the visible board acts as a ceiling. On seed 298017, move the J left twice and turn it counterclockwise. The first kick has room in Z-Spin’s hidden rows. Blocking those rows forces the J down into the requested slot. I left our roof alone. The [recorded cases](validation/arena/rotations/ceiling.jsonl) include both routes.

### 15:48 · An hour of play should survive Refresh

A 14,400-piece Pulse recording takes 1,617,675 bytes in the ordinary format. At four pieces a second that’s an hour of play. It fit the download limit but vanished on refresh because Recent runs gave up at 600,000 characters. I applied the compact format before that decision. The stored copy was about 197 KB. After a reload I reopened it from Recent runs and compared the original inputs, on the site and from the single file, in all three browsers.

The command-line writer still stopped at a million inputs. I ran both long games through the revised public command. Pulse kept all 350,000 placements and Duel all 180,000 turns. Both files matched the independently captured recordings byte for byte. The game can label an over-limit prefix. A benchmark promising a full game must fail explicitly instead.

### 15:51 · Two meanings of “same replay”

I compared two hashes that looked like they ought to agree. One summarizes commands, cleared rows and pressure. The other fingerprints the final board, queue, score and state. I changed the comparison to check command digests against their counterparts and to replay the saved files separately, comparing input, lock and line counts. That brought all eight earlier worst losses back into the sample, along with the eight worst losses under the corrected kicks.

### 15:57 · The L on piece 45

With one preview the revised Blind player lasts longer on average. On seed 400695 it goes from surviving 1,200 pieces to losing on the 45th. I kept that loss. The player goes to hold for an L, moves it left and turns counterclockwise. It has room for six rows. Seven arrive.

The first rescue search found a different landing on the very last piece. Hold for the same L, soft drop it, turn it halfway around and lock in place. It clears a row. Now the field has room for exactly seven. I checked the alternate ending through piece 53 and replayed it without the planner. Anyone can [open the original loss](../tetris/public/runs/save.zspin).

### 16:02 · How far back would you go?

Looking back 16 pieces missed a known escape in the older, 64-piece demo. At 32 I found a save on 43, one piece later than our other example. I used two older replays, sixteen extreme short-preview losses and 185 losses from 216 short games to compare several ways of searching. The small search got 180 of 203, Strong got 194. Looking back up to 40 pieces, trying a small search then Strong on each group of eight, got 197. The median search in Node took 71 ms, though the worst took about three seconds.

Every new move is planned with the selected previews. The recorded future settles the result. Looking for a line that works on one particular seed gives the coach hindsight, a privilege the live player doesn’t have.

### 16:06 · Play the loss yourself

The first offline test read the previous position counter before the next paint. I changed it to wait for the alternate replay’s actual piece count. Retry now returns to the fork and repeated practices leave the original in Recent runs. The site and the standalone file passed the entire round trip in Chromium, Firefox and WebKit. At six sizes from 320 × 568 to 1280 × 800, both boards and the transport controls fit. The losing frame said “0 free” on both sides. I added the room each side had before the wave, then made the seven-row loss a built-in example.

### 16:09 · A reserve worth keeping

On the revised rules and 3,072 fresh pairs, the new short-preview forecast gained 7.5% in average survival at Strong and 11.9% at Max. The shortest quarter rose in all eight conditions. Individual runs still got shorter in 989 pairs. I’ve kept the [measurements, failed seeds and earlier selection work](validation/short/reserve/README.md) together.

### 16:13 · When one change still fails

Four of the six unsolved replays were late in Climb. I tried one more alternative along near misses, going back three, six or nine moves. It found a few closer saves but no additional games. The worst case took a second longer. I kept the simpler search while testing a second schedule. I also isolated the question of getting through the last levels of Climb during real play.

### 16:20 · One extra piece in twenty games

Sprint now asks whether the last few visible pieces fit together before it spends a move saving an input. On 2,048 new Strong games with five previews, 1,959 finished at exactly 100 pieces. The previous version managed 1,853. Just three new games went past 101, down from 38. That floor comes from the 400 squares in 40 rows and four squares to a piece. I started running both builds at 30 pieces per second in Chromium to check whether the added work gets to the board in time.

Max can sample more continuations after the visible queue ends. In Torrent that moved the mean from 1,062 to 1,444 pieces under a 3,000-piece cap. It also meant more provisional decisions at maximum speed in a heavily slowed browser. Cutting the deadline early helped in one batch of Torrent games and hurt in Burst. I’m comparing the quality of the first answer instead.

### 16:27 · How far back should a rescue go?

I tried a cheap second pass over pieces 41 through 80. It saved three of the six misses in development, bringing the count to 200 of 203. A wider search got one more and sometimes took eleven seconds. I kept the cheap pass. Then I froze the search and checked [432 new games](validation/rescue/README.md#find-a-save). It found a replayable way past 353 of 365 losses. Nine misses came in Climb. The checker saved each branch, loaded it again and played its new commands through a separate implementation of the movement rules.

### 16:32 · Looking underneath

The main decision already checks legal inputs. The future boards were cheaper. If the planner couldn’t drop a future piece straight into a hole, it often planned as though that space were lost. I merged the experimental tuck generator into a separate build, kept the newer rules for full T rotations and included the landing method in the price cache. Both methods now face the same random-board checks. Fresh matches cover long queues, short queues and late Climb. The playable build at this point is v44, with 344 host checks, 114 native release tests and the release WASM checks passing.
### 16:35 · Did the correct command reach the board?

All eight Sprint seeds finished in exactly 100 pieces with Strong, five previews and a 30-piece-per-second target. The browser applied the same commands as the untimed solver on all 800 placements. Sixfold CPU slowdown cost one of the eight perfect endings. I saved [all 48 runs](validation/styles/specialists/sprint/README.md) and the larger paired test separately.

### 16:41 · Under the roof

The first 256 Torrent pairs on the new rules gained about 213 pieces per game, with 48 more games reaching the 1,500-piece limit. Irregular Survival went the other way by nine pieces and its interval includes zero. I set up a longer 768-pair repeat in Torrent, Survival and Blind. I’m also checking short queues and Max. The [new sample count](validation/max/samples/README.md) already helped Torrent, so the extra tucks have to earn their keep against that build too.

### 16:44 · Let me play that move

“Try piece 45” could put you straight back into the emergency with no help. The study route now follows the player. Each placement gets a new proof on the live round. The lesson retains the target, never a reusable permission to lock from the previous game. A late reply and an old worker error each get a separate test. Walking through the seven-row escape in WebKit and Firefox took me to piece 53 and then back to the original. Closing the hint lets me play a different line. Retry starts the lesson again.

### 16:49 · Slow search, noisy progress

A losing Climb replay issued about 70 status changes in ten seconds. I now update the turn announcement at most twice a second. A timer that ran alongside each search slice cut the time almost in half, but Firefox sometimes left 87 ms between paints. Waiting for a timer after each slice gave back much of the speed. I went back to animation frames and allowed the rescue more time in each one. The same Climb attempt fell from 9.5 to 5.7 seconds in WebKit and from 11.0 to 6.4 seconds in Firefox. The 95th percentile gap between frames was 18 ms on both.

### 16:51 · One preview means one preview

The recording used one preview, but the playable lesson still drew the player’s five-piece queue. I reproduced that on both the site and the offline copy. The guide now shows the queue it actually used. Hiding it restores the player’s preference. If the player has chosen to see fewer previews than the lesson used, practice stays unguided.

### 17:01 · A second referee

The [Otto worker](https://github.com/cosmiolotl/otto/blob/74852b4d9dbc279728882735dfe1a2140738d904/web/src/worker.ts) ships two very different players. One uses an evaluator with tuned weights and four extra moves after the preview. The other uses an incrementally updated neural network. I verified the 14,141,417-byte network download against the Git LFS pointer before loading it. Both start at width 96. I want both engines to have to play away from home.

A paired game stopped with 17 turns recorded on one seat in the earlier Lemon test. I kept both incomplete streams, restarted that seat on the same schedule and resumed the Max survival comparison at the last complete block.

### 17:07 · The other player can see one more piece

On identical deals, an early hold can put the opponent a draw ahead. Passing both preview queues to a search would let it see its sixth next piece. I gave the adapter the opponent's current piece and board, then rebuilt that preview using the observer's own six known pieces. It fills the one possible blank with a legal guess. Two hundred cases now throw on any accidental read beyond that boundary.

Otto called a stationary T with just two corners filled a mini. I initially rejected the landing. Its [all-mini+ test](https://github.com/cosmiolotl/otto/blob/74852b4d9dbc279728882735dfe1a2140738d904/crates/sim/src/falling.rs#L212-L217) also checks whether the piece can move in any direction. The adapter now insists on immobility and a final rotation into exactly those four cells. The local referee scores an ordinary clear. The first 64 games per player produced five unsupported moves for the hand-written evaluator and ten for the neural network. That makes the choice of referee matter.

### 17:14 · Same wins, different games

In a new [test against Sold](validation/arena/README.md#playing-again-with-corrected-quarter-turns), each of ten rejected moves became possible on the original field when I changed the half-turn kicks. Each solution actually used a half turn. Playing the whole test again under those kicks brought the invalid count to zero. Z-Spin won 122 of 192 games under each set of rules. I replayed all the regular games in the current host as well.

Otto made the danger of a one-sided comparison more obvious. On its own court the stock Z-Spin player finished only 40 of 128 games. The new referee plays the keys, then compares the resulting field, queues, random streams, scoring and next turn with a separate direct placement from the original state. On 57 boards none of Z-Spin's choices qualified. On 31 more the pile had reached the buffer above the visible rows. That is usually game over for us. Otto's rules sometimes allow play to continue.

### 17:24 · The home advantage

With matching rotations, 30 usable rows, matching spawns and a sonic drop, the visiting Z-Spin finished all 128 matches on Otto's court. It won zero. Eight drew at the limit. The keys and direct placements agreed for all 36,388 locks.

This comparison gives Otto its normal attack rules, a model trained or tuned for them, and roughly 13 ms of CPU per decision against about 5 ms for our player. The same two programs look radically different when we change the referee. I kept the guest changes separate from the actual game. I also fixed the test harness after a burst prompted Otto's automatic hold. Its most recent draw can then be sitting in the hold slot.

### 17:33 · The backup often plays

At 30 pieces a second with Chromium slowed sixfold, the first answer plays often. A quick search that sees three pieces can bury a gap before Max gets a vote. I gave the first pass a six-piece horizon and 24 places per layer in the three widest Survival searches. In twelve 150-piece Torrent tests, the first version reached 1,272 locks and the revised one reached all 1,800. The moves that matched the unlimited-time decision rose from 910 to 1,525. A width of 48 got 44 more matches at sixfold slowdown but had 19 fewer on the ordinary CPU and more fallbacks there. I kept 24. Another test checks what to do when the player hides previews.

### 17:38 · The move the visitors missed

In a [Duel on seed 249003](../tetris/public/runs/defense.zspin), Otto's neural player put an L on the roof and three rows rose. A held T could spin into the middle, cancel all three and send one back. I replayed that choice against the same opposing inputs. It works even with the preview switched off. Replay coach can now teach this turn and a different spin from the other board. Under Replays, choose **Duel · Cancel three rows**.

I tested both sides of the available match recordings at zero and five previews. Across 24,712 inspected placements, all 2,768 alternatives landed and the recorded replies still worked. Of those alternatives, 1,110 canceled rows. These counts include repeat positions across preview settings. A drill asks for one clear. In Live duel, timing changes which attacks arrive, so I leave that trade out of the prediction. One more small repair came from seed 29. A blocked hold can finish a round with 11 pieces on one side and 12 on the other. The playback counter now reaches 12 of 12, and the coach counts only 23 pieces.


### 17:41 · Look under the ledge

The two-tuck lesson wasn't a fluke. When the engine can see sideways slides and kicks several pieces ahead, a covered gap gets much cheaper. On 192 new Torrent games, Max reached 2,000 pieces 133 times, up from 55. Strong improved too. On ordinary Survival the short test couldn't tell the two versions apart. See [the footprint study](validation/interior/README.md).

### 17:50 · Six rows in one word

The evaluator now reads most of the expensive near-surface geometry six rows at a time. On this computer Max spent about 28% less time searching. Across 40,108 complete recorded replies I couldn't find a single different result. A second test exercised interruptions. A faster search can still change the game when the clock decides how many layers fit.

### 17:55 · Check the control too

A reproduction script reused one Cargo output directory across three snapshots. The hashes caught a suspicious result. All three versions had built the oldest engine. I separated the build directories and reran the script from the archives. Each output now matches the exact module used in its study. I kept [the rebuild script](validation/interior/controls/rebuild.sh) with the measurements.

### 18:04 · Outlast

I played Survival seed 2 by dropping seven pieces straight down. Then I tried again against the recording. A single tap to the right on piece two left 11 rows free on my side and 10 on the ghost's side after piece five. That one row let me survive piece seven. I lost on eight. It felt like a photo finish at walking speed.

Outlast moves the ghost once per placement. It doesn't care whether I spend thirty seconds or thirty milliseconds looking at the board. It draws the pieces the ghost already placed and withholds the active piece, because using empty hold can put it a draw ahead. On narrow screens the replay controls needed more room for the word Outlast. I also found a width at which the landscape controls pushed the scoreboard off the left edge. I checked eleven screen sizes and ran the ghost tests on Chromium, Firefox and WebKit through the site and the offline file.

### 18:07 · The test game that shrank

Two browser tests expected a 20,002-input recording to exceed the local save allowance. They failed. A compact copy now fits and rightly earns a spot in Recent runs. I changed the fixture to check the packed size and cross 600,000 characters with 150,500 moves before the branch. The larger game still leaves the three saved runs alone. I downloaded the branch and checked the input count in all three browsers.

### 18:09 · A longer test of the ledge moves

I let Strong try 768 new seeds on each of three schedules, with five previews and a limit of 3,500 pieces. Torrent gained 384 placements on average. The earlier sample couldn't resolve Blind. This time the mean improved by 111 pieces and the shortest quarter by 120. In ordinary Survival we saw 445 finishes versus 431 and no clear difference in mean lifetime. [Results and game records](validation/interior/README.md#what-happens-if-we-play-for-longer)

### 18:12 · An L for the ledge and an S for the finish

On Dig 10 seed 877812, the planner used to look five pieces ahead and miss a two-piece finish. Now it plays an L to make a passage for an S. The S slides down the side and turns under the roof. I watched the old code fail the new test, then played both moves through the game rules. Across 3,072 more games each on Dig 10 and 16, Strong saved 0.35 and 0.66 pieces on average with five previews.

The one loss on a separate zero-preview check, seed 1204265, was a Z at the ceiling. All 68 placements on turn 18 were hidden. A different turn 17 could have survived that particular draw. I checked it with the queue revealed after the game. That doesn't mean the player could know it should expect a Z. I tried comparing the same move on several possible draws before the stack got that high. Even two of those comparisons in the whole game let it finish in 46 pieces. I'm checking the cost and testing fresh seeds.

### 18:18 · Stop the forecast at the finish

My first attempt at saving the Dig game on seed 1204265 looked promising until I remembered it used a Z the player couldn't see. I went back to turn one and let the planner try different orders of the pieces still in the bag. The trials have to stop the moment the last gray row disappears. Scoring the position after another piece lands can penalize a player for what it would have done *after winning*. This time it finished on piece 41 with no previews.

### 18:25 · Eleven saves, three other losses

On 4,096 new Dig 16 boards with no previews the final build cleared all eleven that the old one lost. It lost three different games. The [measurements and two recordings](validation/dig/forecast/README.md) include those three seeds. I played the full comparison on three builds, then rebuilt them with separate compiler caches and repeated 216 games. All 216 ended on the same boards with the same recorded commands.

### 18:32 · A ghost you can beat with one tap

The Replays menu now offers six opponents. One drops seven pieces down the middle. The puzzle is to move right exactly once, keep dropping, and watch the other board lose. The harder opponents include two recordings of the same seed. One gets to 64 and the other to 86. I ran every challenge from the menu, played a piece, paused and returned to the right recording. Site and offline tests passed in Chromium, Firefox and WebKit. At 320 pixels wide the two controls stack, with no horizontal scroll.

### 18:33 · Recover from a restart

The T3 server restarted during the longer Survival, Climb, Versus and opponent runs. All four interrupted delegates resumed in the same checkouts. The paired Survival runner validated each existing batch against its seed range and verified lock counts before resuming. It found 293 complete batches out of 768 for Strong, 21 of 576 for Max and five of 384 for the second candidate. I started the interrupted Rust and browser suites from the beginning. The timing trials below had already finished.


### 18:35 · Give the short queue an earlier answer

I compared 80 runs in Chromium at a requested 30 pieces a second. Under sixfold CPU throttling in Blind with no previews, the exact commands matched an untimed solve on 1,199 of 1,252 pieces before the change and all 1,211 after it. In Survival with one preview the counts went from 1,167 of 1,242 to 1,333 of 1,339. The new player did run a little slower in the second case. A provisional answer can be the one a full search would pick. I measured agreement separately from how often the worker finished.

### 18:39 · The away game

I gave the visiting player a model of Otto's delayed attacks and the way its garbage arrives in packets. On the same 128 away games, it went from two wins and ten draws to six wins and 31 draws. Both versions made it through every game without an illegal placement. It still lost 91 times and needed considerably more CPU per move. I kept this experiment separate from the rules people play here.

### 18:45 · Put the name of the game on the board

I wanted to see a Z turn under a ledge and clear three rows. A small search found a board with only four occupied rows. Read from top to bottom the masks are 15, 991, 975, 1007. Soft drop the Z, turn clockwise and hard drop. The Z can't move a cell up, down, left or right. If I can slide a piece into the same spot without turning, the lesson only counts when the last move really was a turn.

### 18:48 · A second referee

I added five twists to Spin lab and Board lab. The lesson editor keeps the hold slot visible and filled with an O. The independent JavaScript verifier and the Rust finish finder agreed on 20,000 generated positions from seed 1240001. The referee saw 1,860,586 landings, including 3,342 positions with a twist. It checked the piece, cells and final turn, then played the suggested commands and reloaded the recording.

### 18:54 · Keep the name on rewind

The first time I played the Z recording back it said “Finish.” Now the coach, ending and recording name the move. On a 320-pixel screen the selector stuck out twelve pixels. I let it share the available width with the other control and checked all five lessons in Chromium, WebKit and Firefox, from both the site and the single file.

### 18:56 · Where is the entrance?

A hole you can turn into and a sealed hole look identical in a column count. I'm comparing ways to price the first kind and scoring the piece left in hold after the visible queue runs out. I started a separate 44-round fit to see whether the two ideas work together under different wave schedules. Each pair of changes faces the same pieces and waves.

### 19:00 · 516, on purpose this time

I opened the [recorded Z-spin](../tetris/public/runs/zspin.zspin) through the game's reader. It cleared rows 37 through 39 and earned 500 for the triple and 16 for the drop. That's the exact score that started the bug hunt. A T doing its triple gets 1,216. The Z keeps its name without getting a T's bonus.

### 19:01–19:04 · Let the clock decide

The public-meter attack experiment produced a useful draw. Both players survived through frame 2,625 and 348 locks, which broke an assertion in the live match runner. I kept the draw as a regression and left the attacking change on the bench. Its two-preview results were poor.

I added the offline protocol player to the [arena](../tetris/bench/tbp-player.md). Four more games tested 985 suggestions and 429 accepted locks. The external referee that inspired the tool can disagree on half turns and spin credit. It has its own record of forfeits.

### 19:04–19:13 · Some holes have doors

The first 512 matched Torrent games gave the new field prices a much bigger effect than I'd expected. With Strong and five previews, 87 games reached 3,500 pieces, up from 11. The player looks for ways to come in sideways and considers which piece will be left in reserve. I've started separate tests at Max and with shorter queues.

One of our old replay rescues disappeared in the process. I let the fast retry keep its old aversion to holes. That restored the missing save and found two more. The combined player passed 381 host checks. I also verified [662 real-time games](validation/max/delivery/README.md), covering 95,363 moves.

### 19:14–19:19 · The away fixture

I played back the keys from the Otto study. The home runs accounted for 25,280 accepted placements. The visits to Otto's field had 85,310 during development and 94,807 in the last comparison. All 205,397 matched. That doesn't settle the 15 home and 141 away games that stopped at disputed suggestions. I kept those games in the record.

The [faster shape masks](validation/interior/masks/README.md) also made it into the offline game. Three source rebuilds produced the same bytes as the original test players.

### 19:23–19:31 · A second chance at the second mistake

The old coach could suggest a different first move, then dutifully play the best move it saw at every later turn. What if the move it liked on turn three was also wrong? I let a handful of different boards compete through the same sequence of waves. It found a way out in all ten remaining development losses. The full recheck now has a verified branch for all 365 endings, including eight pieces after the original defeat.

Then I gave it new games. It saved two of the first four Climb endings. One of the misses kept me waiting ten seconds. Next I'll try carrying several attempts forward in time together, so we don't pay for the same stretch of a game over and over.

### 19:34 · Check the harder setting

I kept a separate set of 192 deals for Max with five previews. In Torrent 146 games made it to 2,800 pieces, up from 111. The improvement in mean lifetime was 212 pieces. The paired interval ran from 73 to 345. The counts improved in Blind and Survival too, but those intervals still include zero.

### 19:36–19:42 · Give the referee the keys

I put [the whole Otto test](validation/otto/README.md) in one place. I wanted to know whether someone with only our patches and the pinned sources could reproduce the odd results away from home. I built four copies from scratch, including the browser engine in each. The file hashes matched. I replayed the archives with those copies, then had both engines actually choose again on one seed in every series. All 28 results matched, down to every key across 4,828 locks. Another Astra researcher took the visitor back to Otto's field to look for a bigger gain.

### 19:39–19:41 · Put the stronger player on the page

The integrated Survival player repeated all 247,710 verified placements from 198 control games across Climb, three pressure patterns, several preview counts and both Strong and Max. I moved that version into the game. In Spin lab the side panel still said “0 garbage rows left.” Both the hosted game and the offline file now say “Rotate, then lock in place.” I checked the Z by hand through the test controls, the other four through the engine and a missed move in Board lab. The tests passed on Chromium, Firefox and WebKit.

### 19:44–19:47 · How much of my game can I keep?

The first fast rewrite found all 365 old escapes and 161 of 169 on the newer boards. It also changed the player's game a median of 25 turns before the loss in the old set. The more patient version gave the last 16 pieces a second look before searching further back. It kept every one of those saves and brought the median rewind down to 11 turns.

The seven-row Climb exercise makes a good test. With the shipping coach it failed at piece 200. With the new one I could play to 208. A scan took four to five seconds in three browsers. I started moving the searches to a worker. It receives only the public positions to compare. The recording, piece generator and final decision about what happened stay in the page.


### 19:49–20:05 · How to practice piece 86

I tried blocking the worker, closing the progress window and asking for a result again in the very same frame. The page could still find a save. It owns the recording and sends public snapshots to a worker it can discard. The fallback still yields between searches.

The second ghost used to take about three seconds to solve in Node. Its save took me too far back. Giving a small set of newer branches an initial advantage got the search down to about a quarter of a second here. The new attempt moves the O to the right wall on piece 67, giving the five-row rise on 86 room to fit. It reaches 94. I [kept that game](validation/rescue/second-saved.zspin) along with the [escape from the first loss](validation/rescue/first-saved.zspin).

Seventy-three new moves would be a long walk back to the wave in the [Climb example](validation/rescue/climb-saved.zspin). The comparison now lets me choose a piece on the B side and start the guide there. It opens on the original losing turn. I tried the controls at nine sizes from 320 × 568 to 1440 × 900, including 568 × 320. The fourteen targeted checks passed on Chromium, Firefox and WebKit. All 145 Chromium checks passed.

The complete run on the original 432 starts found an escape for all 365 defeats. The independent board and the human practice guide agreed on 9,534 new placements and 31,047 inputs. I used these boards during development. I reserved 192 new deals per condition before looking at them.

### 19:52–20:05 · The route up the hill

The Climb specialist fitted to an earlier player had earned 1.35 extra pieces. Transferring that change to the player with better tucks gained only 0.27, with an interval spanning zero. I went back to a simpler idea. By level three a nice board six moves away might come at a high cost on moves two and three. Charge a twelfth of each intermediate price, value the full reserve and start the wider search while there's still room.

In native trials of 768 deals each the gain was 1.78 and 1.27 pieces. With the compiled engine on 2,048 different deals it was **1.16** [0.67, 1.66]. The shortest quarter went from 193.53 to 195.54. I enabled it for Strong Survival in Climb with five previews. On 700 deals the new route lost sooner. All 845,237 placements in the paired comparison passed the host checks. The three recorded rescue examples still take the same turns.


### 20:06–20:16 · Give everyone the same hole

How quickly can the other engines get through sixteen rows? There's no opponent to beat in Dig. I put the engines in separate games with the same holes and bags, and had the referee replay the inputs. The new solo recorder covers both Dig boards and Blind. All eight focused checks passed. One caught the independent checker losing track of the bag on a fresh start. I fixed it before scoring any games.

Two of three retained Lemon Tea trials at 20 ms ended with an early process exit. I moved Lemon to a separate group with a fresh position and 50 ms per request. The [plan](validation/survival/cup/PLAN.md) keeps those trials separate. A rejected landing and a legal loss answer different questions. The first league started at 20:16 UTC.

### 20:17–20:29 · The losses I hadn't seen

Of the 768 new starts, 473 ended in a loss before the cap. The old replay coach rescued 340. The new one rescued all 340 plus 99 more. The independent checks covered 21,913 changed placements and 72,211 inputs. For a successful rescue the median rewind went from 17 to 37 pieces. This is where being able to start practice near the end pays off.

Climb accounted for 33 of the 34 misses. I tried earlier starting points on these same losses. One search with 24 paths and a 120-piece window found 24 more ways out. It took another two seconds on average. That makes these 34 development examples now. I'll need new deals to see how well an extra search travels.

### 20:21–20:31 · The name on the box

The most memorable move in [this eleven-piece game](../tetris/public/runs/roof.zspin) is the tenth. It's a plain T on the right. It roofs over an empty space. Only after the Z drops and rotates underneath does the plan make sense. I kept both pieces in the clip. The Z scores 500 for the triple. The twist counts as technique.

In [the long game](../tetris/public/runs/five.zspin), the first triple by each shape comes on 79, 101, 813, 992 and 1,894. The old highlight picker could remember just one. I made it keep the best twist by each shape. I could then skip straight to the I and take over with one piece left. The test failed on the old picker, then passed visiting the clips in reverse order.

My first offline build failed because I'd listed the two replays for embedding but missed the separate copy list. Both builds now use one list. Hosted and file checks passed across nine sizes in Chromium, Firefox and WebKit. I added tiny previews from the board renderer and queued a repeat.

The compiled player regenerated both recordings byte for byte. In the 128 games from the original study an independent copy of the earlier host checked 64,000 placements, 229,619 commands and 13,343 twists. I also compared 4,514 complete planner responses across the 19 previous policy IDs and 837 finish calls. All matched.


### 20:34–20:42 · What does a miss cost?

The repeated Twist checks passed at all nine sizes in each of three browser engines. I fixed the missing license input in the historical rebuild and compared the resulting 211 files. All matched.

The first Blind series finished. Survival made it through 800 pieces 213 times in 256 attempts. Neither Cold Clear version reached the cap. Each had one invalid landing, so I gave each disputed game the full 800 pieces as a sensitivity check. The mean gap still exceeded 600 pieces. These engines were built to attack another player and the wire has no way to tell them that the goal changed.

A second search on the 34 previously missed endings found 28 escapes. Playing a different move where the danger is visible often came too late. Letting the coach rewind up to 144 pieces gave it time to reshape the field. I made that a separate button. The ordinary review still pays for just the first pass.

### 20:42–20:51 · Six rows spare

I reused a directory name in the scratch area by mistake. The copy landed over an old depth experiment. It left the measurements and the original executable intact. I moved the extra files aside, rebuilt the runner from the stored sources and recipe, and started repeating all 640 of its original comparisons. Two rebuilds matched each other, though their binary hash differed from the old one. No game source, user files or stored measurements were lost.

On Climb 1270051 the field had six free rows and seven rose. The alternate route starts with a hold, a move to the right and a drop at piece 68. Now ten rows were free. The first test against the old review stopped at piece 208. The new route reached 216 and a new practice recording could start on either side of the change.

The full checks passed on the wider coach, including 398 host tests and 149 Chromium tests. I tried the retry, cancellation and practice flows on Firefox and WebKit as well. At 20:46 I started a separate trial on 1,024 starts. The first process stopped after writing 49 of the 64 four-seed blocks. I kept those records and restarted the missing blocks.


### 20:54–20:56 · What happens on the next 1,024 starts?

The 128-seed repeat of Blind had no rejected moves. Survival reached 800 pieces 103 times. Neither Cold Clear reached the cap. For a head-to-head comparison I froze [a separate plan](validation/arena/retained/PLAN.md) before testing the clocks. The timing pilot has its own seeds. The main sample uses both seats on 1,068 deals per opponent. A second set of 256 is reserved for the finished build.

The [wider coach trial](validation/rescue/retry/README.md) finished with 644 losses. The first pass found 599 solutions. The optional retry found 29 more. For those 628 escapes I checked 33,655 changed placements and all 110,651 commands. A successful route reached exactly eight pieces beyond the original loss. The retry cost a median 3.21 seconds in Node.

### 20:57–21:05 · The eighth piece

I reconstructed all 16 misses. Fifteen were in Climb. On 1283004 the search carried 40 alternatives into turn 224. One still had room after the rise. By 227 even that last route was gone. Nine of the 16 games reached seven extra pieces and missed the eighth. That last turn is often a new seven-row wave.

I instrumented the search to keep track of how many distinct paths survived each wave. The first runner resolved its input file relative to the wrong directory and quit before collecting results. I fixed the path and ran all thirteen configurations. Giving extra credit for getting through gray rows as the deadline approaches solved seven of the misses. Other configurations solved different games. I started checking which changes keep the earlier successes, too.

A second checker now reads stored games without launching the opponents. It verified 372,462 placements in the first group and 188,114 in the repeat. In the first group CC1 gave no suggestion on 1276175. CC2 proposed a move with no verified route on 1276222. I kept both disputed attempts.

### 21:06–21:22 · One last chance

Four players in the first Blind sample lost on piece 55 of deal 1276136. Their boards looked different. I tried every distinct landing the game accepts from those four starts. CC1, CC2 and Versus had 51 each. None worked. Survival had 26, and 15 kept the board alive. Just before seven rows rose, the losing field had six rows of room. Soft drop, turn clockwise, hard drop. Now it had eight. The coach reached 63 with that opening. For the others it needed to change pieces 53, 43 and 51 respectively.

I put the original Survival replay in the game as **The last drop**. On a survival recording you can now play against the whole run or take over at the selected piece, including the last one. The first four tests failed. Then I found a seven-pixel clip on a short landscape screen. The race action now fits across 33 browser and viewport combinations. The build passed 400 host tests, 151 Chromium tests and all 130 release Rust tests. Firefox and WebKit passed the focused checks. The rebuilt offline file matches the tested file byte for byte.

The first Lemon Tea 2 attempt on 1278026 ended when the process closed its output. I kept the incomplete wire log. I restarted its eight-seed block with the same settings. The first completed row matched byte for byte. A second checker read all 384 completed long-group runs and verified 57,086 locks and 192,673 inputs. Three more turns had invalid answers. Those stay separate from legal losses. Full results and the interruption sensitivity check belong with the [solo recordings](validation/survival/cup/README.md).

A new fit that charges for intermediate boards looked promising in 64 development games per condition. I wrote two host tests for the new policy and saw them fail against the current engine. The harder test comes after matching the independent training program to the game.

### 21:22–21:34 · Count the time the key was down

A tap lasting 81 ms sometimes sent the piece all the way to the wall. The auto-shift delay was 90 ms. The game had charged for the part of the display frame *before* the key went down. I reproduced that and the other six [playtest findings](validation/endurance/controls/README.md) on the new ghost build. Seventeen tests failed. I combined the fixes, keeping both sets of new ghost tests. The 403 Node checks, 168 Chromium checks, 130 release Rust tests, wasm32 tests and focused Firefox and WebKit runs passed.

In Last chance, a late worker response could spend the last piece even when no landing would work. I checked all 211 distinct final starts in the twelve puzzles and 2,077 more trials after inputs. The engine kept every reachable win and offered no losing fallback. I also tried saving a queue-length change in an old settings dialog. It changed a newer Hard drop binding from F back to ↑. Writing only the edited fields fixed that, including the case where reading local storage throws. The default reset still applies every field.

The [solo report](validation/survival/cup/README.md) covers 4,992 games and 617,662 verified locks. In the separate direct match pilots, native to local CPU ratios were 0.902 and 0.884. The second missed the agreed band. I increased CC2's wait to 2,890 microseconds and checked another 32 pairs. It reached 0.948. The new head-to-head series started at 21:25 with both delays fixed.

The first Rust build of the new price settings caught three old calls where I still passed a boolean. The first comparison script also assumed a successful JSON record included an empty fault field. I fixed both and compared twelve complete games on the release WASM to the training simulator. The outcomes, scores for lines and digs, hold counts, number of expansions and other move counts matched across 35,587 pieces. I started direct A/B tests on separate deals. A wider Max search is a separate question.

The reconstructed depth runner finished. All 640 original rows, spanning 231,224 pieces, matched in every field except measured time. That includes the ordered hashes. This closes the scratch directory mistake logged at 20:42.

### 21:35–21:50 · What did it plan to do next?

A second tab could overwrite a new key binding when saving the volume slider. I separated the fields changed here from the fields someone else had saved, including individual entries in the binding map. The three browser runs passed. I removed two stray blank lines from the tests and ran the affected checks again.

At 4,000 pieces the search that prices intermediate boards averaged 823 more placements in Torrent and 458 more in Blind. The ordinary Survival sample could have gone either way. At 21:49 I froze the [rules for a second set of deals](validation/field/path/PLAN.md). The set has 512 pairs per mode at a higher limit. Separately, in a private experiment pricing the danger of a surprise rise, I changed candidate scores after the cutoff test. That could put a worse candidate beyond the end of a full list. I fixed the order, restarted that experiment from a clean build and wrote a regression for the shared insertion function.

I also asked the engine for the route behind a hint. I wanted to play the whole thing by hand. Six packed placements fit in the space the search had used for just the first move. I compared 16,519 answers across nine modes with the old engine. Every ordered answer and search counter matched. That left the more interesting question of whether a human could play the later moves. The first five tests now pass. A practice line stops as soon as the field changes under it.

### 21:51–22:08 · Turning a forecast into a lesson

With previews off, the engine sometimes knew the last piece in a bag. The checker took the empty preview literally and stopped. I shared the one remaining draw between them. That recovered 192 two-piece plans. In 33 later positions the search only wanted certain cells, and the controls earned a T-spin getting there. The diagram now credits the turn after playing those exact controls. The first move and the independent pressure witnesses still require exact agreement.

Of 37,469 placements in multi-piece forecasts, 279 came after completing Dig or Sprint. The other 37,190 played in 116,772 inputs. The first live run went through 762 games. A fresh set of 1,524 games placed 148,244 pieces and loaded the recordings again. I selected the last preview and practiced the line in a real browser and checked six screen sizes. In Dig 16 on seed 42, preview the fifth piece and press **After clear**. The L rotates in and the next gray opening appears in column two.

An early check read the completion message before the following display frame. I changed it to wait for the text. The first shared projection also stopped a replay exercise when the real warning occurred. In that exercise the whole point is to simulate delaying the wave. I separated that case and excluded single-piece practice from the longer plan. The six new site and file checks passed in each browser. The release passed 414 host tests, 175 Chromium checks, 131 Rust release tests including the long one, both lints and release WebAssembly. The main build and test copy produced identical offline files.

One 84-position timing check put Dig 16 nearly 12% behind. On 2,592 positions with eight passes in each order the first repeat cost 0.8% more CPU, and a second on another thread used 2.6% less. The rest of the machine was busy. I don't infer a speed improvement.

All 44 generations of field training are complete. Three clean native builds matched their recorded executables byte for byte. Recomputing from 59,904 simulated games and 39,611,358 locks reproduced the weight updates. A later development batch stopped with 44 complete files and two partial blocks. I kept the five completed rows in the partials for comparison and restarted from the signed settings. This batch is separate from the frozen 512-pair test.

### 22:12–22:16 UTC · The move before the mistake

I kept three games where the new field experiment did worse. [Blind, seed 1281080](validation/field/path/examples/1281080-carry.zspin) was a particularly bad miss. The older player reached the 4,000-piece limit. The challenger lost on piece 260. I checked all 43 placements on that turn. They all lose. On 259 the player spent hold on an I. [Keeping the T and tapping right](validation/field/path/examples/1281080-saved.zspin) leaves one more free row. The O can then reach the wall and make room for the wave. The coach played through piece 268. In Survival the correction came 12 moves early and on Torrent 38 moves early. All three originals and alternative recordings passed a second replay.

A separate experiment asked whether to charge extra for building high in Blind when a surprise rise is possible. The mildest of three choices in a 256-pair follow-up averaged another 254 pieces before a 4,500 limit. It only counted pieces since the previous rise. I want a separate check in the actual game before making a decision.

Fifteen of the last 16 missed rescue searches were Climb. In those examples the best route sometimes died only one piece short of the eight-piece target. I kept the target, set aside [1,024 new games](validation/rescue/climb/PLAN.md) and started the current coach first.

### 22:18–22:26 · Six pieces too far

Blind does give one clue. After 14 pieces with no rise, the next one must bring garbage. Its height could be anything from one to seven rows. I added a count of completed placements since the last rise. I tested it by changing the game’s private schedule behind the same board, stepping through the actual commands and seeking backward through the recording. Changes to the hidden timing and amount never affected the observation. A cached board gets a new risk estimate on each visit. The rule for losing the next spawn matched a direct check of all seven sizes and all seven pieces across 9,198 top-row shapes and heights.

The first four games matched the simulator on their totals. My first description of that result went too far. To check the actual moves I hashed each landing, hold, spin, line count and rise in order. The third digest **disagreed**. The first difference in search work came on turn 554. The first different placement came 3,941 pieces later. The simulator charged for danger through six turns. I had let that cost run into the speculative part of the game search as well. A test expecting zero for the seventh move got 381.

After the correction, [all four digests and expansion counts](validation/field/path/lab/v84clock-match.jsonl) matched over 7,185 pieces. The [12 earlier games](validation/field/path/lab/v81pace-match.jsonl) matched too. I froze the corrected build and began the [768-pair comparison](validation/field/path/BLIND.md) at 22:26.

One correction to the 22:08 note. The two interrupted CSV blocks contained five lines, including two headers. I verified the hashes of the 44 complete files and matched all three data rows to the repeat except for elapsed time. The process stopped a second time with 123 finished blocks. I kept those too.

### 22:27–22:44 UTC · The third try

The first checkpoint optimization slowed the main part of a rescue scan from 875 to 891 ms of CPU time. I kept it out. The trouble was constructing and resetting objects just to overwrite them with an earlier position. Copying the field and preserving each replay's independent history helped. In a second set of runs the main part went from 868 to 656 to 567 ms as I added the two changes. The whole scan still took over three seconds. Most of that work happens in the solver.

I kept the existing search first. Each of its 29 successful retries on the [45 development cases](validation/rescue/climb/development.jsonl) gave exactly the same commands and finish. When it ran out of ideas the next two searches picked up 10 more saves between them. I froze [the rules for the comparison](validation/rescue/climb/PLAN.md) and started checking 1,024 new games. In one of the development cases the right play on turn 83 is to **pass up the clear**. Hold, take Z to the right and drop. The original player died on piece 224. Its replacement was still in play at 232.

With a worker deliberately blocked I saw Escape take 455 ms once in WebKit. In the repeat, 21 of 30 [attempts](validation/rescue/climb/cancel-v85save.jsonl) caught the search in flight. The panel closed within 12 ms of receiving the key in each of those 21 attempts. This tests the game's response after the event arrives. I have no explanation for the original delay.

Three experiment runners stopped at 22:39. I saved the partial rows and hashes for all 291 complete blocks and restarted the unfinished work. All 291 hashes checked out. The Blind runner stopped again after 35 more blocks. I kept all 153 finished blocks in that run. In parallel I combined the changes in a private build. Across 7,952 requests on real game positions every first decision matched its intended standalone player. All 32,522 displayed steps played through, including the holds. The results of the survival study still determine which settings ship.


### 22:45–23:01 UTC · Which player made that move?

One of the positions the game let me copy couldn't be opened by the inspector. Sprint is special to 40 lines. The reader used the menu of styles available everywhere. I gave it a Sprint position and got `Invalid position or search settings`. I reproduced that on both the site and the downloaded game. The regression first stalled because I had paused the test's clock before asking for a hint. With the clock running I could see the real failure. Now the inspector accepts Sprint in 40 lines and rejects it in other modes. The site and offline tests passed in Chromium, Firefox and WebKit.

I tried exporting the first hint, a second choice and the remainder of a move after one input. The wider script initially mistook a puzzle number for its seed and tried to use a narrow-screen button on desktop. I fixed those two steps. [All 85 exported positions](validation/diagnostics/README.md) reproduced their inputs and cells without using the clipboard.

On the game where everyone died on piece 55, the offline branch finder and the live hint disagreed on piece 56. The branch finder passed the player five pieces but omitted the preview count when choosing the policy. On four recordings, eight of the 29 moves following the branch differed. All 29 now match, and repeating the comparison gave the same report. The Climb example still has no save within the attempted search.

At two previews, grouping speculative draws by first move gained about 143 and 147 locks in the first 36 Blind and Survival games. The next 256 starts put those estimates at +25 and −16 with intervals spanning zero. I left it out. A separate test asks whether counting public time since the last rise still helps with two to four previews. I froze the [selection rules](validation/field/path/timing/PLAN.md). Twelve pilot games matched the native simulation on all 20,557 locks and 248,074,794 expansions. I asked for the three-preview CSV before it existed. I ran those first four seeds directly and checked the finished block afterward. The 3,072 fresh games began at 23:01.

Two more studies are testing the 100-piece Sprint finish and cheaper Survival search. In the referee study the optional rules won back all 24 forfeits on 128 control games. I rebuilt the independent referee from the pinned revision. My first offline build lacked one locked Rust dependency, so I fetched the locked graph into a private cache and built again offline. I will check the adapter against the combined player.


### 23:02–23:16 UTC · One T, two endings

The [long game test](validation/field/path/PLAN.md) cleared its bar on Torrent and Blind. Strong gained 648 and 326 pieces on average with five previews, but the extra 78 on ordinary Survival could be chance. I switched that last one off. One Blind game went from reaching 5,000 to dying on 102. I wanted to know when we actually lost it.

On [seed 1284357](validation/field/path/confirm81/1284357-carry.zspin), every one of 51 landings loses to the seven rows due at 102. Back on 94 the left turn and the right turn both clear a single and leave eight rows free. The left turn even looks safer three turns later. But watch where the Z goes on 102. The [other route](validation/field/path/confirm81/1284357-saved.zspin) clears two, has room for eight and keeps playing. That recording ends at 110, still alive.

I turned it into a lesson. In **Replays → Two ways to play → Blind · Turn on 94** you can step the boards together and start from the fork against A. The recordings supply the translucent outlines. Even the identity of a piece can change on hold, so I used the actual pre-clear lock. The test plays the nine pieces on the keyboard, beats the ghost, retries from 94 and returns to the recording. I tried it on the site and in the standalone file on Chromium, Firefox and WebKit. I also added spoken labels for the outline cells and checked the layout from 320 × 568 to 1280 × 800.

The [clock experiment](validation/field/path/BLIND.md) kept 335 of 768 Blind starts alive to 5,000, up from 313. It added 63 moves on average. The interval ran from −13 to +139. I took it out of five-preview play. The version without the clock is v90price.

The retained opponent series finished too. All 4,272 games passed the independent transcript checks, including seven invalid suggestions or failures. Average CPU ratios drifted outside my window on both opponents. I [set aside new seeds](validation/arena/retained/CLOCK.md) to give both more time. The original scores stay in the report.

### 23:16–23:32 UTC · Make it possible to check the work

Strong has fewer moves to look through when you show three or four pieces. Up to now it also gave itself fewer boards to compare, even with a big wave on the horizon. Keeping 64 in danger instead of 24, the same rule the full queue already has, took the four-preview Torrent sample from 537 to 879 pieces on average. It also took 84% more placements per decision. I [set aside fresh games](validation/field/path/width/PLAN.md) for both queues in Torrent and Survival.

The independent referee stopped in the middle of seed 1595029. All 57 completed replays, responses and audits kept their checksums. Its time log kept the original 14 rows. I kept the partial second seat separately, resumed from the last complete game and checked those files independently.

A [single Flood game](validation/endurance/million/PLAN.md) is past 129,000 pieces as I write. A separate rules implementation checks the choice. Another instance of the game takes the same controls without the planner. I stopped a smaller test after five blocks and replayed the original inputs to continue from there. The 384-piece result matched, including all 1,257 controls. The current compact reader stops at two million inputs. I asked for a storage experiment in parallel while this game runs.

I built an [archive of the experiments](validation/history/README.md) and checked it after extraction. Two of 25,649 early hashes described files that changed later. One browser test began watching the worker earlier and matches the next build. One old WASM list predated the cache optimization. A clean rebuild gave exactly the binary that the benchmark actually measured. I kept the original lists and wrote down both differences.

I installed the archived v80p and v81pace versions into fresh folders and replayed the 5,000-to-102 regression. Both lengths matched. Rebuilding four native training tools also reproduced their hashes. I checked all 44 optimizer updates against the stored game lengths and the development trials covering 17,888 more games. The [price report](validation/field/path/README.md) gives the settings, wins, losses and reproduction steps.

### 23:34–23:40 UTC · How long has it been since the stack rose?

With five previews the answer made too little difference to call. With three it bought 198 pieces on average. With four it bought 179. Both helped even among the shortest games. I kept the [negative test at two](validation/field/path/timing/README.md) in the report. A handful of starts still went from the full 3,500 pieces to a loss in the first few hundred.

Five of the six new tests failed on the version with timing only at five. After the change, 440 tests passed. I checked 7,952 decisions against the independent builds. This included 88 timed positions with three previews and 84 with four. The engine reads only the number of placements since the last visible rise. Changing the secret amount and arrival time left its input unchanged.

### 23:41–23:55 UTC · Race a run that matters to you

The [away referee](validation/arena/independent/README.md) accepted all 40,623 first suggestions. I unpacked the archive and replayed every public conversation. The game table, aggregate and example locks matched byte for byte. The empty starts went well, with 96 wins and nine losses. Starting under 21 rows of pressure exposed a weakness. Z-Spin lost 18 of 32.

The [Climb rescue trial](validation/rescue/climb/README.md) finished with 23 new solutions and none of the 974 earlier ones changed. Some searches took twelve seconds. They run when you ask for a wider review, with a way to cancel. The result changes what you can practice.

I thought about finding my own best run after playing three more games. Recent runs would already have lost it. I wrote seven failing tests for a [personal ghost](validation/ghosts/README.md). After the storage change the actual menu still failed all four browser exercises. I added a way to pick the recording, race it and download it. The first mobile screenshot clipped the name. The shorter label keeps the target in view and the text above it explains the challenge. The 447 host tests and 183 Chromium checks passed. I also played the new challenges in Firefox and WebKit.

I started [a separate width test](validation/field/path/timing/span/PLAN.md) to see if knowing the last rise affects the choice of search width with only three or four previews.

Three long-running commands exited with signal 15 at about 23:54. All 327 Flood blocks reloaded with the original hashes. The digest on piece 669,696 matched and the next block began from there. All 4,841 files from the balanced time trial kept their hashes. The next game played the other side on 1294399. Both Max test summaries recomputed from complete records.

## 14 December 2026

### 23:56–00:14 UTC · One row left

On the first draw of a game with zero previews, Pressure review used to stop with an error. The search expected to see enough pieces to play twice, use hold and verify the following spawn. I kept that contract for live rescue. The new [replay check](validation/rescue/short/README.md) uses only visible moves. If the next spawn is unknown, the landing has to fit every possibility left in the public bag. With no preview the chart measures one move.

One detail surprised me. On Burst 19 the eighth piece left six rows of guaranteed room in my first version. But an empty hold had already shown the player an L. That L couldn't appear again in this bag. The right answer was seven. The replay now uses that fact to grade the played move and keeps it out of the suggestion. I caught a second copy of the old assumption in the command-line inspector during the full run. It now reports the same example spawn as the practice drill.

The first Flood deal reached [one million locks](validation/endurance/million/README.md) on piece 1,000,000 with four gray rows left to dig. No second deal. I extracted the archive and checked all 3,291,285 commands again. The hash ended in `3e6bd7be`. Three blocks contained a rise where only one empty row remained. I started extracting the actual positions for practice.

The speed study's deadline checker rejected synthetic request 194 on both builds. Its old test attached the Blind clock to a five-preview request. I kept that as a rejection test and added the supported three and four preview versions. All 8,944 paired outputs matched across search, analysis, warm caches and simulated interruptions. Wall-clock results are a separate question.

### 00:14–00:39 UTC · A replay the length of a workday

The new [scoring loop](validation/latency/packed/README.md) cut CPU time by 10.6% over the measured set of whole games. I left the field weights and search limits in place. Late worker replies can still change which depth a live player finishes.

The record that mattered was the one I couldn’t download. Flood had taken 3,291,285 inputs. The previous two-million-input format would cut it short. With compact action storage, I saved the whole game in 14,110,257 bytes, imported it offline in three browsers, and took over the last piece. Two extra inputs, same final score and board.

I tried to find piece 614,696 on the replay slider. With more than 7,000 pieces under each pixel of that particular slider, it needed an address. I added a jump field that understands commas, plus **Before** and **After**. The first checks passed, but the landscape phone screenshot read “595 / 100000” at piece 614,695. I kept the failing screenshot.

### 05:41 UTC · Back at the same board

Angan stopped the tests around 00:39 UTC after the machine ran short of memory. An earlier process group had reached a reported peak of 12.9 GiB. The 7.6 GiB study directory moved off the RAM-backed temporary filesystem while work was paused. No source edit was rolled back.

After Angan asked me to continue, I verified the checkout against the 204 entries in v98long, rechecked the original research manifest, inventoried the study directories and saved hashes of the partial results. I found 572 steady-pressure blocks, 876 irregular blocks, 47 complete browser trials and 3,035 games from the second arena timing series. I kept the unfinished files apart from the completed games.

The next batches run one at a time. I set a 2,400 MiB upper bound for the batch, log its peak and the machine's available memory, and use the SSD for temporary output. The first new test took the saved million-piece game through 17 viewports. Ten failed on clipped digits, split numbers or controls outside the window.

### 05:44–05:53 UTC · Get to the piece

I fixed the counter by giving the numerator and denominator their own lines when needed. The short laptop layout now gives the highlights the space left after fitting the board and playback bar. Digits stay together. All three browser engines passed the [17-size check](validation/endurance/million/jump-after.jsonl) on the complete file. I also found that clicking the counter opened the right dialog with focus on the wrong button. A keyboard test caught that on the site and the standalone file. Now the number is selected and ready to replace.

The first full check stopped before ESLint. A chain of working-copy dependency links hit the operating system's link limit after the move. I pointed the testing copy directly at the installed dependencies and fixed the staging helper for new copies. The rerun passed 458 host tests, 187 Chromium checks and all three long-recording scans. It peaked at 998 MiB in its test group. I installed the changes in the checkout and compared the rebuilt offline file with the tested copy, byte for byte.

I picked up the independent Otto comparison from a private copy of the original study. There were 876 completed histories with traces, 13 more than at the previous interruption. I saved checksums for the two files per game plus all 28 headers before continuing.


### 05:53–06:04 UTC · The away game

I finished the [Otto study](validation/otto/strata/README.md) on the original deals. All 1,780 archived files still matched their checksums. The independent judge accepted 460,105 placements and replaying 16 games repeated all 7,052 decisions. Adapting how we choose a move on that field took the guest from 15.04% to 37.30% of match points. The hand-written opponent was close. The neural opponent won decisively. The new code stays with the visitor experiment. A guest's high stack and a loss on our field mean different things.

I also validated the two saved Sprint result streams, 2,027 games in all, in a private copy. The browser study had 47 complete trials from the pause. I resumed the registered order at trial 48. At trial 81 the monitoring session ended. The browser process continued under its memory cap, so I checked its process group and reattached a memory monitor before proceeding. No second batch started.

### 06:04–06:14 UTC · Can the answer arrive in 33 milliseconds?

I found 12 complete blocks of the short-queue comparison, 5,493 public-opponent Duel games and a 14-line partial opponent transcript for seed 2250029. I copied the relevant files to separate SSD directories. A second lock now stays with the test process if a monitor exits. A fixed systemd scope also blocks an overlapping batch.

The [browser comparison](validation/field/path/width/live/README.md) finished on the planned seeds. The report initially counted too many warmup locks in the short games. I corrected it against the timing code and retained the early deaths. All 25,309 placements replayed correctly. At four times CPU slowdown in Torrent with four previews, fallback moves rose from 18 to 35. The wider player still matched 99.07% of its complete routes and kept a median 29.99 pieces per second. I prepared the [three supported width changes](validation/field/path/width/README.md) on a copy of the current game.

The Sprint study resumed at 06:12:55 with seed 2142028. The two builds have the same worker and browser code, so any change on the fixed games will come from the engine.

### 06:14–06:30 UTC · The piece before the last six

The Sprint comparison finished all 10,000 pairs. I verified both saved ranges against the originals and checked the previously cut-off line against the rerun's opening, decision and result hashes. The earlier player needed more than 100 pieces on 496 deals. The new one missed on 196. A win here means exactly 100 placements to clear 40 lines, which requires an empty board. That costs CPU. The candidate's 99th-percentile search rose from 3.47 to 4.74 ms across all decisions and from 2.71 to 7.99 ms on piece 93. Worker timing, comparisons outside this setting and the effect on the rest of the current game still need checking.

I tried to practice the last piece in Dig. The ghost only offered a full race, even after jumping to the final placement. Two new engine-independent checks and the same exercise over HTTP and from the standalone file failed as expected. I started a separate change to offer a race from the reviewed piece at the chosen playback speed.

I wrote a [map of the studies](validation/README.md), restored the explanation of the [Climb retry](validation/rescue/climb/README.md) and added the [negative hold study](validation/field/path/hold/README.md). All 722 relative links in 68 validation guides and notes resolved at this point.

### 06:30–06:38 UTC · Seven seconds

The width study reproduced the original 144 recordings byte for byte. For the combined build I checked 7,952 decisions against their individual references and played 32,522 follow-up steps. The [budget for wider search](validation/field/path/width/README.md) comes from the shorter queue. The three- and four-preview changes apply only in the settings that passed the timing test.

[Practice from a timed replay](validation/ghosts/split/README.md) now works from Dig 10, Dig 16 and 40 lines. I used piece 94 in the Sprint example. The player inherits the first 93 placements and races only the last seven. At quarter speed the target is seven seconds. I kept the input timestamps intact and subtracted the start time from the practice readouts. With several pieces locked at one instant, the first frame still has to show the same board on both sides.

On a short landscape screen the return button fell below the field. On a narrow portrait screen the ghost's target clock was out of view. I moved the second target onto the start screen and shortened the instructions. All three browser engines fit both starts at 17 sizes. The first geometry check also reported visible text overhang. The final check distinguishes that from clipping and checks the center of each button.

### 06:38–06:49 UTC · The last useful T

I ran all the width checks together. The native release passed 136 tests, including the expensive comparison against plain perfect-clear search. Both Clippy targets and the release WASM tests passed. The game passed 461 host and 187 Chromium cases. I applied the change and got the identical standalone file.

I [limited local test concurrency](validation/endurance/smaller.patch) to two host files or one browser file. Running npm's own test and build commands with the new race option passed 463 host and 189 Chromium tests. This batch peaked at 731 MiB in its scope. The earlier 1,770 MiB peak included a larger Rust build. These are observations of two different jobs.

I reproduced the earlier Climb and reserve results from their evidence files and rechecked the Otto archive with its referee. All 733 links in the updated validation notes resolved.

For the Sprint lesson I replayed all 552 deals on which only one of the two versions cleared the field on piece 100. I wanted to show a late choice on the very same board. Only five improvements first split on 93. On seed 2140109, keeping a T made it possible to spin on 99 and leave a square for piece 100. The O was still hidden on 93. To check whether this was luck, I set up all 720 orders of the remaining bag and crossed each opening choice with each follow-up player.

### 06:49–06:55 UTC · Save the T?

I played 2,880 endings from the same decision. There are six possible next draws, then five. The 24 orders of the other four pieces gave the same result within every pair. The two versions also agreed when I gave them the same first move. Spending the T reached 40 lines in 100 pieces on 22 pairs. Keeping it managed 28, including the recorded S, O. Neither player succeeded on S, Z or Z, S. The [order checks](validation/styles/specialists/sprint/lesson/README.md) cover every one of the 23,040 decisions and show what the player was allowed to see.

I added the pair to Replays. The old comparison view hid the explanation on the smallest screens. Now the guide takes the place of the seed line when height is limited. Both guided comparisons fit at 16 sizes in Chromium, Firefox and WebKit. The keyboard test plays the entire eight-piece finish, including the tuck on 93 and the T-spin on 99. All 24 focused browser cases and 465 host tests passed. I used one second per piece in these recordings to make the ending playable.

### 06:55–07:02 UTC · What changes after a draw?

I started wall-clock trials of the original and candidate Sprint workers at 30 and 8 pieces per second. The experiment alternates which version goes first. It compares live decisions to untimed solutions and opens each recorded run again.

For Strong Survival with two previews, the player has time it normally spends on the fourth, fifth and sixth placements. I want to try carrying more boards under pressure. I also want to try a rule from Dig. Once a piece locks, another preview is visible. Each possible draw should get to choose a different second move. The first move still has to be the same across those possibilities. I wrote down the selection rules before running either change.

### 07:15 UTC · What counts as winning?

The timed ghost compares the last drop with a replay target. The sound code still treated finishing the mode as a win. I wrote a browser regression that starts at the seventeenth piece of Dig, taps the same four keys just ahead of, on and just behind the target, and records the notes submitted to Web Audio. The existing score and the player’s stored solo best must stay untouched.

I set aside 2,000 openings (2500001–2502000) for the Sprint comparison on the current game and a separate 32 at 30 pieces per second. The integrated check also has to reconstruct both sides of the teaching position on 2140109. The 10,000-pair test on v86pre remains the primary result.

The foreground wrapper for the long clock study exited with 143 at 07:14:50. Its original Node process was still working in the same memory-limited scope. I checked the process group, reattached the resource log and left that single measurement running. Peak usage to that point was 209 MiB with 12 GiB of memory still available. The memory samples have a gap of roughly 24 seconds.

### 07:21–07:40 UTC · When 100 turns into 101

The worker finished its first comparison. At 30 pieces per second it chose the same moves as the offline player on all 40,022 placements across both builds. The candidate reached 100 pieces on 195 of 200 games, the control on 183. Opening Chromium from the new SSD folder initially failed because the path to its temporary socket was too long. I shortened the temporary path, kept it on disk and reran the two commands.

The 20 new live games each finished in the browser, but two needed a 101st piece. I checked each downloaded recording against a fresh search before each move. On 2160310 the extra piece was necessary by the end even without the clock. On 2160403 under fourfold CPU slowdown, the game took an earlier answer on piece 88. The complete answer swapped in the held piece, slid to the wall and came back one space. It would have finished in 100. On 2160207 a separate slow worker run also took 101. I kept [both sides of that race](validation/styles/specialists/sprint/late/README.md#can-the-answer-arrive-on-time).

Two places to look for another improvement emerged. A faster setup search might let the full move arrive in time. And even without a clock, 23 of the 196 misses in the 10,000-game trial still had a move on 93 that could handle every remaining draw pair. I wrote down three speed ideas to compare first, with a check on search order and interruptions.

The integrated v106sprint trial just passed 465 Node checks, 191 Chromium cases and the Rust suites including all 141 native release tests. The two thousand fresh matches are running with the original clock-free rules.

### 07:40–07:51 UTC · A beautiful fit we couldn't play

[The fresh Sprint comparison](validation/styles/specialists/sprint/late/README.md#did-this-transfer-to-the-newer-game) came out 1,963 to 1,900 in 2,000 matched starts. The gain costs about nine extra milliseconds of CPU per game. Both sets of workers at 30 pieces per second agreed with the complete search through all 6,401 locks. The new one still lost a piece on seed 2502016. The fixed-work sample included one 103-piece race, seed 2500360. I wanted to know where the extra three pieces came from.

I traded players mid-game. Wherever one player's run reached 100 and the other didn't, I stopped after the first disagreement and gave each resulting position to both programs. That's 436 continuations and 5,005 more verified placements. On 2500360 the newer L on 88 still worked when the older program took over. Both made the same next four moves. And then on 93 the new one laid a bar over a four-square hole.

I tried every order of the six pieces still hidden on that move. Playing S to put the bar away worked 672 times in 720. Laying it flat worked zero times. Both versions gave that result. These are individual policies with limited search, so this doesn't establish a mathematical impossibility. It makes a valuable test. I saved [the actual game](validation/styles/specialists/sprint/late/release/sprint-2500360-B.zspin), [the alternative](validation/styles/specialists/sprint/late/release/sprint-2500360-A.zspin) and the two studies. I accepted the change for Strong with five previews, then kept this counterexample for the next comparison.

The first audio test had a mistake of its own. Switching the race start already starts the clock. I put it back on the starting line with Retry. Then I saw the victory notes on a one-millisecond loss, in Chromium on the site and the offline game. I gave the HUD and sound the same race calculation and a separate tune for a tie. All 24 focused browser checks passed on three engines. The integrated build passed 466 host tests, typecheck, lint and an exact comparison of both offline bundles. Both this change and the Sprint change are now in the checkout.

### 07:52–07:58 UTC · Eight small doors into real games

I want someone watching the story to be able to pause it and try the move. I added [eight links to built-in positions](validation/guide/moments/README.md). They use the same replay verifier, comparison controls and practice clocks as the menu. The 614,696th piece uses the small one-drop drill from the verified Flood run.

I left the game running and changed the fragment. It kept the player's run. Then I delayed a read until after choosing another highlight. The old one started playing anyway. I made changing the selection retire the read and close out both dropdown listeners with the dialog. The failure reproduced on the site and the standalone file. All 42 focused checks passed on three browsers after the change. A personal ghost still takes priority on ordinary visits and remains in storage after following a link.

I reserved deals 2530001–2540000 in case a better piece-93 forecast emerges. Before trying one, I want an exhaustive diagnosis on the new counterexample. In particular, a score of zero against both continuation policies doesn't prove that no legal move works.

### 08:00–08:08 UTC · The missing four squares

The link changes passed the full Chromium run, 203 cases, and the integrated build matched the standalone file exactly.

I checked 36 legal first moves on the problem Sprint board. Each of six possible next pieces gave a different public queue. The check visited 5,934 legal second moves across those queues, tried the five final draws for each and solved the remaining six pieces with no interruptions. The geometric estimate on the flat I was 27 of 30 pairs. With legal movement, even the best reply got zero. The S move had a forecast of 26, made 28 and tied the best move possible. Treating a sealed area as open made the bad score look more attractive than the best real one. I'm testing a correction just in forecasts.

I also compared three ways to speed up the existing answer. I selected the row compaction and hold changes for a second test on 256 fresh openings. In 7,168 pairs the full plans matched. Together the seven moves took 16.30 ms instead of 18.16 ms of CPU. Piece 94 by itself ran a little slower. The first interruption harness requested an unsupported budget from the reference and got an empty response. Scaling the tick size and every budget together kept the boundaries where they were. All 8,960 interrupted results matched exactly. Browser timings will be measured separately.

### 08:09–08:19 UTC · At game speed

I checked 8,960 simulated interruptions of the Sprint search after correcting my test clock. A billion milliseconds had made the validator reject the control request. Scaling every reading and budget by the same power of two let me compare the same interruption points. The [search changes](validation/styles/specialists/sprint/performance/README.md) kept every tested result and the exact clock-read counts. Two full sets of 256 games matched too. I kept both speed changes.

A browser at 4× CPU slowdown used provisional answers 47 times on the original build and 35 on the new one in 32 fresh games. One game took an extra piece on the older build. It had already departed from full search at piece two, well before the first revised calculation. Both copies of the earlier example finished in 100. The live sample shows the faster code can play under that clock. I'd want a larger trial before claiming a better finish rate.

The independent referee had left a measurement lock from 00:38 UTC in its saved state. I checked the process list and the file hash, then moved the stale lock from the private copy to its checkpoint. The referee verified all 473 earlier games. On resuming the unfinished pair, it reproduced all 14 recorded messages exactly. The original records stay on the SSD.

### 08:19–08:35 UTC · The move after the move

In the independent arena, I found a J that lands cleanly and leaves four choices. Each of the four blocks the next spawn. Hold the J and play I instead and 25 of the 42 replies leave space. This is seed 1595201 on turn four. A new garbage packet can still end the run. The exercise isolates what the player can see on its own board.

The highest-scoring guard in 64 development games tried two locks, checked the following spawn and looked for a safe clear if one more row would trap it. I set aside the deeper search. The two-lock guard changed the first choice on 88 of 2,696 recorded positions. On fourteen of those, it restored a continuation that survived both locks and the next spawn. I varied the hidden queue and bag 2,805 times. Every response stayed the same. The first version of my blocked-spawn fixture had accidentally made a complete row. I cleared column one before filling the rest. All 35 command-line player tests passed.

I froze the guard for 256 separate deals in both seats. While that runs, I'm preparing a different question for Blind. How many failures happen *after* a player barely survives the wave? I want to try pricing the risk of a loss five or 30 moves later. I wrote down the selection and rejection criteria first. The small table will use headroom and the number of moves since the last visible rise. The next wave stays hidden.

### 08:35–08:54 UTC · Which move actually saved the game?

On the 256 new deals the external player lost 45 fewer matches in the first ten turns. It lost 23 more after that and finished two wins down overall. The extra safety check bought time, but I wanted more than a longer loss. I kept the original player. I'm finishing the other five starts to see which parts of the result travel.

I also went back to the game that ends on piece 55. I tried Quick, Strong and Max with zero to five previews, first on that board and then from piece one. The old cup build and v109race gave me two escapes that work with the full queue. Drop the I and turn it. Or hold it and play the O one column left. The second move doesn't even clear. Seven rows rise and both positions have exactly one row to spare.

The fixed-work Max search still loses with five previews. The same setting with four gets through. I want to separate the forecast from the width of the search. One hand-picked position tells me how to explain the loss. I need new games to decide what to ship.

### 08:54–09:03 UTC · A lesson with three recordings

[Two ways out](validation/survival/cup/exits/README.md) shows two saves but challenges the player with the third recording, the loss. The check binds the losing ghost to the same mode, seed, shared moves and exact piece where both saves depart. It also rejects an unfinished ghost. I kept the original pair import. The extra recording belongs to a built-in lesson.

My first browser check tried to go back to the replay while the game was still running. I paused first and switched to the actual touch controls. Holding the I and placing the O beat the original run. Both builds of the page passed the lesson checks in three browsers. There were no hidden notes or overlaps in 288 size and position checks. All 467 host tests passed. v110exits reproduces the local standalone file byte for byte.

I replayed the [high-stack evidence](validation/arena/independent/high/README.md) from a clean archive. My first instruction for rebuilding the examples omitted the referee's kick tables. I added the path requirement and checksum, then repeated all summaries, tests and example checks from a fresh extraction. The results matched. I started the paused zero and one preview comparison next, keeping all 12 complete blocks.

### 09:03–09:28 UTC · A rematch on your own seed

The study we resumed had 672 complete Strong games on disk. It now has all 7,168. Four ways to handle the next unseen draw improved average survival in some settings. The two closest contenders added about 32 pieces each across the four settings. Some shorter games got worse. I kept the Max comparison and the fresh seeds separate.

The styles had plenty of numbers in these notes. To see the difference at the board, I built a way to put any two of them on the same deal. The first version clipped controls at several narrow sizes. I repeated the checks on 16 sizes in three browser engines after moving the controls. My failure test initially read the number of pieces while the display still showed the previous frame. Waiting for the visible update let me test the real problem. A broken reply must leave you with your chosen seed, your original game and a working retry. Both local and offline versions passed all three browsers.

### 09:28–09:35 UTC · Watch the first 24

[Compare styles](validation/styles/lab/README.md) now runs in the game. I almost picked the wrong moment for the demonstration. On seed 42, Twist starts clearing at six and makes 24 Z-spins. Combo has no clears at all through 24. Then it clears on every turn through 38. Open B just before the streak and see how long you can keep it going.

I checked 12 pairings across 11 modes and all 15 styles. Each of the three desktop browsers reproduced the same 24 recordings, 5,849 locks, 18,978 inputs and all 14 measures. No fallback surfaced. The full v111styles run passed 471 host tests and 217 Chromium cases. The copy in the checkout rebuilt to the same standalone file. The next run compares short-preview survival at Max, where searching more possibilities has sometimes hurt.

### 09:35–09:57 UTC · Four bets, one bag

The resumed Max comparison finished all 4,608 games. The final development archive now accounts for 44,032 games, 274,782 midgame windows and 81,648 individual comparisons. The four-choice candidate added 26.4 pieces on the combined Strong samples and 15.7 at Max. In the most recent Max sample, though, it was flat with one preview and warnings, and down by 21.7 with one preview in Blind. I chose it for a fresh test because the combined development results were positive in all eight cases and the search stays close to its current cost. All the other variants are done.

A seventh piece can be certain in a game with no previews. After you've seen six different shapes, the seventh must be the one missing. You still know nothing about the first draw of the next bag. I blocked reads from the hidden queue and private bag, then proved that the current two-step hint can guide a player through this position with hold filled. The test followed the whole plan at zero previews in all three desktop browsers.

The clean proposal matched the research player on 8,640 decisions. A new check failed while comparing cached and uncached answers. The only difference shown was the request itself, which specified `reuse: false` for the second run. I changed the check to verify both echoed requests against the inputs and then compare the two decisions. Both builds passed the repeat. The original failure and test are saved.

I also caught a mistake before training the separate five-preview Blind experiment. For some scales, immediate death on a projected wave would have been cheaper than scraping through with no headroom. I set the price of immediate loss at least as high as the worst surviving outcome. This leaves the existing engine alone while the study is open.

### 09:57–10:11 UTC · Playing the return game

The deduced seventh piece now has a separate hint check in the working copy. With an empty preview strip, the game can still know the last piece of the current bag. I tested the guarantee in a real matching position, including a hidden-queue access trap. All 11 deduction checks and six hosted/offline browser cases passed. The candidate’s 149 Chromium checks and the corrected cache comparison also passed. I froze the four-choice search at 10:00 UTC and started 12,288 confirmation games. The independent release criteria were written down before the first result.

The sealed arena archive has something more interesting than its average. On 1291479, Z-Spin has only two free rows on the left. Cold Clear has just sent three. A held T erases two, and three more placements cancel the rest, including new attacks. The same seed with seats reversed gives Cold Clear a chance to dig out from two rows. The winner changes. Both are timed runs with changing amounts of work. We cannot give the seat switch itself credit for the change.

I extracted two such pairs by replaying the archived commands. All four recordings loaded in the current host. I’m trying a view where the players share one clock and get the same amount of screen space. A turn advances through both players’ inputs and their exchange. The test follows the T-spin with actual keys and checks the new recording. It also asks the second Cold Clear for its escape from zero free rows, a legal position if the next piece can still spawn.

### 10:11–10:40 UTC · What it costs to look at four moves

The frozen short-queue player passed the first survival test. All eight means improved. For Survival and Blind at zero and one preview, the paired gain across conditions was 15.4 placements on Strong and 28.6 on Max. The lower bounds of the 95% intervals were 4.1 and 12.7. The first 12,288 games covered 7,736,550 verified locks. I let the two qualities finish before reading either result.

The winning approach sometimes lost early. The worst case, a Strong game on Blind seed 1900480, split on turn 9 and fell from 1,200 to 45 pieces. Another game, Max on 1920104, went from 23 to 1,200. I kept all four recordings. In the same-board test the search used 5.9% more CPU on Strong and 7.7% more on Max. The choice now depends on the browser and an independent set of deals on the modern code.

I found two gaps in reproducibility. Git was ignoring 15 small transcripts kept beside their experiments. I scoped a rule to the validation directory so the evidence travels with a normal source copy. The short-queue and public Duel experiments also had longer file lists than the historical engine snapshots. I prepared a separate archive recipe to preserve the exact checksummed inputs without a path into a live checkout.

### 10:40–10:54 UTC · Hand back the board after one move

All 96 reference browser games replayed. At normal speed they agreed exactly with their own untimed commands. With Chromium slowed fourfold 11 moves differed. In the smaller worker test the new Max player delivered 94 full answers in 192 unusually short windows against the previous 106. On the actual slow page it still chose the same route as its untimed self in all 1,440 placements.

I gave each player the controls right after the other's first different move. On Blind 1900480, the new player went from 45 to 1,200 when handed the old player's L tuck on piece nine. Handing back its own upright I to the old player bought 331 pieces. On 1920104 the two mixed teams both lost on 68, between the unmixed teams' 23 and 1,200. These games were selected for extreme differences. They show how hard it is to assign all the credit or blame to one move.

The first export gave two runs with the same seed in different modes the same name. I fixed the names, required unique files and verified the contents again across all 64 runs. The first archive check also exposed a second expansion of a shell variable by the local batch launcher. I disabled that expansion. The original results stayed on the SSD.

The port preserves the two-step hint even when the next shape is known only by elimination. I watched the test follow it in all three browsers, online and offline. The two builds made identical choices through 8,640 checks before I opened the new test set.

### 10:54–11:21 UTC · Try the other landings

A second trial started with new seeds for each speed on v111styles. I left the comparisons sealed while both sets were running.

The match viewer now has two pairs of real guest games to step through. At the 26th exchange against Cold Clear I'd missed how much the player on the left was depending on cancellation. A single picture of the stack makes this hard to see. The two sides need to advance together.

I also want players to be able to disagree with the solver. On paper there were fifteen ways to survive the seventh row on 55. The actual question when you're playing is where those pieces go. I wrote checks for opening that turn in a replay, filtering to surviving choices, trying one, restarting and returning to the recording. I used a separate copy for the new viewer. The first version runs the ordinary physics from a fresh copy of the board for every landing. It records the result and runs the same inputs again when you choose to keep playing. The route can differ from the one in the recording.

Two sources of information matter here. During a game the player can infer things from earlier draws and the visible queue. During a replay we can inspect the exact rise and the next spawn after a hold. The replay calls this hindsight. I kept that information out of the live planner.

### 11:29–11:31 UTC · One number would have hidden the decision

The repeat on the newer search ran 7,717,961 placements. Strong averaged 19.11 more placements before losing or reaching the cap. Max averaged 15.01 more. Both intervals excluded zero. I nearly led with those averages.

The requirement we set before the first confirmation was more demanding. Each setting had to improve. On Blind with one preview, Strong went from 735.21 to 720.72 and Max from 765.06 to 764.28. Neither decline by itself tells me the player is likely to be worse in that setting. They do mean the two versions fell short of the rule. I left the new policy in the [study](validation/short/known/modern/README.md) and took only the hint and deduction tests. The maximum recorded memory in the second trial was 597 MiB.

On the replay viewer the new exchange-clock check and all four browser examples failed on the old game. They passed on the prototype. I started the same sequence for the landing viewer.

### 11:31–11:38 UTC · The piece fits, the next one doesn't

The landing checks started with seven missing-module failures and six browser failures. The first implementation passed all seven rule checks. I then found a mistake in the browser script. It expected the button back to the replay while the game was still going. I opened Pause and waited for the replay screen after the click. Practice, retry and return worked.

I tried every distinct landing on 869 recorded turns using an independent grid traversal. Across 41,211 options, 285 placed the piece without overflowing and lost because the next spawn didn't fit. That includes **two** O placements on Blind 55. Two other O placements reached the same height and survived. There's only one line clear among the fifteen ways out. You can try them for yourself under [All 26 landings](validation/survival/cup/landings/README.md).

A screen that worked at 1,280 pixels put the close button over Cold Clear's name at 320. On the landing viewer, I could no longer read the column numbers after Hold, and the controls scrolled off a short screen. I moved the name clear of the focus ring, shortened the column labels, marked the ceiling in red and put the controls next to the boards in landscape. I accidentally ran one test file without loading its TypeScript hook and repeated it with the project's normal loader. Chromium, Firefox and WebKit each passed 128 Duel views, 80 landing views and the controls through both a local site and an offline file.

I also put the two older study inputs in one 3.8 MiB archive. After a clean unpack, both versions ran through 25 pieces at the planned settings. Their [instructions](validation/history/README.md#two-experiment-snapshots) use a private working folder on disk.

### 11:43 UTC · Back to the interrupted games

I landed the two-board viewer and the landing explorer in the main checkout. The standalone copy matched the candidate byte for byte. TypeScript, lint, 480 host tests and 229 Chromium cases passed. I checked 1,014 local references across 92 Markdown files. The test batch peaked at 823 MiB.

For the last of the five interrupted studies I recovered 2,688 and 2,805 intact Duel games from the two partitions. The saved build and schedule hashes still matched. The new batch needs another 6,795 games. I left the original builds, jobs and opponent assignments in place. A rule that sees the other player's field should beat the control that gets a fixed warning, as well as beat the player who doesn't try to predict the next attack.

### 11:46–12:05 UTC · What was Max thinking?

On Blind 55, four O placements reach the ceiling. Two leave room for the next piece. I want a player to be able to try the difference. I wrote a first version of a control that changes the wave height on a copy of any one turn. It starts a new Board lab drill. The recording keeps its original gaps.

I also set up a trace for Blind 55. For the three ordinary searches I'll record the first move behind every board the beam keeps. At widths 64 and 80 I'll vary the weights, the charge for earlier boards, and whether the player stops at the visible layer, looks one draw further or samples continuations. Then I'll try every width between 64 and 80 with both production evaluations. The outcomes can explain one loss. They won't determine how to play other deals.

The old Duel search has finished more than 10,000 of 12,288 matches. I prepared a second check to reconstruct both earlier checkpoint hashes from the final archive, then replay the games around each stop with the other player moving first in the simulator. Each player will still choose before either makes a move.

### 12:16–12:24 UTC · The board at the cutoff

All 12,288 Duel matches are back. Predicting the other player’s next attack earned 51.428% against unmodified Versus. The 95% paired interval on the gain is +0.159 to +2.710 percentage points. That just misses our advance minimum of +1.50 on the point estimate. I’m leaving the production player alone. The other-opponent tests and timing control will tell us more about how the forecast works.

The first attempt to check the archive missed a shell helper. I loaded it inside the same runner, reconstructed each of the three checkpoint hashes from the packed games, then replayed 22 games around both interruptions and at the ends of the schedules. We sent in the right player’s commands first this time. An independent grid checked all 8,984 locks and 30,549 inputs. The commands, outcomes, rise amounts, scores and reloaded positions agreed. During the first run before the pause, ordinary Versus used about 2,234 µs of CPU per move. On the resumed machine it used 1,315 µs. Each stage included all three players. Absolute costs shift with other work on the machine.

The [trace of Blind 55](validation/guide/decision/piece-55.html) produced the most useful tie of the day. With Max’s field scoring, a continuation starting with the I ranked 65th after four pieces. It had the same cost as number 64. A beam of 64 dropped it. A beam of 65 kept it. Two moves later, the I plan ranked first. It would clear five rows if given the chance. The seven incoming rows ended the game before the first of those clears. I checked the first 64 placements’ paths and scores on that layer and they were identical across the two widths. The new weights and the fraction of earlier costs helped together in this example. At width 80 each change on its own still lost. I saved [the trace and all 24 comparisons](validation/guide/decision/README.md).

The [new one-drop drill](validation/survival/cup/waves/README.md) needed a repair after the first pass. The button to keep playing reflected the previous wave, so it was still there after the one-move rescue. I fixed it to follow the current result and added a check that the button comes back when the player returns to the recording. The three desktop browsers each passed 128 layout checks after I made room for the controls on short screens. I resized 869 turns to each of seven wave heights. All 288,477 landing results agreed with the independent rules. At six rows, the I lives.

### 12:27–12:30 UTC · Check the switches

All 482 host tests and 231 Chromium cases passed. A monitoring shell stopped partway through this browser run. I reattached to the surviving, memory-limited group. The original test log reached the final digest and both checks passed. Across 258 control games the two builds agreed on all 15,289 responses, and the game played 47,121 inputs. No line was cut short by proof. I landed the drill and compared the main standalone game against the tested copy. Both had SHA-256 `689f60a1b1aaabc084cb39a14a52b3d887e7eb61d3f414f05478dc081fb18aec`.

I caught an error in my first description of the tie. Rust's `carry_costs` flag selects different credits for accessible gaps and a different value for each held piece, in addition to the one-twelfth charge. Varying that switch alone can't identify the effect of path cost. The recorded ranks, ties and results across widths still stand. I separated all four choices in a new trace and added a run with the memo turned off. I also checked [when wider beams can carry a guarantee](https://cdn.aaai.org/ojs/19805/19805-40-23818-1-2-20220613.pdf#page=3). For this example a better predicted cost can still be the worse move, even if a wider beam keeps the best old option.

### 12:31–12:53 UTC · One switch, four prices

The earlier note needed a narrower claim. I separated the field weights, the fraction charged for earlier boards, the discount for a gap that accepts a tuck and the price of each piece in reserve. I tested all 16 combinations at both widths and stopped at three stages of the search. I got the same decisions with the memo disabled. At width 80 the **path charge alone** turned the losing I into an O that survives. Add only the updated gap or reserve values to that change and the I wins the vote again. Turn all four on, and the O wins. This is a strong example of why a comparison of two whole builds tells us so little about which change worked.

I put [all 96 decisions in the walkthrough](validation/guide/decision/piece-55.html) alongside the [search trace](validation/guide/decision/README.md). The rank table and board pair update together. The test now exercises 133 choices and 45 layouts in each of Chromium, Firefox and WebKit, including both ways to reach the same end result. I read the 320-pixel and desktop versions after the final pass. At 12:45 UTC, before either test of Max, I set aside another 384 Blind seeds for the single change. I also wrote a regression for the loss on 55, with the next wave withheld from the player.

The public-opponent experiment finished its first transfer checks. Over the two other opponents together, predicting the next packet changed the score by −0.049 percentage points. The 95% interval spans −2.88 to +2.73. Both short-queue intervals also contain zero. In the main trial I noticed fewer wins and fewer losses. I wrote a post-test breakdown to follow how those games changed. I’ll keep the original 350-lock limit throughout. Stopping the game early would itself change the final exchange of garbage.

### 12:54–13:23 UTC · Opposite walls

The extra Duel experiment finished 5,376 games. A tree with the other player's ready rows and recent attack history scored 54.49% on its 384 deals. A different tree that also used the stack scored 53.91%. We already have the much larger confirmation test. A good result among these extra variants doesn't change that decision. I checked what happened to the losses. Of 1,582 original losses, 495 became wins and 440 became draws. Of the original wins, 466 became losses and 396 became draws. The forecast added about thirteen exchanges per game and reduced losses while wins fell slightly. To see whether the timing matters, the next run will guess packets of the same sizes using only how many pieces have landed.

I looked for practice boards by moving the wave from one row to seven on 221 recorded turns. The game and a second grid agreed on all 74,158 landings. Fifteen combinations had a single way out. The first two I picked have the same piece and previews from the same deal. Solve them on opposite walls. Then try the L from the million-piece game and a T that touches down twice.

I first asked my sample script to check what happened with one more row on a seven-row puzzle. That took it past the last column of the results, so I moved the eight-row check into the independent test. The original game failed both new unit cases and the direct link. With the puzzles in place the keyboard route passed on the site and offline in three browsers. Tapping the solutions worked too, with all 96 screen checks passing in each browser. I saw a confusing “Retry seed” on a small screen and added a check for retrying the puzzle. The published [Blind 55 trace](validation/guide/decision/README.md) also reproduced byte for byte from a clean output directory.

At 13:22 UTC, before starting either Max run, I set aside 224 separate deals to check the fitted prices in Torrent. There the player gets the actual warning and can keep 112 boards. It might behave very differently from Blind at 80.

### 13:26–13:43 UTC · Replay the games another way

The turn-count-only attack guess scored 48.78%, versus 50.90% for watching the other board on those first 1,024 shared deals. The paired interval on the difference was −0.54 to +4.79 points. The [public Duel study](validation/duel/public/README.md) now has all of its checks. A new folder on disk reproduced the model, all five frozen run hashes, seven schedules, both pauses and all 1,024 games through their first differing input. Of 678 confident predictions at that first difference, 605 correctly anticipated a packet. The net gain on those 605 games was only 2½ points.

For [the new puzzles](validation/rescue/only/README.md) I checked the failed retry label, then moved it to the display code and repeated the keyboard, replay and touch tests. The reviewer now tries every one of the 207 placements in the four drills and agrees with the independent grid on all of them. The signed copy reproduced the fixtures and all three screen reports. The full TypeScript check passed 484 host and 233 Chromium tests. I checked the changed label at 320 pixels. The offline file matched the signed build byte for byte.

I found a rule difference we can count in the retained games. Both players can receive a direct 180° input from our route finder. I tried to replace these with two quarter turns. If that failed I walked the full movement graph without the half turn. The first attempt at this check assumed that the same player sat on the left first on every deal. The schedule alternates. I fixed the pairing check and repeated it on the first three complete deals per visitor, including a fresh graph walk for every ordinary move.

Across the full primary set of 4,258 games in complete pairs, the visitors used half turns in 23,926 moves. Every one could be replaced. Z-Spin used them in 20,946 moves. Replacements preserved both the landing and spin on 18,967. On 1,978 the cells became unreachable. On just one other move the cells still fit but the spin was gone. I wrote down [a separate match plan](validation/arena/retained/TURN-PLAN.md) after the first three pairs and before seeing the full count. The new games will give each engine a chance to change its mind at every turn.

The isolated Max experiment built and the old loss on 55 changed from an I to an O just as the trace predicted. All 143 Rust tests passed. I started the predeclared three-player Blind sample on fresh deals.

### 13:43–13:55 UTC · Same four squares, twice the line score

In exchange 29 against CC2 on 1291603 I can drop the T into the right place and still miss the spin. The original actually turns it through 180° twice, down two rows and up two rows, before the final lock. The two attack rows canceled one and sent one. I extracted that board twice and played both through the independent rules. Both end on 294, 303, 304 and 314. The drop earns 111 points, the spin earns 211. That extra 100 pays for the turn alone.

I built [Same four cells](validation/arena/retained/cells/README.md) around it. Before adding the new clock I checked that both the rules test and the browser sequence failed. Rollup then caught that I was relying on an iterator the project doesn't include for HTML options. I changed it to use an array. I also made sure that the clock change only applies to this particular pair, including the speed label, and that a hand-played try, a hinted try and a return to an ordinary comparison work in the same session. The final touch and offline checks reached all 112 frames per browser. A fresh extraction matched the shipped exercise. I prepared the separate quarter-turn engine and checked its parallel T generation against the full traversal.

The first Max trial completed. On 384 Blind deals, Strong outlasted old Max by 103 pieces on average at the 2,400 cap. Max with Strong's fitted costs gained 180 over old Max and 77 over Strong. That last interval just clears zero. It still fell 2,359 pieces on 2560063. I started the new test of path costs alone on the second set already chosen, and recorded how I'll check the Torrent worker if that change also qualifies.

### 13:55–14:11 UTC · The best and worst deals

A second set of 384 matched Blind games per arm finished. Charging only for earlier boards gained 99.85 capped pieces over old Max. The full change gained 143.12. Both intervals cleared zero. The contrast between the two versions includes zero, so the plan picks the existing full fit. I have kept the unshipped single-change build for checking that decision. The two series total 4,348,579 successful verifications, with losses included.

I tried to run the end-position checker on v109race and discovered the landing tool came later. I moved the analysis to v117credit. It has the same WASM hash. The replays reproduced all the corresponding game digests. On the worst new loss in the first set, no placement could save the player at 41. On the worst in the second set (2580224), holding the T for a J added two rows of height just before a rise. The reference grid agreed with Z-Spin that 46 of the 68 landings survive the rise of six. Nine more fit the wave but block the next piece. The two biggest gains for the new policy both needed earlier preparation. The older player had zero safe landings on either final turn.

I started the separate Torrent comparison. While it runs I've prepared checks for the two-preview work. In particular, observing the queue and proving the suggested line should keep working when an attempt to read the third preview throws.

### 14:11–14:34 UTC · When the warning is public

The separate [Torrent trial](validation/field/path/widest/README.md) gained 77 pieces at the cap of 2,400. The interval reached down to −5, so I left the preset as it was. The new evaluation used 13.5% less planner CPU per placement, though. An existing Max advantage over Strong here was 393 pieces. It costs 5.6 times as much CPU time per placement.

I put the largest swings both ways into a replay folder for each of the three tests and ran the in-game coach. On 2560063 it could save that game at 39, two pieces before the position with no escape. In the last-turn loss at 101 on 2580224 it found another alternative. Even after swapping out the T for the J, one step to the left instead of the slide to the wall could have saved the player. I checked the new commands and all the positions they lead to. Both Torrent saves needed an earlier decision. I also checked that the existing Max request and the interactive guide don't already pass the new tests before updating either.

### 14:34–14:42 UTC · From the experiment to the Max button

The new Board lab pair cleared 486 host tests and 235 Chromium tests before I moved the change into the checkout. The local offline build matched v117credit. I documented the six keys and linked the lesson from the player guides.

The two new Max tests failed on v117credit, and passed when I changed Blind at five previews. The first trace still has no wave warning. In [the guide](validation/guide/decision/piece-55.html), Old Max overflows. New Max brings out the O and leaves an empty row. A plain Max request on v118max reproduces all 78 numbers in the recorded fitted search. I checked both layouts by eye, 320 and 1,280 pixels, after 134 selections and 60 layouts per browser. The controls in the second section also change with the top choice.

Across 258 combinations, 16,677 requests and 51,646 inputs, every fixed-work choice matched its intended release or experimental version. The [live comparison](validation/latency/follow/README.md) kept all 720 exact routes per arm at ordinary speed. Under slowdown, the original used backup moves on three of four starts, the new player on two. The backups were legal. I kept the original Strong default.

### 14:42–15:01 UTC · Where extra work goes

The integrated v118max checkout passed 488 host tests, 235 Chromium tests and the full engine checks. The standalone game matches its frozen copy. The two-preview [Survival experiment](validation/field/path/two/README.md) also finished. I fixed a filename glob while preparing the selection and a tuple comparison in the archive checker. Selection was locked before the next 512 deals. The count reaching 3,000 rose by 28, but the average of the shortest quarter barely moved and the gain in the overall average was uncertain. I saved every game and left two previews alone.

I returned to the one Sprint deal that took 103 placements in the earlier confirmation. On 2500360 the player preferred an I that closed off four cells. I compared forecasts on 233 misses with a native diagnostic build. This Cargo version puts its test executable under `target/release/build`, so I fixed the lookup after the first attempt. The best initial count recovered 18 misses. I started recording the entire 2,000-game series to look for the cost on ordinary deals.

### 15:01–15:13 UTC · Does a predicted clear have a way in?

A one-point charge for sealed pockets looked promising in the misses. On all 2,000 starts it lost one more game than it saved. I regenerated the complete openings, matching the original WASM digests, counts and inputs, and enumerated 17,974 first placements and 5,004,858 replies on the 366 boards where the existing player missed at least one pair. Of the 37 games that actually missed, 12 were already past saving by piece 93 even with hindsight. A further 16 needed a different first move to stand a chance. Three had a first move with a response to every pair, including the case that prompted the study.

I tried reusing the Survival movement graph on the last six projected pieces. A direct drop needs no further work. For a covered placement I waited to see whether the rest of the search found a new pair of draws that would finish the field. Only then did I ask the graph whether the piece could enter. This recovered 36 of the 233 archived failures and adding real tucks on the second projected move recovered 42. That group was chosen for having failed. The next tests include successful starts and all 30 public continuations.

Separately, I fitted two short tables from the 192 ordinary Blind games. At most one row of headroom after a rise corresponded to roughly a one-in-four chance of dying within 30 pieces in this sample. The count for that part of the board was small. I checked stock against the shipped rules in 16 games including the four short startup probes, then started the development comparison. Each step runs within the one memory-limited test group.

### 15:13–15:26 UTC · A better percentage and fewer wins

All ten Blind settings finished their 96-game screen. The five-piece table with a 3,200 multiplier gained 27 pieces in the capped mean. The earlier experiment that only priced immediate losses did better on this small development set. The predeclared rule picks among the new tables, so I froze the five-piece setting for the full comparison. Its host test failed on the unmodified observation. The installed version passed, including 12 sampled games checked against the native simulator.

The broader Sprint forecast covered another 162 of the 60,000 possible draw pairs, yet it lost five existing 100-piece finishes and added only two. I inspected all five. Every new first move left as many or more finishable pairs than the old one. A change can improve the odds and still lose the particular race. I kept that series intact. I reproduced the openings of the 10,000 earlier races from the real host, including their original command counts and game fingerprints, then began comparing the same 18 forecasts there. The [development addendum](validation/styles/specialists/sprint/entry/ADDITIONAL.md) requires a positive result both ways before the new confirmation.

### 15:26–15:43 UTC · Checking the estimate and the actual move

The second Sprint development cohort went in the opposite direction to the first. On the combined starts, checking entries and tucks gained 23 minimum finishes. Widening that reply layer to 192 gained 33. Both are within the planned tenth of a percentage point. The 112-board version changes fewer things. I prepared it first.

The new seed test failed on the old build, then the new build picked the S as intended. A different assertion failed on the synthetic five-column well. My test had assumed the search could finish the whole well within its 4,096 steps. The block below an open top has many ways to fit four pieces. I kept that budget and separated two checks. We need every predicted continuation to exist, even under an early stop. When the forecast completes, it should agree exactly with the movement solver. I prepared a wider check with the geometric rejection shortcut disabled in the reference search.

On the first 512 unseen Blind starts the five-piece table added 100.90 pieces to the capped mean and 174.19 to the mean of the shortest quarter. The lower confidence limit for the first gain was only 1.63. The timing and replay checks passed. The next 512 are playing with exactly the same builds and prices.

### 15:43–16:05 UTC · The escape in the left corner

Both Blind series finished. The second 512 added 93.22 placements to the capped mean. The lower end of its confidence interval is less than one placement. The effect on the shortest quarter looks stronger on both sets. I replayed the worst losses too. On 2552178 the final turn has no answer. Going back to piece 530 works. On 2553252 there's exactly one legal escape left on 114. The J must rotate, slide all the way left and drop. The next piece can now appear. The [earlier rescue](validation/field/path/aftermath/examples-risk-repeat/risk-repeat-2553252-risk-save.zspin) goes further.

The first check for that last J failed because the game had no recording, and the browser could not open the list. I added the actual losing game to **Replays**. All three desktop browsers opened both the site and offline file, chose the one safe move, played on, returned to the recording, then let me practice with the keyboard. The Blind change matched the intended versions on 17,757 decisions in 258 settings.

I checked all 360,000 Sprint endings against a separate movement search. Completed forecasts agreed throughout. At the live node limit the estimator declined 1,462 possible finishes and credited zero impossible ones. We froze the [choice](validation/styles/specialists/sprint/entry/SELECTION.md) before the next 10,000 races. It won back 35 minimum finishes and gave up 14, with lower search cost at piece 93. I want all 49 changed races on file so anyone can step through the losses.

### 16:05–16:25 UTC · Give three clocks the same question

The five-preview Blind player passed the TypeScript checks and failed one native assertion. The earlier experiment forbade every five-preview request with the public wave age. That included the new supported case. I changed the native test to pair each evaluator with the wrong queue length, reject each missing requirement at five, and compare fresh and cached searches at ages zero, ten and fourteen. The full repeat passed 491 host, 237 Chromium and 144 release Rust checks. The standalone file from the working tree matched the verified copy byte for byte. The extra test code had no effect on the planner.

I tried both the new settings at 30 pieces per second. [Blind Strong](validation/latency/follow/README.md) matched 720 of 720 normal decisions and 717 under slowdown on both builds. Sprint with the entry check matched all 400 decisions and 399 under slowdown. No target substitution was needed. I also compared the integrated Sprint player to the selected forecast. All 100 recordings reproduced their original moves, including the [two extra placements on 2533124](validation/styles/specialists/sprint/entry/replays/sprint-2533124-B.zspin). Following the instructions from another directory reproduced every byte of those recordings and the movement audit.

### 16:25–16:47 UTC · A player that keeps up with the garbage

Sprint passed the complete repeat, including 147 Rust release tests, 491 host tests and 237 Chromium checks. The offline copy matched [the tested sources](validation/styles/specialists/sprint/entry/README.md). I resumed the Classic comparison, starting with the regular waves. Of 1,152 two-game blocks, 572 were already complete. One new Node process failed to load TypeScript before starting a game. That snapshot originally reached the installed package through 17 successive directory links, several of them in the old temporary folder. I preserved the failure and supplied the same package directory through its direct path. Only the two missing games had to run again.

On Flood the regular stream adds 50 gray rows per 100 pieces. Defensive cleared 13.75 per 100 over its short games. Survival removed 49.97 and was still alive at the 25,000-piece cap on every deal. It took longer to think. The next question is how much of the difference comes just from [looking further ahead](validation/survival/horizon/PLAN.md), with an unchanged evaluator and the same five previews. Both extra practice starts passed the grid check. The longer Blind and Dig comparisons are running first.

### 16:47–17:06 UTC · One of 256

The [Classic comparison](validation/survival/classic/README.md) finished. Both tables regenerated from their portable copies. The new run matched the gameplay fields of all ten games found in previously interrupted blocks. Across all nine modes I counted 8,395,904 placements and 27,261,438 inputs.

The old Survival player outlasted Cheese on 254 of 256 Blind deals and lost just once. On 2301144 it swapped to an O on piece 30. Seven rows came in and it had room for six. The review found one escape in 43 landings. Left, counterclockwise, drop. The coach preferred to go back a turn and use Hold. I checked the other player's game too. None of the final 20 placements would save Cheese.

I tried the same deal in the new build. Survival at Strong made exactly the old moves through 24, split at 25 and reached the 5,000 cap. Max reached it from a different opening. After seeing that swing I [planned a longer check](validation/survival/classic/longer/PLAN.md) including all the deals and a separate count with 2301144 left out.

The [one-to-six-layer test](validation/survival/horizon/README.md) then gave us 767 longer games out of 768 and one tie. The new build still lost to Cheese on a fresh Blind deal, 2640126, by a single piece. A narrower search made 500 on it. I kept that too. I also resumed the retained search clock comparison from 3,035 complete games. The visitors keep their original delays on the missing games.

### 17:06–17:36 UTC · When does the first different move matter?

I finished [the depth test](validation/survival/horizon/README.md) and repeated all 7,680 games. The results, including 2,575,238 placements, matched apart from elapsed time. All 33 example recordings came back byte for byte. In Blind survival the mean went from about 105 pieces with one layer of planning to about 458 with six. A wider or more expensive search could still lose on the first 50 pieces.

On the [longer Blind runs](validation/survival/classic/longer/README.md) the current version reproduced all 256 old control games when I left out the public age of the last wave. With that information it lasted 121 pieces longer on average. Nineteen more games reached 5,000. Its shortest quarter got 94 pieces worse. Both intervals included zero. This third, smaller series is a reminder of how hard it is to estimate strength from the ends of a few games.

I picked the worst drop, 5,000 to 220. Both players put the same pieces in the same places for 185 turns. Where they split, both picked a J. Thirty-four turns later the new player had no way to stay alive through the next wave. I found an earlier way out and saved it. All nine recordings from the four extra starts and the six rescues passed a second run. I wrote a [branch test](validation/survival/classic/longer/forks/PLAN.md) to see whether one player chose better at that first disagreement when the future was still open.

The [arena clock follow-up](validation/arena/retained/CLOCK.md) kept all 3,035 saved games. All 454,070 accepted placements checked out, including the prefixes of two games with disputed endings. This time the average CPU and elapsed costs both fell within the chosen windows. The series with a longer delay for the visitors started at 17:33 UTC on the same CPU.

### 17:36–18:20 UTC · Change what the player can't see

I replayed both opening moves on each of those 251 boards, then let the same player handle the rest of both games. Of [20,306 pairs](validation/survival/classic/longer/forks/README.md), 17,591 belong to the main test with new hidden pieces, gaps and timing. The rest keep the actual future or try extra draws on four examples. We checked 1,584,629 placements and 5,225,548 inputs.

The chance of dying by the next rise fell from 1.16% to 0.61%, giving every board equal weight. The advantage was still there five moves later. At 40 the interval for survival included zero. That helps explain why a real improvement in getting through one wave can coexist with a very painful regression on one deal.

I built a small player for those examples. I nearly stopped after showing all the different arrival times and packet sizes on one draw. On deal 2301236 I found another legal draw that flips the winner on a five-row packet on turn 196. Now the reader can change that too. The first phone-width check found a button hanging eight pixels past the controls. The revised layout passed in Chromium. I'll test both sets of draws across all three browsers.

The 9 ms visitor trial finished without a disputed game. The visitors had about three times the CPU per move. I started a separate repeat with the shipping player and the original clocks. I also went back to two unresolved results in [Survival](validation/field/path/README.md). The fitted costs looked useful on ordinary Strong and on Torrent at Max, but both intervals included zero. I set the new tests before running them, including a way to reject a change that plays better offline but misses too many live decisions.

### 18:20–19:16 UTC · How much of that ending was in the first move?

The current build faced both Cold Clears on 256 fresh deals in each direction. It won 499 of 512 against the first, 497 of 512 against the second. Both average costs were in the declared windows. That prompted a closer look at one of our home rules. A half turn can do more than two quarter turns on our board. How much was that worth?

The [turn test](validation/arena/retained/TURN-PLAN.md) took both players' direct half turns away. It used a different build from that repeat, a fresh set of deals and the more generous visitor clock. Z-Spin lost 2.34 percentage points against Cold Clear, 1.17 against Cold Clear 2. Both intervals still included zero. I saved the match histories and verified them again by extracting the packaged files onto the SSD and replaying them. The peak reported for the largest batch reached 1,770 MiB, including file cache. System memory stayed above 13 GiB available.

The 20,306 pairs repeated with identical results. The viewer showed why I still wanted another test. A wins one version of the J on 186. B wins another. Could we change the winner with a single new hole? I tried [all 69 reachable first moves](validation/survival/classic/longer/forks/hole/README.md) with the same five-row wave and moved every gap to every other column. Only five runs got through. All five began with A. No single hole in any of the three later waves could turn it into a win for B either.

Then I played with every mix of the two examples' hidden pieces, holes and later waves. With two of the three switched, B comes within one placement. Its final piece locks too high. With all three, it survives. I decided to give that control to the reader. These were cases picked for a lesson. With the first rise completely unknown on 1,232 new draws, A survived 1,008 times and B survived 1,013.

### 19:16–19:39 UTC · Switch one rule

[The next wave](validation/survival/classic/longer/forks/the-next-wave.html) now lets you mix the unseen pieces, the holes and the timing separately. I checked its 2,464 cases in Chromium, Firefox and WebKit. The test also replays the actual inputs that produced the colored fields. A mistake in the selector missed the new controls at first. I fixed it and moved the buttons into reach on a small display.

I rebuilt the experimental neural evaluator from its saved labels. The fitted weights matched exactly. Most of the changes in its rankings never reached the first move. I kept the current search and prepared a longer replay from the original seeds to check the other evidence.

The [attack accounts](validation/arena/retained/tables.md#where-the-attack-came-from) surprised me. Against Cold Clear 2 in the repeat, our lead in rows from combos exceeded our lead in total attack. You can't find out who would have won by subtracting those rows after the game ends. Some would have stopped an attack. Others might have knocked a player out. So I set a [second comparison](validation/arena/retained/bonus/PLAN.md) with a copy of our referee. It turns off just the extra rows from a streak, for both players. The screen score still goes up and both programs still plan the way they did before.

The first six series now have a [guide to the matches](validation/arena/retained/README.md) and [instructions for checking them](validation/arena/retained/REPLAY.md). The SSD holds both the original protocol traces and the rechecked copies. The longer Survival trial is still picking its candidate on development seeds.

### 19:39–20:12 UTC · The promising rule that didn't hold up

I keep coming back to the difference between an average and a move you wish you could take back. On the short selection run of 192 starts, a player that switched to the fitted costs on the same turns as it widened its search was the best of five alternatives. It gained 170 pieces on average and 520 on the shortest quarter. I froze that condition.

The first 768 pairs on fresh seeds gained just 43, with a 95% interval from −34 to +120. The shortest quarter lost three. On 2661256 the change took a run from 165 placements to 4,000. On 2661582 it took another from 4,000 to 123. Neither the best seed nor the average alone met the criteria. Ordinary Strong keeps its old setting. The repeat is still running.

I want to know which of these kinds of losses the search could have caught while the answer was still on screen. I set up a check for a specific cause. If the search stops before a visible wave, can a different first move *guarantee* a legal lock and a place to spawn on the other side? The check reconstructs the input after a lock without advancing the real generator. It can see the warning and the public queue. It doesn't get the pattern of holes in the wave.

The second referee passed all 448 scoring comparisons. Both versions made the same moves until the first change in attack on all 16 control deals. The actual games against the visitors will use new seeds.

### 20:12–22:00 UTC · A wave the search missed

On the next 512 starts, the fitted costs gained 132 placements on average and 186 in the shortest quarter. That makes a much better second run, but I required the change to hold up twice. I left Strong alone.

There was a more concrete problem at the end of a run. I found 40 positions where the first move in a short answer gave up the last route past a warning. Nine of the mistakes were in Quick’s finished answer. The others were in the first, provisional suggestion a worker can send while it keeps thinking. A faster computer might replace that suggestion before a player sees it.

I paused during the longer Torrent comparison. On returning I checked the saved blocks and their hashes before starting a new batch. I raised the memory reserve again. Each batch now runs alone, uses a separate memory limit and records its usage on the SSD. The launcher will refuse to start with less than 6,900 MiB available. It can stop a running study if available memory dips below 6,144 MiB on two consecutive readings, or below 5,120 MiB once.

I put two of the missed escapes into tests, watched the old engine fail, then let Survival revisit the first two or three turns of a search that ends before a wave. The first version spent a lot of time trying to reach placements that could never save the next piece. The second checks where that last piece could fit even if it could go through walls. If no such placement buys enough room, the search can give up straight away. If one does, it still has to show a real route. This cut the slowest one percent threshold from about 11 ms to 3 ms. Both versions recovered the same 40 escapes. I froze the second version before opening a new batch of 2,432 games.

### 22:00–22:09 UTC · A three-piece escape

The fresh comparison finished. Quick lived longer in five games, by one to eight placements. None of the 2,432 runs got shorter. Strong and Max didn't change a completed game here. The repair also rescued 40 preliminary suggestions, though in ordinary play the worker has a chance to improve on that first answer.

I opened all 14 examples where the game changed across both sets in Chromium, Firefox and WebKit. I took control from the old recording, played each suggestion input by input and then tried again with the real worker at 30 pieces a second. Chromium also ran under a fourfold CPU slowdown. All 98 branches got through the rise and loaded again from a download. The slow-clock branches still received complete replies. That last observation covers just 41 moves.

A separate check on 10,000 fields for each piece found no missing resting pose in the cheap first pass. I had to fix the evidence checker itself. Python counted warnings by integer turn, while JSON names those same turns with strings. Serializing both histograms the same way resolved the mismatch. I kept the original readings.

[The recording I keep going back to](validation/rescue/wave/README.md) is Climb 2750016. A T clears one line. An S doesn't clear anything. Then you turn the I into the seventh column and just squeeze through a six-row rise. I'm turning this one into a playable comparison.

### 22:09–22:17 UTC · Four free rows beat five

All 151 release Rust tests, both Clippy checks, the release WASM suite, 493 host tests and 237 Chromium cases passed. The clean copy of the offline page and the rebuilt working copy matched byte for byte. I integrated the repair.

Another check stopped at Climb 2620001, piece 183. We used to report 602 expansions. Now we report 1,559. That's how much extra work the planner did to rule out a rescue. My first attempt to check it passed the observation to the old host's verifier. It rejected the observation because that host didn't create it. I kept that protection and passed both answers to the host that owned the board. Across 258 settings the check found 11 positions like this, each independently confirmed lost. On those deals all 15,289 moves, their costs and all 47,112 controls agreed. The new check still rejects any change to a move or score.

I added the game from Climb 2750016 as a lesson. Looking at the two boards on a narrow screen, I noticed that the losing move actually had *more* room left after piece 167. Now the caption asks you to watch column seven. I added a test for the four and five free rows before the I, and the four and seven after it locks. I played the recovery against the original recording with keyboard and touch controls in three browsers, checked 336 views of the lesson and started the full suite again.

### 22:23 UTC · Back to the long games

The new ghost challenge passed all 494 host tests and 241 Chromium cases. The standalone file built from the integrated checkout matched the test copy. Try `Z-Spin.html#three-turns` in a new tab.

I resumed the 512-pair Torrent comparison on the original v121sprint player. It had written 80 whole games, with one record per game. All 80 still matched their saved hashes after the restart. The older build matters here. Changing the engine in the middle would change the question.

### 22:23–22:45 UTC · The missing piece

A three-piece rescue can leave the board looking safe and still block the piece that has to spawn. With a short queue the player can reach the wave before it knows which piece that will be. I wrote a check for this case. Give a new route credit only if **every** remaining draw can enter. Keep the old first move if even one possible continuation lets it live. The [earlier rescue](validation/rescue/wave/README.md) requires the next piece to be known.

I also set up a test on Otto's field. The idea is to let Z-Spin look at its own past games and say which boards it tends to overvalue. The learner gets a public view, what the player did next and how that turned out. The fit sees no opponent code, opponent weights or reserved deals. A model that predicts its old games better still has to beat the previous player on fresh deals to earn a recommendation.

The long Torrent batch is still the only run using the test budget. I wrote a check that finds each of the 80 pre-pause games inside the completed results by hash. That can show whether the restart silently replaced an earlier game.

### 22:45–23:02 UTC · Give the old engines the new controls

I can show how one move saved a game, but adding the measured gains from all the experiments would make a poor estimate of how far Z-Spin has come. The schedules, seeds and caps changed on the way. I reserved four new sets of 192 starts for a comparison across time. Each player sends a landing to the same current game. That game has to find and play the route. An older engine might assume a kick the new game doesn't allow. Keep those cases, include the recordings and count both rejections and second choices.

The group is nine Survival builds, plus Classic Defensive and Cheese. The two Classic players include the earlier repairs. Neither stands for the broken checkout. The test asks what the search can do after it has a working game to play.

## 15 December 2026

### 00:02–00:10 UTC · How much certainty is enough?

Torrent finished at 00:01:57. The fitted Max player lasted 53.38 pieces longer on average on 512 pairs. The interval ran from a loss of 68.51 to a gain of 174.54. It hit 4,200 pieces on 25 more starts and cut planner CPU by 13.15%. On 2670313 it lost 3,971 pieces. This is why [the earlier comparison](validation/field/path/widest/README.md) called for a longer trial, and why I set the rule before I knew the answer. **Keep Max on the old evaluation for Torrent.** The restarted batch peaked at 502 MiB with no observed swap in its scope.

The next 1,536 short-preview runs found seven ordinary decisions with a way through the wave that the search had missed. Six belonged to Quick and one to Strong. Another four cases on the worker's first reply were deceptive. On Climb deal 2774082, piece 175, the move could still live if the next piece was an O or a Z. A new line could accommodate all five possible shapes. The first reply still had a chance, so it stays.

I wrote two tests around that distinction. On Torrent 2772083, Quick needs to keep every one of I, O, J and L playable after the next five rows. On Climb 2774082, keep the original Z. A separate grid checker will try all 127 nonempty sets of possible next pieces on each of the flagged decisions. Some of those sets can't arise on the original deal. They are stress tests of what the planner knows.

### 00:10–00:38 UTC · The old model ran again

The last of 1,056 four-game blocks matched. I recovered the earlier native experiment, refit the small network and repeated [all 4,224 games](validation/continuations/learned/README.md) and 96 sets of training labels. Every saved game field other than time and every label file matched. The logs contain game summaries. They don't record every input. The experiment involved 6,152,924 locks and peaked at 147 MiB in this rerun.

The [network](validation/continuations/learned/inputs/net.py) got better at identifying the teacher's favorite board. The favorite was often reachable by the same opening move as the old choice. This helps explain why the improvement didn't translate into a clear survival advantage.

### 00:38–00:40 UTC · Try every possible set

The old code stopped a piece early on both new Torrent tests. The new code passed the Rust examples, and Clippy caught an unnecessary nested condition. I named the cheap precheck and reran it. The TypeScript game then played both escapes and kept the earlier Z choice in the third test.

On 28 problem boards the independent grid visited 1,135 first placements, 47,105 second placements and 1,066,368 third placements. The earlier worker reply sometimes faced the same board as the full answer. We tested 35 decisions across every nonempty seven-piece subset. Of the 4,445 queries, 3,215 changed the first move. In another 520 the old move still had a way out for some draws while another move worked for all. All 520 kept their first move. Back on the real starts the seven longer games gained a total of 16 placements. The 1,536 pilot runs passed. Now for the reserved deals.

### 00:40–00:58 UTC · The single that ends the game

On Torrent 2772083 a Z clears one. That's the losing move. Drop the S from Hold instead, then tuck the T into the right corner for a spin double. The board hits the ceiling but any of the four remaining pieces can enter. [Play both lines](validation/rescue/wave/bag/README.md).

Seven of 2,496 fresh games lasted longer, 18 placements between them. None got shorter. The worker could also send a better early answer in 34 positions. I kept those out of the game result. Chromium, Firefox and WebKit replayed all 14 regular changes across both samples. The 164 live placements including a slower Chromium pass all matched the replanned lines. This is still a difficult game. On 2772083 the escape only gets you to piece 74.

One comparison stopped at Climb 2620001 on turn 151. The answer stayed the same, but the search now reports 769 expansions instead of 701. I checked each exception with an independent path search. In six places the game spent more work on a move with no way out. Across 258 control games the same 47,112 commands produced the same 15,289 locks. I applied the three-file patch to the checkout, rebuilt the game and matched the tested HTML. The candidate passed 497 host tests, 241 Chromium cases, 153 release Rust tests and the WebAssembly checks. The largest build step used 1.46 GiB. I started the next batch after the comparison, one at a time.

### 00:58–01:18 UTC · When there's only one piece to look at

I looked at the shortest queue while the two Cold Clear matchups ran. A normal Quick search uses a dozen boards per layer and goes as deep as five. With previews off it usually has one layer. The bag still tells us which pieces might be next. I wrote a trial that changes one switch, turning on the existing one-draw forecast. I set the strength and timing requirements at 01:04 UTC, before the first test. With no first-move information to fit, this can go straight to new games.

I also started a way to open all the games in the historical comparison. Storing screenshots of every board would be a poor way to make them playable. The study already stores the seed and inputs. Assign a short code to a repeated sequence of buttons, deduplicate identical sequences of placements, then play the buttons through the real game again on demand. The viewer should be able to hand back the full original recording, down to its timestamps. I wrote a check to compare the bytes on every game.

### 01:18–01:48 UTC · What happens if streaks stop paying?

The referee took away a few lines of attack. The standings turned upside down. Playing the same deals both ways against Cold Clear 2, Z-Spin went from 501 wins in 512 games to 69. The search still planned for the usual reward and made 15,189 placements that would have earned a combo bonus in the modified games. The visitor made 1,000. Some games lasted much longer, too. I let them play to the same limit and counted the attacks that actually happened on each side.

I checked the disputed game. On turn 87 the visitor wanted the O from Hold, which hit the stack on spawn. The S already in play had seventeen landings, with one escape. Counting that game as an invalid is consequential for a fair comparison, even if it barely changes the headline here. [Both sets of clocks and the scores](validation/arena/retained/bonus/README.md) are available. The guarded run used 1,216 MiB at peak with no swap charged to the group.

The next question is whether the strategy can adapt. Replaying these matches with different totals wouldn't answer it. The next attack, garbage cancellation, field and decision all depend on the last attack. I want to rerun the search with the referee's reward, then measure how much ground it can recover.

I also completed the [public warning comparison](validation/field/path/visible/README.md) after checking the saved games. The record covers 15,061,928 placements in 4,736 games. I kept the existing behavior.

### 01:48–02:06 UTC · One unknown piece

The switch helped all three preview counts in Quick. The interesting result for me is the shortest quarter. With no previews, even the 96 shortest games per schedule lasted about sixteen pieces longer on average. The old player could infer a piece when it was the only one left in the bag. That still works. The new player also compares how the board would handle several possible draws.

On Blind 2820263 the O on move two changed the rest of the game. A single step left gave us a run of 500 instead of 40. On 2822245 the new player cleared a line on move eight, while the older one built on the right. This time we got 66 instead of 500. I kept all 48 recordings from the extremes. A choice early in a game can change every later decision. It takes a separate experiment to prove that a particular placement forces the loss.

The first example checker compared a field that disappears during JSON serialization. It also treated recording speed and the recorded end of a live run as game decisions. I corrected both assumptions and compared the serialized game fields separately. I also caught a weak regression test. The new search changed how the old example arose. I made the test play the original lead-in and require the actual S from Hold. One of my new tests asked for a continuation on a one-piece hint. A single move has no continuation. I corrected the assertion and ran all 499 tests. The preset reproduced all 5,472 untimed games and the browser runs are underway.

I checked all 4,773 memory samples for the first 68 batches since this restart. No overlap, no missing exit records and zero MiB of sampled batch swap. The largest peak was 1,566 MiB. I kept nonzero exits in the report too, including tests run before the repair.

### 02:06–02:25 UTC · The move has to arrive too

[Quick](validation/short/quick/README.md) made the cut on all three preview counts. In 96 new browser games its full answer reached 10,248 of 10,263 placements. The game used 15 provisional moves. Eight of those choices differed from what it would play without a clock. We also replayed the original 14 escapes. All 98 runs in three browsers survived the wave and followed the saved inputs.

I ran the project's formatter on the TypeScript in a disposable copy. I wanted a more readable source tree and proof that the compiled program hadn't changed in any material way. My first syntax check tripped over an object property whose fixed name went from `'I'` to `I`. I limited the equivalence to plain, noncomputed property names. Next, I had counted the WebAssembly loader as if Rollup emitted a source map for it. The build copies it directly. I switched to a byte comparison there. All three Rollup programs matched after normalization and all 40 other assets matched byte for byte. The shorter-queue preset is v126short and the formatting pass is v127read.

I also made four players for the [rematch](validation/arena/retained/response/PLAN.md). One fixes the number of rows the bot thinks a streak is worth. Another corrects the value of a streak on the last board too. A third experiment also rewards difficult clears. The fourth is the control. The original referee test required at least twelve deals where the streak changed the attack. The aligned strategy earned that bonus too rarely for the old 16-deal check. I kept that requirement and ran the same 64 deals for each player. The referee difference showed up on 64 deals for Stock, 52 for Rows, 38 for Aligned and 52 for Chains. All four versions passed both independent rule probes and the 32 trial games.

### 02:25–02:26 UTC · What takes zero microseconds?

One lane in the historical comparison had stopped at Torrent 2831014, Classic Defensive. The other lane kept playing. I paused this batch and saved all 845 games and 88 pilot records. The thread clock had returned zero for 45 short solves in a row. I had asserted that every game must have a positive total. My first timing recheck compared the keys of a JSON object in the wrong order. After fixing that, I got identical games on 128 repetitions. One still recorded zero CPU while the smallest total from a separate elapsed timer was 2.266 ms.

I kept the zero reading unchanged and now require a positive total for each 192-game group. Individual measurements this small can't justify a timing claim. I compared the command and replay hashes of all completed runs before continuing. The current session has one batch at a time. For this batch three workers share one hard memory limit.

### 02:27–02:42 UTC · Can you play with no room left?

The historical run is going again, at 7,143 saved games as I write. It's in its own scope with the other tests queued. The last memory sample put the whole batch at 724 MiB. I worked on a playable version of [the four-piece rescue](validation/rescue/wave/bag/README.md) in a separate copy.

On Torrent 2772083, the Z single looks fine. Five empty rows. Five incoming. The S leaves only three. What the player has to notice is where a T can turn next and which columns will be empty *at the ceiling* after that turn. That last detail is hard to see when the camera follows the whole stack.

I wrote a grid cross-check for the seven spawn shapes, every possible top row and all eight rise settings. The lesson uses the actual replay. I stop B a command before the wave, read the public bag and lock without drawing another piece. The exercise should be useful elsewhere, too. I attached it to the hint diagram so it can follow any visible step of a Survival plan. Blind starts at a hypothetical zero. The board is disposable and no button here should play a move.

### 02:42–02:56 UTC · The two boards and the missing button

The [Four doors lesson](validation/guide/spawn/README.md) first failed to load on the old game. After the changes, the checks passed on a small upright phone layout. On the same type of screen turned sideways, I saw the comparison title disappear above the panel. The new test was floating over **Open replay B**. The grid with flexible rows tried to shrink a pair of fixed-height boards.

I let the two boards set the minimum height. I then saw a second problem. At 1280 × 720, you could see the border of the new control and none of its text. When folded it now occupies the space of the explanation. I made the rise control hold on to keyboard focus at both limits. All 18 window and browser checks passed, along with 30 focused site and offline tests. In the last patch check I trimmed three trailing blank lines, formatted the new tests and added a check for the visible control. The rebuilt v129lesson passed all 504 Node checks, repeated the browser tests and matched the integrated game byte for byte.

### 02:56–03:04 UTC · 8,448 replays fit in a page

[Time Machine](validation/history/generations/README.md) is a way to replay the history of the search. With the same five previews and the same deals, our last player reached 1,600 on 145 Blind games out of 192. The first reached it on 97. At the shortest end of the distribution the gains are much easier to see. The means in the worst quarter were 397 and 748.

I kept the misses. All ten rejected first choices at five different positions turned out to be the same clockwise turn from an upside-down J. Both old versions could make the move on their own rules. On the current ones the J doesn't fit. I checked both ways with a separate input graph and the game. The independent replay check covered all 4,032,513 successful locks and the archive restored every recorded command. All 88 repetitions matched. I ran the latest three players again on v129lesson. The results and replay hashes matched on 2,304 games.

Repeated command lists and identical matches reduced the viewer to about 4.5 MB. Three browsers each checked 44 downloads. I had to slow down the download test. It lost a file on the eleventh click within one second. Scrubbing the deal chart had a different problem. A single 48-step drag loaded two whole games 48 times. It now draws the marker while you move and loads the selected games when you let go.

On the first Blind deal that went the other way, 2830005, six rows fit but the next square didn't. Its two cells hit the S in columns five and six. The [last move](validation/history/generations/endings.json) still had 13 escapes, none clearing a line. This is a useful counterpoint to the four pieces that fit on Torrent. I want the player to see the exact blockage in a replay, too.

The independent match without streak bonuses began at 03:02 UTC. It is the only running test batch. The output stays on the SSD.

### 03:04–03:20 UTC · What did the block hit?

The Time Machine review has a step missing. It tells me 13 of 51 landings survived on 857. I want to see *why* dropping straight down was fatal. The garbage fits on the board. The O doesn't.

In a separate copy I put a control beside the jump box. It opens at the last completed move and starts with the recorded rise. A blocked spawn can be tested with one less row. An overflow ends the round before another piece comes out. I leave that draw unmarked. The recording itself has to move the gray markings through any line clears before I can make the ceiling diagram. The check for it reconstructs a grid one cell at a time, then tries every new piece and wave height. These checks are waiting behind the four-player score study.

I wrote down a second question. With the full preview, Quick can see six pieces but normally stops after five. With a piece already in reserve I can trade twelve boards between layers for nine, search one placement further and still expand at most 46 boards instead of 49. The study also tests the hold and sideways access prices from Strong. The [short queue change](validation/short/quick/README.md) stays fixed. I set aside 512 new deals to test the winning configuration, if one qualifies.

### 03:20–03:34 UTC · Keep the receipts

The shell watching the scoring rematch closed with status 143. The actual job was still alive inside the same memory limit. I attached to it, checked the process group, and resumed logging the machine and scope readings. The monitor log has a 13-second gap at 03:22. The peak for the scope remained available. I didn't launch a second match.

The log now runs to more than 260 entries. I'm making a local reader where you can search these notes for a deal, jump into a study and save one of its recordings. Looking up every link exposed a broken relative path in the visible-wave timing plan. I fixed it and kept the [original text](validation/field/path/visible/clock-original.txt) with its checksum. The two versions differ by one directory step in the link.

### 03:34–04:09 UTC · Charge for the right thing

The [rematch](validation/arena/retained/response/README.md) finished. A search can overvalue the same streak twice. It predicts which incoming rows the next clear can cancel. It also estimates how much a streak in progress will be worth once it runs out of time to search. Against Cold Clear 2, fixing the first estimate moved the score from 19.06% to 68.75%. Fixing the second took it to 81.25%. We changed what Z-Spin knew. Neither visitor got that chance. I've kept all four versions in the experiment and left the game alone.

All 2,560 games went back through a separate referee and the compressed logs decoded again. Three ended with the original Cold Clear unable to propose a legal move. One O had no reply. Twice the visitor asked for a square it couldn't bring out of hold. None of the alternatives would have saved it. I still counted all three as invalid games.

The first recording test failed three ways on the earlier game. While checking the fix I also found two problems with the test itself, an unadvanced clock and a missing TypeScript loader. I corrected both. At 390 pixels wide I could see the same advice three times, two ways to request the same comparison and half a title. I removed the repetition. The two losing positions are worth looking at together. Piece 561 sends a tile over the top. On 857 the stack stays in bounds but both cells where the O needs to enter are full. Taking one row away lets it in. Adding one changes the cause of death.

Quick finished its first six-way test. Giving it a price for reaching under a roof and letting it see the sixth real piece together did best. The variant that kept all twelve boards per layer survived 705 placements on average against 528 in the screen. The next set of deals was reserved in advance. That is where it has to earn a place in the game.

### 04:10–04:25 UTC · A replay can answer two different questions

The [recording inspector](validation/guide/spawn/recorded/README.md) passed both examples across six sizes in three browser engines. To check the diagrams I took the first three moves, the last five and every seventeenth placement in 396 pressure games. I also tried 202 positions from the million-piece recording. The independent grid tried all seven shapes under eight possible rises. Every collision agreed. My first report check expected twelve rows per browser. There are twelve games but thirty measurements because the script logs each state of the controls separately. I counted the twelve unique cases and checked all thirty records. The base game now matches v130recorded.

In the new Quick trial, I expected a price for the extra layer. It cost 16 microseconds per placement on average in the main games. Flood surprised me. Only 37 of 512 runs used to reach piece 1,000. Now 406 did. Blind 2851101 went the other way, from 1,000 to 106. Across four schedules the shortest quarter climbed from 208 to 405.

I needed to fix how two tests got to the rescue. Both used the old preset to construct a particular board. Changing the opening changed the board and in one case the game ended earlier. I kept the original opening in each regression and checked the new player from both starting positions. One new assertion confused the depth searched with the number of moves a player can actually follow. On 2750096 the search gets three pieces ahead. The hint stops at two, when the garbage holes are still unknown. The original rescue, both new responses and all 508 Node checks passed. The actual preset reproduced 2,432 games, including the entire ordered search trace for 1,731,732 locks. I'm checking the clock separately.

The first offline reader loaded all 139 recordings and passed eighteen browser and size combinations. I want someone reading about a move to be able to try it directly. The next version will put the recording inside the offline game too. The address will only identify a recording in that copy of the game and an optional turn. It won't contain a personal save, a path to a file or an address to fetch.

### 04:26–04:36 UTC · One recording, two ways in

[Quick with five previews](validation/short/quick/full/README.md) shipped after 128 browser runs. On the fourfold slowdown the full search supplied 3,835 of 3,840 moves at a median 29.99 pieces a second. The first export of the examples tried to use the recording tool from an older build that didn't have it. I switched to v130recorded, still playing the previous Quick. The two files written before the error matched. Two complete exports matched too. The new version is v131quick. The 258-setting comparison checked 15,320 searches against the intended presets.

One of those recordings has become a useful test for the notes. Search for 2851101, open the 106-piece game and take over at the last move, with 105 pieces played. The display should agree with the board in the notes. Even if you find the file through the search result for a different article, it should open on that same move.

Four tests that needed the new recording links failed before the change. I added two more that deliberately delay opening while the player starts a new game. All six now pass on Chromium, Firefox and WebKit. The reading test made it through six window sizes on all three browsers. The parent shell returned 143 as Firefox started. The test itself was still under its system limit. I reattached to it and checked every resulting file. I also added a separate exit record from inside each future batch, so a closed shell is easier to distinguish from an incomplete test. I'll repeat the reading tests on the finished kit. Chromium opened every one of the 143 featured recordings at the last move. No mismatches.

Partly visible queues are still open. At two previews the first comparison favored a better price for holes under a roof with the existing forecast. At three and four it favored using both the prices and the forecast. The three-preview version came very close to the CPU cutoff. The main tests keep all three decisions separate.

### 04:36–04:53 UTC · A mirror image on the same deal

On the new two-preview player I kept the public forecast and changed how it prices a sideways opening and a piece in reserve. With four, I added the forecast too. Both beat the old player on fresh pressure games. On Burst 2862421, two previews gave me a loss from 750 to 76 and four gave me a gain from 76 to 750. Neither player was going to fix it on 76. One player made a T-spin, the other didn't even clear. Across both positions every one of 111 legal placements loses.

The main tests with three previews gained 136 pieces per game but ran 58.24% more CPU per move. The rule I wrote was 55%. I left that preset alone in v132middle. I want to know if one fewer board in each layer will cover the difference. That gets separate games and can't put the first candidate back in contention.

The rebuilt two- and four-preview presets matched 4,864 games. The broader comparison covered 15,316 decisions. The first 64 real-time runs passed. The four-preview clock is still running.

While it runs I wrote down a separate test for Blind. If I tell the planner how long it's been since the last rise and it lives longer, is that the information helping? Or does it just play better when I put an extra cost on a high stack? I'll keep a version that charges for the same possible losses but has no clock. The clock has to beat that version too.

### 04:53–04:57 UTC · The browser keeps up

At two previews the new player finished 1,908 of 1,908 normal decisions in time, then 1,877 of 1,884 under fourfold CPU slowdown. At four it finished 1,920 of 1,920 and 1,913 of 1,920. Under slowdown at four the old version got four more full replies than the new one. All 128 recordings played back. I adopted both settings in v132middle. The [four games on 2862421](validation/short/quick/middle/README.md) are my favorite way to see why a big average improvement can coexist with an awful run.

The narrower beam on three previews has passed its short harness check. It goes into the longer comparison alongside Stock and the version that ran over budget.

### 04:57–05:13 UTC · The recorder that only listened for twelve

The eleven-board player on three previews survived 471 pieces on average against 340 for Stock and 476 for the wider experiment. It cost 45.5% more CPU per turn than Stock, within the allowance. It kept 98.9% of the wider player's average on the same deals. The new build then matched every move of the 2,432 Eleven games. Before I changed the preset, the three-preview and hidden-draw tests failed as expected. Afterward all 508 Node checks passed.

The browser check put 24 pieces on the board and reported zero search requests. I had left a width of twelve in the observer. The [original download](validation/short/quick/eleven/observer/check.json) reproduced 24 of 24 decisions and 77 commands. There's no way to recover the missing worker replies. I changed that one line, kept the old evidence and retried the short check. All 128 fresh measured games and their worker messages passed. Eleven delivered full answers on 3,811 of 3,811 normal turns. Slowed fourfold, the game took 16 provisional answers. Eight of those still agreed with an unlimited clock. I integrated [the new setting](validation/short/quick/eleven/README.md) in v133fast.

In the losing run on Blind 2871321 there's one way to make room for the S on move 46. Look for a clear. Don't trust the same advice on 2830005, where every single way out leaves the lines intact.

### 05:13–05:38 UTC · Counting the quiet turns

I ran the Blind experiment on Quick. First the host rejected the message I sent. I had updated the request at the WASM boundary, but the host still expected a short response. I kept the failed instrument, arranged for the host to ask for the counter itself and verified all sixteen Stock games against the unmodified release. All 48 short runs passed before I started the main games.

Count, Stock and the player with a constant price played 24,576 games in total. I checked 23,941,558 locks. Counting the quiet turns helped by 22 pieces on average over Stock and by 16 over the constant-price approach. The historical timing information really did something here. The gain over Stock was 2.28%, below the 5% commitment. Quick stays as it is. I also checked the two probability calculations against 7,064,064 combinations of dates, pieces and stacks.

One line in the comparison bothered me. Count lost 242 games by placing a piece above the ceiling. For Stock it was 121. What happened one turn earlier? Did these players reach a position they could have saved? I'm replaying all of them and checking what the game means by "fits."

### 05:38–05:51 UTC · The piece that fits

All 568 games in that group ended the same way. We checked 19,558 placements on the losing turn, including Hold. Every last one put at least a cell above the ceiling. Rewind one piece and 30 of the records have a way to stay in play for both moves. A few of these games are twins from different arms of the test. It's a count of recordings.

At 336 on Blind 2904010 two T placements out of 51 survive the rise. Both clear one. Both let a J enter. On one the J has nowhere to go. On the other there's exactly one place for it. I followed every legal continuation out of that position, including both surviving I moves. No sequence makes it past the S on 340. That still gives us room to play an interesting last three pieces. I saved the original ending and a second line worked out with hindsight, then wrote the first three checks for the missing explanation. All three failed. They now pass alongside the existing route checks. The new browser checks still need their lesson.

On Otto's field the unmodified referee checked 91,386 locks and 336,544 inputs from 192 training games. Identical controls with the recorder switched on and off let me use those boards for the next experiment. Can the finished games point out something our evaluator misses?

### 05:51–06:13 UTC · Put a J through the door

Several of the most interesting pictures have a blue cell sticking up above the ceiling. A static picture left the main question unanswered. After the half turn, where does it go? I added **Show landing**. Now you can see the fourth cell tuck into the second row in column six. It completes that row. Where a landing depends on a hole we have no right to know, you still get the move and the game leaves out that picture.

The first attempt at waiting for the opened panel missed the hint. My next check read the piece count one display frame too early. I changed the checks to wait for the actual result in each case. Then an older test caught a bug in my panel. I had delayed the explanation of a blocked entrance while waiting for the browser to open the exercise. The fixed version draws the entry and names the blocked columns immediately. It searches for a landing when you open the panel. The first v134entry comparison passed the full decision check but failed that browser test, so I froze v134open separately. The focused browser checks on that build passed in all three browsers.

All 166,000 geometry cases matched. The two recordings take 9,661 bytes together in the existing compact format. Playing them back and exporting the original commands recovered the full games. All 47,422 commands in the engine comparison stayed the same.

### 06:13–06:20 UTC · Take over the last three pieces

[No way down](validation/guide/spawn/entry/README.md) is in the game. All 58 browser scenarios passed separately in Chromium, Firefox and WebKit. Each browser also opened the standalone lesson at six sizes. On a narrow screen one of the shapes wrapped to its own row in the first design. All five fit across the 320-pixel version now, and the two positions of the J use the same scale. That test used simulated touch.

On Otto's field I tried six ways to price the unfinished attack. I checked 45,703 positions for each formula. Full-size changes made the predictions look good on paper but lost far too many matches in the first 448 games. I sent the three smaller changes to the next round. Two of them beat the old visitor here. One didn't. All three get the same new deals. No settings changed.

I also found a potential dead end in the smaller download. It would have linked to a film that wasn't included. The smaller kit will get a version of the story you can read and play. Both kinds of kit will use the same scene links.

### 06:13–06:43 UTC · Open the recording on the right move

The notebook now has a second job. Find a seed, follow the link and put the game in your hands at a particular turn. To make this work offline, I gave each recording in the kit a short identifier from its file digest. Following a link selects a known replay. The game checks its inputs again and stops just before the chosen piece. A missing identifier leaves the start screen alone. The plain game build also understands the link but has no library to look up.

I tried the first 143 links in Chromium, including taking over the board. The game passed 511 automated checks. Each of the three browser engines passed another 38 cases. I kept a separate check for the notebook's small-screen layout.

On the road, the smaller of the two long-range corrections moved forward. It scored 85½ points in 192 games. Strata scored 72. Those are results on the deals we used to choose it. I fixed its settings and started a fresh test at 06:34 UTC. Both players get 192 new deals in both seats against both versions of Otto.

I want to be able to look up a bad loss just as easily as a great move. I wrote down two shortcuts before seeing the totals. The first goes to the first loss that turned into a win. The second goes to the first win that turned into a loss. The reader has to reconstruct every field under the away rules, including the turns when our own replay player would have given a different answer.

### 06:43–07:12 UTC · When more wins are worth less

I froze the new visitor before opening the last deals. A useful warning from the first round was the six-turn model. Its full correction predicted the eventual reward a little better than its half correction. It scored only 9½ points in 64 games. Cutting the correction in half earned 21½.

During the reserved games the outer shell exited with status 143. The original players were still running under the same memory limits. I reattached to them after a ten-second gap in the samples, then checked the workload's exit file and rejudged every input. The batch peaked at 589 MiB with no recorded swap use. No games restarted. Sixteen repeats reproduced the decisions and digests.

[Late won 21 more games](validation/otto/learning/README.md) than Strata. It also lost 42 more. I found the missing points in the 261 matches Strata had drawn. Late turned 71 of those into wins and 118 into losses. Late sent more rows per piece and still ended up with 37.11% of match points against Strata’s 38.48%. The interval includes zero difference. I kept Strata as the recommendation on Otto’s field.

### 07:12–07:29 UTC · Where did those eighteen rows come from?

I wanted a way to see an entire match under the rules that actually scored it. I used the pinned simulator to play the original inputs again, then reconstructed the rows independently in Python and again in the browser. Building the reader first failed when I assumed where Cargo put the libraries. I changed the script to use Cargo’s list of artifacts. A test also assumed it had selected the second visitor. It hadn't. The test now switches explicitly and checks both choices.

The [away viewer](validation/otto/learning/viewer/README.md) checks 701,639 placements across 1,536 games. The two examples I picked by rule before the test turned out to have the same first deal. They even had the same decisions on turn one. Holding and sending the O right wins one game. Moving the Z left wins the other. The opponent and seat changed.

The moment that made me go back to the simulator came later. The orange L clears **one** line and sends eighteen. To see why, choose Late, then Biggest send, and open the move. There are nineteen scoring links between turns 186 and 240. On 242 a single breaks the chain. All eighteen rows come from the surge. I added the independent counters to the replay checks. All encoded move sequences stayed byte-identical.

In the first layout the Play button landed up to 31 pixels away from your finger on a small screen. A long input sequence had wrapped. Now the button stays in the same place. Tap the play itself for the complete input list and the two fields. I also shortened the narrow header after noticing a browser scroll of three pixels when clicking Play.

The game in the kit reproduced 15,332 decisions made before the last teaching changes. The earlier pair of builds matched on another 15,320 decisions. I replayed 2,304 games from [Time Machine](validation/history/generations/README.md) with the final player and both Classic controls. All 629,215 locks and 2,040,319 commands matched.

### 07:29–07:44 UTC · What an empty checkout downloads

The first clean build worked. It installed 351 npm packages, warned about seven deprecations and asked about an install script. I checked the build and lint configs, removed four plugins neither used and migrated ESLint. Changing all the dependencies together ran into the old peer requirements. I removed the obsolete packages first. I checked the new rules on three deliberate errors and a valid TypeScript example.

My first attempt to block the installer also lost the wasm-pack command. I checked its install script. The [project setting](../tetris/package.json) now permits the platform tool download for that exact version. The executable matched the original. The slim test checkout lacked two files from the original research. I saw both tests fail, put the fixtures back in the trial and ran all 511 again. I kept the old dependency tree on disk.

I used the [local source packer](validation/release/sources.py) to make another disposable checkout with the full research tree. The install added 201 packages. The game, WebAssembly and supporting files all matched the first clean build. The [checks](validation/release/build.md) passed 511 host tests and 153 optimized native tests including the slow exhaustive case. The WebAssembly tests and both Clippy targets passed too. The smaller clean run reached a peak of 1,720 MiB. I started the browser suites with the same one-at-a-time limit.

### 07:44–08:04 UTC · Same file, three browsers

Chromium finished at 07:47, Firefox at 07:58 and WebKit at 08:03. All 255 cases passed in each browser with no skips or cancellations. The suites use headless browsers and cover the site and the standalone game, with emulated touch among the tests. The largest peak was Firefox at 931 MiB. The clean checkout and main copy matched on [271 source and test files](validation/release/checks/sources.sha256) and [58 generated files](validation/release/checks/compiled.sha256).

I wrote a [repeat plan](validation/release/agreement/PLAN.md) for the stored comparisons. My earlier broad test against v97check had stopped at the very first piece in Torrent with three previews. I had chosen a reference that didn't call for a wider tuck search. I traced both of Torrent's changed settings and one in Blind to the builds that actually shipped those settings. The [corrected comparison](validation/release/agreement/README.md) played 24,470 moves through the host.

### 08:04–08:18 UTC · Two moves out of 13,125

I saved 66 real downloads from desktop Chromium. On the two fast passes the browser used the same commands as the untimed player on all 11,665 solo moves. The five default-speed trials matched too. On sixfold simulated slowdown the player put two pieces somewhere else. They both came from [the same Blind game](validation/release/runs/slow-03/game.zspin). I set aside the [two positions](validation/release/TWO.md) to find out what happened next.

My second check initially reported an undefined rival speed on the first duel. I was feeding it the command-line spelling of the option without the parser that converts it. I put the game’s own parser in the check and ran it again on the original downloads. It reproduced all the recorded outcomes. The [second grid](validation/release/review-live.cjs) rebuilt the draws, pressures and gaps in the solo games. Together with the independent packet check in Live duel, that verified 15,645 placements and 49,718 commands.

The interrupted-position test also checked 19,639 locks, including 5,837 gravity interruptions. I reran the one-piece finish checks on 25,000 positions, and compared both variants of the next-wave survival test against a separate traversal.

### 08:18–08:23 UTC · Three paths through four replays

All 85 exported position checks matched on the site and in the offline file across Chromium, Firefox and WebKit. I compared the summaries with the browser and delivery method stripped out. That left the same rows, in the same order.

On [Blind 2610001](validation/release/TWO.md), the first changed piece was an L on 131. The second was an S on 138. In each case a different move bought the player one more empty row. I played the two alternatives from each checkpoint, then let Max choose the next 1,500 moves. All reached the cap. The browser move on 131, followed by the untimed player, actually produced the same path as the untimed move on 138. I checked all 5,328 inputs and their lock digests through piece 1,631. Only the timing differed.

The archive packed 213 versions and 43,955 files. I extracted it into a new folder and checked the files, including the two documented older manifests. The fresh comparison against the previous toolchain passed 45,771 decisions. Running everything again from the extracted versions, the very first JSON report came back incomplete. I reproduced that failure three times without running a single game. One runner ended Node with a write to a pipe still in progress. I switched back to the same regular-file output the original measurements used, added a full parse and count check and kept the byte comparison. The original first report matched.

### 08:23–08:30 UTC · The old players still play the same games

All 16 of the [comparison reports](validation/release/agreement/repeat.txt) matched byte for byte with the old binaries loaded from the extracted archive. That required 25 of the 213 historical versions, one shared TypeScript installation and just over seven minutes to play 894,135 commands. The run used 209 MiB at its peak. Many of the 4,723 games test the same opening again. They check agreement, so I didn’t pool them into a new survival sample.

I also wrote down how to reproduce the [release tests](validation/release/verify.md) and started another pass on those scripts using the fresh install.

### 08:30–08:45 UTC · The thousandth row won't fit on screen

The clean run reproduced the live game checks and the four forks. I packed and checked the separate evidence ZIP, 470,161,308 bytes. All 2,252 local references in 196 Markdown files resolved. I left the movie and the offline notes out of that archive, so neither one has to load all the old engines.

For the film I wanted to stop the game in the middle of a move, with the active piece still visible. A board digest can't show a turn. I played the recordings again and kept the state after each input in the scenes we need. That includes both sides of a match, the empty space above the stack before the floor rises, and the four squares that actually lock. I used a short window around 614,696 instead of storing a million pictures.

There are 52 recordings in this cut. A separate check read 13 study files, all 8,448 game records from the historical comparison and 290 possible landings. I wrote a conversation for two synthetic voices and timed 215 captions to the tracks. The engine has a speaking part. Its dialogue is fiction.

### 08:45–08:59 UTC · Keep only the current frame

I reused the game’s sky, tiles and type, and drew a little red handheld to deliver the engine’s lines. For the opening I put four recorded games side by side. Each of three boards has 51 different landings. The film runs through those exact lists. I checked 61 windows from the recordings, including the poses after 21,214 inputs and all 6,453 locks.

My first uncompressed test loop kept allocating even after a garbage collection. At 1,839 MiB in the batch I stopped it. About 12 GiB was still available on the machine. Letting Node return to the event loop every six pictures freed the native references. I added a separate per-process stop at 1 GiB for the frame generator. The 506-frame check reached 334 MiB by that process’s own measurement. All 3,042 frames of chapter one reached 335 MiB. The full test with the encoder used 748 MiB for the batch and zero swap. The underlying system limit and headroom checks stayed in place.

### 08:59–09:12 UTC · Let the viewer test the joke

I opened the release file with the network disabled and used the real Step button nine times. I had let the first game pick a random deal. I repeated it with seed 42 and centered the ghost selector in the camera. The test also opened both solutions and verified that the challenge offers “Play piece 55” after 54 placements.

To show the effect of the cavity lookup I rebuilt the two 16-by-16 scoreboards from the records in [trials.csv.gz](research/evidence/trials.csv.gz). The original Defensive player finished seed 1,179. The version with just that read changed missed seeds 1,053, 1,104 and 1,183. The routine that counted ordinary holes got the clean wall right all along.

The branching diagram is a teaching example with three choices per step. The games that follow it are real. I replayed piece six from Twist and matched the 14 consecutive clears from Combo to their own beats. For the Sprint chart each of the 10,000 squares is a race from the [fixed set](validation/styles/specialists/sprint/entry/held/fixed.jsonl.gz). The 179 on the handheld’s list came from the rows with a finish over 100.

### 09:12–09:31 UTC · Put the ending in the viewer’s hands

For the four-player opening I had all the moves, including the wrong one. I needed to show why it looked good. I reconstructed the two boards tied at 6,039 and the surviving search path. The extra plan goes from 65th to 25th to first. On a static field it buys eleven empty rows. On the real one it gets six empty rows and seven incoming.

My first small diagrams showed just the bottom seven rows, which cut off the I in question. I expanded them to fourteen rows and labeled the no-rise assumption. The end of the film comes back to the same position. The last-drop challenge gives you the actual buttons, then shows two ways to live.

I built all ten chapters as separate silent films, then checked the final key sequences against the standalone game. In fresh, offline Chromium, Firefox and WebKit I opened Replays, played piece 55 and downloaded each game. S X W cleared a line, C A W cleared none. The inputs and digests agreed with the reference recordings in all six cases. Stepping the game’s comparison to piece 63 showed three free rows on the left and six on the right.

### 09:31–09:51 UTC · One note per line

The first pass over the lettering flagged an approximation sign missing from the font, a player name behind a chapter heading and two counters near the subtitle area. I wrote “About 7.6 GiB”, moved the counters up and held the name back until the title was clear. Before and after a separate code cleanup I rendered the same 722 frames. Every pixel hash matched.

I checked the letters and positions again at all 35,280 frames. The eight remaining flags caught titles entering or leaving the shot or text under a wipe. I looked at all eight. Then I rendered the ten chapters. The batch peaked at 872 MiB.

The opening melody saves its last note for the title. The fourteen clears by Combo each get their own rising note at the moment that piece locks. The scoring example reads the drop distance from the recording so a turn that ends without a fall just clicks into place.

For a separate test I want to address what the first million-piece run couldn’t show. A playback speed of thirty pieces per second says how to read the recording. The first game didn’t ask the browser to deliver every answer that quickly. This time the release file will have to do both jobs.

### 09:51–10:04 UTC · What froze?

A silent MP4 check says surprisingly little about a film. I decoded both audio channels and lined up the start, middle and end of each chapter with its uncompressed mix. All sixty windows agreed to the sample. I extracted all 215 embedded captions, including the engine’s asides. They match the script in the sidecar. The synthetic voice wanted to add part of a syllable to “Fits.” I cut that word from a longer delivery and checked it against the falling square.

The first container didn’t say which colour primaries it used. I set the HD colour tags, then compared the compressed picture data before and after. FFmpeg also changed its checksum format, which tripped my first check. With the new header accounted for, the hashes match.

The picture check flagged four shots. I pulled a frame from before, during and after each one out of the actual MP4. Two pause cards, the match results and a second of black for the crash. Those intervals now appear by name in the check. It still fails on a new freeze. The film runs 9 minutes 48 seconds.

### 10:04–10:12 UTC · A film you can play

The viewer can ask the film to wait. First it stops with the I above the fourth board. Then the Z hangs over a high Flood stack. At the end there’s one last chance to play before the answer. A game opens in its own tab so the video can hold your place.

For the illustrated version I chose 39 frames and wrote a description of each board. The script checks each spoken line against the plain transcript. The links to individual turns use the same recording hashes as the field notes. I caught one misleading invitation. You can watch Cold Clear attack, but once you take the controls, the engine on the other side is local.

On the first browser pass Chromium and Firefox both showed the English captions. WebKit closed the page before it loaded. Its log said that the autoaudiosink element was missing. I read the machine’s package index, checked the downloads and loaded a few GStreamer plugins from the test folder. I left the desktop packages alone. With the plugins WebKit played and jumped chapters. Without them, the revised page opened the illustrated edition. It asks whether the browser supports the movie before loading it.

### 10:12–10:24 UTC · Losing a frame

A second reading gave me the same words and all 215 captions. I was surprised to find the rebuilt film one frame short. Fifteen of the spoken lines had changed length by up to 512 samples. The game’s menu captures also contain timing information that can vary from one run to the next.

I packed the original 143 lines, the short pickup and all thirteen game captures in a separate archive. I checked each of the 301 files after writing it. In a new folder I plugged those takes into the published recipe and ran it without a voice model. Its timeline, captions and pose checks now match. The first three chapters have finished rendering.

For the long session I wrote down the [conditions and stopping rule](validation/release/clocked/PLAN.md) before starting. I want the placement count from the screen, the timing of the decisions that got us there and a recording checked after the game. The observer sends small blocks to disk as we go.

### 10:24–10:39 UTC · A fast click and a deliberate stop

The second cut matched the first all the way down to the MP4 bytes. The archived takes keep the synthetic voices in sync even when a fresh reading lasts a fraction longer.

On the illustrated edition I closed one picture and opened the next immediately. The first dialog’s close event arrived late and erased the new image. I changed the cleanup and added a check that opens both images in one turn. I also followed every link from the movie. Two pages from the first study were fragments. I kept the signed files intact and added titles, scale and navigation when the kit packages them. An extra check refuses to write through a link in a destination folder.

I ran the clock checker against all 66 short sessions again. It returned the same report. On a different deal from the planned marathon, the first live test placed 64 pieces. A second fresh start took that to 2,048, crossing four blocks of 512 decisions at 29.99 pieces per second. The offline search repeated all 6,730 commands. Then I tested the stop switch. I asked for a stop while Pulse was playing. It saved a 360-piece recording and returned a failure status so that a partial run could never look like a win.


### 10:39–10:42 UTC · The disappearing captions

The independent checker accepted the forced stop, all 360 pieces. Short Surge and Pulse games also matched their untimed solutions. The change to the checker reproduces the original 66-session report byte for byte.

In my screenshot of the research page the 50% label was a bit to the left of its grid line. The axis used smaller type than the data, so the grid allocated different widths for the same number of characters. I moved the font rule down to the labels. The error showed up in 48 of 84 width and scenario combinations. After the change it showed up in none.

The next thing to disappear was the dialogue. On WebKit the captions survived right up to the instant the browser found a second subtitle track inside the MP4. I kept the viewer’s explicit choice through startup, then gave control back to the native menu. All three browsers now show the opening cue, follow the ten chapter jumps and pause for the three challenges. Each followed forty links. I also tested a missing movie on all three and a WebKit browser without a decoder. Both paths lead to the illustrated story.


### 10:42–13:02 UTC · A quarter of the way there

I started Flood at 10:42:28 UTC. The first group of 512 pieces reached disk at 10:42:45. The observer let me compare the two games without taking control. Every fourth block in the browser falls at the same point as a saved block in the earlier simulation. At 13:02 there were 122 points of comparison through piece 249,856. They all agreed on both score and lines.

That still leaves the question of the inputs. Rotating a straight piece twice can give it the same four cells. I’ll need the download to see what actually happened. The whole test group has stayed under 410 MiB so far, with no observed swap use.


### 13:02–16:26 UTC · The scene from the film

The half-million mark went by with the worker keeping pace. At 16:24 the recorder wrote block 1,201. Its 296th row is piece 614,696, the Z with four incoming rows we showed in the film. I checked the compressed block against its recorded hash. The first answer arrived in 2.8 ms. The game chose an answer at 2.9 ms and locked it after 33.3 ms. It survived.

The monitor had counted the decision before the board redraw, but it doesn't store the player's inputs. I still have to open the actual replay to see which landing it chose.


### 16:26–20:07 UTC · Nine hours later

At 19:58:02 UTC the game reached the stop I’d set. One million lock events and one million changes to the number on the screen. The clock in the saved game read 33,333,355 milliseconds. I asked the normal Replays menu to save the result. The download was 14,110,257 bytes. The end state was paused.

The biggest memory reading came at export. The group monitor rounds down to 595 MiB. The browser observer rounds the same peak up to 596 MiB. In 9 hours, 15 minutes and 33 seconds of play I saw no swap use. All 489 pairs of score and line totals agreed.

I started the independent replay check after the browser had closed. The replay reader and the cell grid both reached the end. The untimed planner then started solving every position the browser had seen. Halfway through it was still picking exactly the same inputs.

The engine’s last line in the first cut is “One more piece.” It seemed unfair to leave it there. I drafted a scene after the credits and wrote a test to open the million-piece recording, press **Play from here** and take it through the next wave. These extra moves have their own recording. They can’t change the result above.


### 20:07–20:17 UTC · The last button

The independent grid counted 500,000 rising rows. The search finished its second pass at 20:13 UTC. One million landings and every one of the 3,291,285 commands matched. I also compared each command against the artificial-clock run. The last four were Down, right wall, half turn, drop.

I opened the download in Chromium, Firefox and WebKit. Each saved the untouched game byte for byte. I clicked Play from here in a new branch and pressed N eight times. The score grew by 1,579. The new wave arrived, and 13 empty rows remained. I checked the whole input history, including origin and timestamps, in each new download.

The [eight-piece version](validation/release/clocked/after.zspin) takes 1,137 bytes. I found a seed after the game that supplies the same pieces and incoming gaps. I checked it against the browser after every input. It’s a practice board with a new score. You can also [continue the actual session](validation/release/clocked/README.md).

The new scene uses the first and last seconds of the live recording and the eight moves from the separate branch. The biggest gap between a recorded lock and the on-screen counter in those last 101 pieces was 1.6 milliseconds.


### 20:17–20:41 UTC · One question after the credits

The film had asked the player for one more piece. I wanted a way to answer back. I tried changing the end of the new eight-piece exercise. Five clears in a row, then the player broke the streak by using the L. Why not take the J out of reserve?

A first search kept 52 boards at each step. Holding for J three moves before the wave gave one more row and 423 more points with four fewer commands. I rewound further. That search couldn't find a second extra row.

So I tried proving where the limit was. There were 50 filled cells at the start. Eight pieces made 82 cells. If we cleared eight lines and put the two remaining cells on the same row, we’d have 15 rows free after the wave.

I let the pieces fit anywhere with support, even in spaces that might be sealed off. I could then rule out 15 after the second move. Going back one more move gave me a candidate that needed the J to turn under a ledge. The real controls worked. It kept I in reserve for the end. Any of the seven shapes could be the unseen final piece.

The checker for the last three pieces went through 216,587 different sequences of hold choices and landing cells. Only 52 left 14 free. I put [both answers](validation/release/clocked/two-cells.md) beside the original.

Chromium, Firefox and WebKit played all three short recordings backward and forward. I then sent the individual keys in each browser and checked the downloads against each answer. The original million-piece game accepted both alternatives too. The 15-row solution ended on 850,003 lines. It scored less than either of the others.

Meanwhile the new chapter reached the screen. I checked the decoded ending, the 229 caption cues and timing at 66 points across the stereo channels. The film now runs for 10 minutes and 26 seconds.


### 20:41–20:50 UTC · A download that opened like a book

The link said download. I clicked it in the offline film. Chromium opened a single line of text, over fourteen million characters long. The test timed out. The monitor recorded a peak of 1,770 MiB for that batch.

I gave each long recording its own game page. A click now opens the game just before piece 614,696 on the simulated clock or 1,000,000 on the real one. Each page loads only its own game. The normal start page keeps the 174 smaller recordings. The original data files are still in the kit for direct import.

The first complete Chromium test peaked at 810 MiB. Then all three browsers followed 47 destinations each. The two longest links opened on the right moves. I jumped to the end, saved the replay from inside the game and compared every byte with the original. I also let the three browsers play the short ending by keyboard and checked the score of 2,002.

After the browsers closed I repeated both searches for the last wave from the saved recording. The counts and both new practice files came back identical. I started a clean film build with the archived voices and game captures.

### 20:50–20:59 UTC · Move the finish line

If we only counted games alive at the 272-piece limit in Climb, both players scored zero. At 200, v2 had 33 games left. The release had 140. Was I just picking a flattering number?

I counted the same games at every possible target. For Blind, Torrent and Climb the newer engine always matched or beat the earlier count. It still lost some individual deals that v2 saved. At that same point in Climb there were six.

In Dig the earlier player won by a single game at 21 pieces and lost by one at 22. That was the only point in any of the four curves where it pulled ahead.

I checked the count by moving deals between groups when a run ended. Then I asked every game the same question at each target. The answers agreed. The area under each survival curve also added up to the total number of pieces played.

I put the [four curves](validation/release/targets/README.md) into the field notes and connected the exceptions to Time Machine. The player can pick a goal and go straight to the placement that made a difference. The test of that connection has to wait while the film renders.


### 20:59–21:10 UTC · Rebuild the film from the takes

I started with a fresh folder and the saved takes and captures. The sequence of inputs, 65 windows on the games, caption file and frame schedule matched before rendering. The first nine chapters matched individually. The full movie then matched byte for byte. I compared the poster, transcript, captions and both pages too.

All 3,204 settings on the new comparison worked in Chromium. Then I looked at the pictures. The number 192 on the vertical axis had turned into three lines. On WebKit the native menu drew nearly white letters on a nearly white background. I fixed them, made the picker reuse its list of deals, and added tests for the drawn curves as well as the counters. All three browsers passed and opened eight deals each.

I put the new film and the two full replay pages beside the game. Then I checked [the batch logs](validation/release/resources/README.md). My first count flagged five possible overlaps, all tied to the nearest second. A task could both begin and end at 09:39:59. The next task might also begin at 09:39:59. I checked how the script handled ties and intervals inside other intervals. I kept the missing exit fields in the report. The final archive tests come next.

