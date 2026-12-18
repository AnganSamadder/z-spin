# Give each style a job and a way back

**Keep 9-0.** It already has a distinct identity and the latest recovery work saved many games. The next improvement is deciding *when to resume building*. In the 12-wide, five-lock test under steady pressure, a more permissive return to 9-0 lifted the share of lines earned from quads from **2.7% to 25.8%**. Both versions finished 128 of 128 trials. A bot can survive while still showing you why you chose it.

See the [history comparison](evidence/history.csv), [style changes](evidence/styles.csv), [whole-run results](evidence/summary.csv) and [original strategy guide](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/tetris/STRATEGIES.md). A quad means a four-line clear. A “well” is a column intentionally left open for a future piece. Columns here run from 0 to 9.

## What the earlier versions were trying to do

I compiled four historical Rust engines and ran them in the current TypeScript host with the same 256 seeds used for confirmation. This holds the host and queue constant. It cannot recreate the whole experience of opening those historical releases. The comparison was designed after seeing the current results.

| Rust engine powering 9-0 | Empty to 500 | Four-line share from empty | Dig 10 | Two rows every 10 |
|---|---:|---:|---:|---:|
| [First basic 9-0](https://github.com/AnganSamadder/z-spin/blob/fd8378d42c724e82b19a5947fcd4b5a8f86f28ef/engine/src/search.rs#L494-L551) | 17 | 98.8% | 1 | 0 |
| [Revised generator](https://github.com/AnganSamadder/z-spin/blob/0320695eb0b814d1f84cd678ca4d357767feac31/engine/src/search.rs#L532-L565) | 0 | 0% | 0 | 0 |
| [Gravity direction fixed](https://github.com/AnganSamadder/z-spin/blob/fceb3085cbcf135245c736f0fa7fca6c92ba60d7/engine/src/search.rs#L532-L561) | 0 | 7.3% | 2 | 0 |
| [Well penalties](https://github.com/AnganSamadder/z-spin/commit/5d6787af0d46efccdaef3b2a7437d1830acef0e7) | 50 | 95.1% | 0 | 0 |
| [Current recovery](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/engine.rs#L46-L88) | 120 | 91.9% | 195 | 3 |
| [Earlier recovery trigger, research only](scripts/replay.cjs) | 246 | 85.6% | 251 | 23 |

The revision titled “resolve unused variable warnings” changed substantial evaluation and movement logic. Several searches used decreasing y to move down. Correcting the sign raised median lifetime from eight to 83 locks even though **neither version finished one 500-lock game**. With well penalties, the median rose to 208. Current recovery raised it to 468.5. A binary win alone would miss the first improvement.

On empty boards, moving from well penalties to current recovery saved 70 games and lost none. **124 of 256 replays were identical** to the previous version. In the ten-row dig, all 195 successes were new. This is a comparison of whole engine revisions. Multiple functions changed. The oldest generator included in-air waypoints as candidates and [projected the piece downward](https://github.com/AnganSamadder/z-spin/blob/fd8378d42c724e82b19a5947fcd4b5a8f86f28ef/engine/src/search.rs#L133-L160) separately. Its raw `WINNER` coordinates can describe a pre-drop pose. Compare outcomes across this history and use target mismatch counts only where the target represents a resting position.

### The smallest useful change

Current recovery looks for an empty cell enclosed on every side. It stores the coordinate and keeps testing it. A buried gap can be costly while still open to one side. A clear can also move a different row into that coordinate. [The enclosure check](https://github.com/AnganSamadder/z-spin/blob/f384b59830e983bf8e849475981af387430aedcb/engine/src/board.rs#L45-L78) treats the floor as open.

The experimental trigger takes one pass over the first nine columns at the start of each decision. Switch to recovery if any empty cell has a block above it, or if the peak reaches 14. Stay for at least four decisions and until three safe observations in a row. A replan after hold belongs to the same decision. It uses the existing recovery weights and otherwise asks for ordinary 9-0, including its internal checks. This is an **overlay**. The 8.2% reported on clean boards counts its explicit requests, leaving any extra internal recovery uncounted.

That change saved 128 empty-field games the current engine lost, at the cost of two it had won. Four-line share fell by 6.3 percentage points. It also left 27 target disagreements in 125,070 locks. Pair the trigger with [the route and geometry fixes](z-spin.md) before offering it to players. The overlay is a cheap improvement, while deeper search did much better under sustained pressure.

## Timing the return

The new styles share a [search](search.md) and [controller](scripts/beam.cjs). Recovery uses the same Survival evaluator for each. Three controllers changed only the circumstances of switching. See the [plan](styles-plan.md).

- **Wait** enters recovery on any garbage, height 14, or a covered hole. Spin permits two holes. Stay for three more safe decisions.
- **Resume** uses the same entry test and returns to the style immediately on a safe decision.
- **Tolerate** allows up to two gray rows under the stack, counts player holes only above them, enters at height 12 and resumes on the second safe decision. The Spin planner still needs a garbage-free board for its special slot search.

With width 12, depth 5, and two random rows every ten locks, **all nine settings finished all 128 games** on seeds 67,001–67,128 at 350 locks. Each cell shows style output followed by the percentage of decisions spent recovering. For wells, output is the share of all cleared lines earned from quads. For Spin it is displayed spin clears per hundred locks.

| Style | Wait | Resume | Tolerate |
|---|---:|---:|---:|
| Right, 9-0 | 2.7% / 84% | 5.3% / 66% | **25.8% / 41%** |
| Center, 6-3 | 1.5% / 84% | 3.7% / 67% | **16.1% / 45%** |
| Spin | 0.81 / 83% | 2.14 / 64% | **2.71 / 4%** |

For **every** matched seed, Tolerate improved the four-line share for both well builders relative to Wait. The mean per-game changes were +23.1 points for Right (paired 95% interval +22.1 to +23.9) and +14.6 for Center (+13.9 to +15.5). Spin gained 1.90 clears per hundred (+1.77 to +2.03). Right switched modes around 9 times per hundred pieces under Tolerate and 16 under Resume. The simpler-looking immediate return caused more switching.

Two qualifications matter.

1. At width 6 and depth 3, Right with Tolerate finished **127/128** on this same pressure, with 16.9% quad share. Wait finished 128 with 2.6%. On the four-row task the respective counts were 124 and 125. Use the deeper setting first.
2. Under four random rows every twelve locks for 200 locks, all nine deeper settings still finished every game. Quad shares with Tolerate fell to **5.9% and 4.5%**. Both well builders spent about 71% of turns recovering. Spin fell to 1.39 clears per hundred. Longer runs and an adversary can still expose a brittle style. The two garbage rows change multiple conditions in Tolerate, so this experiment cannot identify which condition deserves all the credit.

## What to offer a player

Start with four choices backed by distinct measured behavior. Keep the existing names as aliases when loading saved settings. Show the player the current objective and the reason for a temporary change, for example **“9-0 · digging because the right well is blocked.”** Include an automatic mode and an option to practice a specific style. A practice mode can score how often the player stays in style and how quickly they return.

| Style | When it pays off | How to tell it is working | When to give up the plan |
|---|---|---|---|
| Survival / Cheese | High or dirty starts, unpredictable rises | Dig time, oldest unresolved gap, lifetime of the weakest quarter | Always keep searching for living placements |
| Right / 9-0 | Familiar, readable stacking | Right well open, usable consecutive rows, quad line share | Would bury the access route or fail a spawn |
| Center / 6-3 | A second recognizable build with room on both sides | Same tests on column 6, plus stability of the three-column side | Right island becomes unfillable with the known queue |
| Spin | Practice converting setups to actual rotating clears | Reachable offers, successful rotations, singles versus doubles, missed T opportunities | Cannot prove the final rotation, or the setup costs the next safe continuation |

Then add a **match mode** based on [Tempo and the trained version](versus.md). Give each style access to the same safety tests. An attack specialist should sometimes clear garbage and attack in one move. Replacing its entire evaluator with survival at the first gray row makes this hard.

### Three further ideas to test

**A counterpuncher.** Wait while the next burst can be canceled, choose a small clear that buys a tempo when necessary, and send surplus only after pricing the next rise. Test against an always-attacking bot and delayed spikes. Keep the queue visible to both sides.

**A precise, low-input player.** Among similarly safe continuations, minimize actual button changes, rotations and slow descents under the selected handling settings. Report inputs per lock and missed deadlines. Validate with live gravity. This can be valuable even with an average attack rate.

**A setup specialist.** Enumerate short perfect-clear or spin opportunities only when the public queue, legal path and remaining time justify them. Score completion probability over *unseen* bags and compare the fallback position on misses. Do not force a memorized opening into a changed stack. Reject a setup if a slightly different reveal creates a forced loss.

The first two style tables measure behavior. The counterpuncher, input minimizer and setup specialist are proposals. Keep their wins separate from the tests above.
