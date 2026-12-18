# The cheapest board can be dangerous to reach

On 512 fresh starts, the revised Survival player lasted **648 pieces longer in Torrent** and **326 longer in Blind** on average, counting at most 5,000. The ordinary Survival result was inconclusive. I enabled the change only for those first two modes at Strong with five previews.

Try **Replays → Two ways to play → Blind · Turn on 94**. It came from the worst Blind regression I found.

I tested Max separately. With a full five-piece preview, [Blind gained 180 pieces on one set of deals, then 143 on another](max/README.md). I kept its fitted costs. [Torrent](widest/README.md) missed its acceptance threshold and keeps the earlier costs at Max.

## One T, two endings

On seed 1284357 the old player reached 5,000 and the candidate lost on 102. I tried all 51 legal landings on the final turn. None survives. The two-turn tool also found room for at most six rows. Seven arrived.

Rewind to the T on 94. Turn it left and you clear a single. Turn it right and you also clear a single. Both give you eight rows to spare. After five new rows land on 97, A has four free and B has only two. Which would you take?

On 102, B can shift the Z left and clear two rows. That leaves room for eight. A has room for six. The new recording follows B through 110, when we stop with a live board. The ghost challenge starts at the same decision on piece 94. It takes the route you actually play, so you can try a third answer.

* [A](confirm81/1284357-carry.zspin) and [B](confirm81/1284357-saved.zspin) work in the game. [All three failure cases](confirm81/replays.tar.gz) include the previous player's recording and saved alternatives. In Torrent the escape starts at 175, 32 turns before the original loss. In ordinary Survival it starts at 85, 26 turns before the loss.
* The [diagnosis](confirm81/diagnosis.jsonl) comes from [enumeration, replay and review](examples/branch.cjs). The reviewer can look back through a recorded failure. The live engine cannot. A successful retry does not prove that this was the first mistake or that the alternate would reach 5,000.
* The [lesson patch](turn.patch) reads the pre-clear cells from verified replay locks. A hold can change the piece itself. The comparison uses a separate position so drawing an outline never advances the cursor. In imported survival pairs with a finished A and a distinct first choice, the same button starts a ghost challenge at the fork.

[The longer rematch](visible/README.md) applies the same question to visible waves. The new player reached the Torrent limit more often, but we couldn't rule out shorter average runs.

## The held-out games

These [decisions](PLAN.md) were written down before the 512 confirmation starts. Each game used the real Rust WebAssembly planner, a five-piece public queue, its normal Strong preset, reuse and the TypeScript rules. There was no wall deadline. Results compare v80p with v81pace. The [confirmation files](confirm81/results.json) cover 3,072 games, 9,494,988 verified placements and 31,061,814 commands. No search was interrupted. No substitute landing was needed.

| Mode | Mean pieces before → after | Gain, 95% paired interval | Shortest quarter, mean | Alive through 5,000 | Longer / tied / shorter |
| --- | ---: | ---: | ---: | ---: | ---: |
| Torrent | 1,913 → 2,561 | +648 [469, 828] | 526 → 671 | 30 → 90 | 317 / 9 / 186 |
| Blind | 2,973 → 3,299 | +326 [178, 473] | 668 → 773 | 151 → 198 | 203 / 178 / 131 |
| Survival | 3,860 → 3,938 | +78 [−56, 214] | 1,301 → 1,461 | 280 → 300 | 139 / 264 / 109 |

Intervals resample whole pairs 20,000 times. They apply to the individual modes. The shortest quarter is calculated separately for each build. Dying on move 5,000 adds 5,000 to the average but does not count as surviving the cap. A live game can differ if a late response misses the input deadline. The earlier [96-start trial](carry81/results.json) informed selection and is excluded above.

## What changed

Most moves are judged on how good the field looks at the end of the search. For two fields with the same final cost, prefer the one that stayed safer along the way. I charged one twelfth of each earlier field's standalone cost. Earlier charges stay in the running total only once. The cache stores the field price separately, so the same surface can be reached by two routes with different costs.

I also changed how we score the board. A gap under a roof is sometimes reachable with a sideways move. The engine gives more credit for an opening with two clear columns beside it. It weighs the next garbage gaps, the depth of a narrow well and what remains in hold. A J or L can thread into either corner depending on rotation. An O needs two adjacent gaps. The [exact price changes](selected.patch) apply to both the fast evaluator and its fallback. Search width and depth, legal movement, queue visibility and timing stayed fixed. Average placements evaluated per decision fell from 33,071 to 31,890 in Torrent and from 18,670 to 17,579 in Blind.

The training run used 44 rounds of 12 paired perturbations and two controls on shared seeds. Each round tried changes in opposite directions, using a square-root score for the fraction of the limit survived. That gives a rescue from 50 to 500 a bigger say than a change from 4,500 to 4,950. The four schedules include Torrent and three stress tests, two with the warning hidden. All told, the [training data](lab/training.tar.gz) contains 59,904 games and 39,611,358 simulated locks. The optimizer and its hard bounds are in [train.py](lab/train.py).

I picked the smoothed weights from round 33 on development deals. In the 64-start Torrent comparison, the original averaged 1,673, a refit alone 2,236 and the refit plus the route charge 2,298, capped at 3,200. The study tests the **combination**. It does not show that the extra charge, or any single refitted weight, would account for the held-out improvement on its own. On another 128 starts, the final round, its average, and a mix of both rounds showed no clear gain over the choice already frozen. I kept round 33.

## What I turned off

In Blind a wave can arrive after five to fifteen moves. After ten quiet turns we still do not know its size or exact date. I tried charging for possible fatal waves, using only time elapsed since the last rise. A hard safety price cut 624 pieces off the average of 64 development starts. A gentler one helped by 254 on the next 256. It looked convincing enough to try on [768 new pairs](BLIND.md).

In the [new trial](quiet84/results.json), 335 runs reached 5,000 instead of 313. The worst quarter improved from 825 to 875. The mean gain was **63 [−13, 139]**. The interval includes zero so I left it off. Seed 1582689 fell from 5,000 to 221. On 1582282 it was the other way around, from 29 to 5,000. The [shorter-queue test](timing/PLAN.md) and [search-width test](width/PLAN.md) are separate comparisons.

An early port also tried to price the danger past the six-step horizon used in training. Four game totals matched, but [six decisions](lab/horizon/mismatch.json) differed. The [corrected port](quiet.patch) matched the simulator before the new trial started. I preserved [the first attempt](lab/horizon/tail.patch) to make the mistake reproducible.

## Recheck the evidence

Use [the local version archive](../../history/README.md) for the starting trees. The commands below assume this directory is the working directory. They require Python 3. For the native check I used Rust and Cargo 1.100.1, dependencies already cached by Cargo, and NumPy 2.5.5. Local compiler and math library changes can affect the binary or the sampled perturbations.

```sh
for series in carry81 confirm81 quiet84; do
  python3 report.py "$series" | cmp - "$series/results.json"
done
```

To reproduce the training steps and native analysis, make an empty scratch directory, enter it and run `bash /path/to/lab/rebuild.sh /path/to/v80p`. Set `PYTHON` to your NumPy environment if needed. This rebuilds all four tools, checks each binary digest and uses the original lengths to repeat every optimizer update. It also checks 16 [development plans](lab/development.tar.gz) spanning 17,888 games and 25,849,395 simulated locks. A 36-game control recheck matches 44,241 placements. Adding `--fresh` in a new directory reruns the simulations. Only elapsed seconds may differ in the checked CSVs.

For the browser engine, [rebuild.sh](rebuild.sh) makes v81pace and v84clock from a scratch copy of v80p. Provide the matching dependencies under `tetris/node_modules` for each snapshot. To repeat a paired series, put [matched.py](matched.py) and its [schedule](confirm81.json) in a sibling of `builds/`, with both compiled versions in `builds/`. From that sibling run `python3 matched.py confirm81 2`. It accepts completed blocks after checking seed, length, interruptions and every placement. The two interrupted clock batches retained the original files, and all complete rows and partial prefixes matched on resumption apart from elapsed times.

For the integrated game, [combine.patch](combine.patch) adds both experiments to v85save. The [diagnostic fix](../../diagnostics/copy.patch) and [independent arena adapter](../../arena/independent/independent.patch) come next. [gate.patch](gate.patch) removes the ordinary Survival experiment, then the [lesson](turn.patch) and [removal of the five-preview clock](unclock.patch) give v90price. [combine.sh](combine.sh) repeats those edits from v83line with dependencies installed. It reproduced the standalone HTML byte for byte. The [projection check](projection.cjs) compares the shipped prices, legal routes and visible continuations on the same public positions. From v90price's `tetris` directory, run `node /path/to/projection.cjs /path/to/builds blind,torrent` with v81pace, v83line and v84clock available as siblings. [The resulting counts](projection-v90price.jsonl) cover 7,952 answers and 32,522 replayed steps.

## Blind with a shorter queue

The same [check for losing rises](timing/README.md) passed at three and four previews with the standard evaluator. It added 198 and 179 pieces on average. The combined v92live build uses the clock only in those two settings. [One patch from v83line](merged.patch) includes the selected changes through v92live. Rebuild WebAssembly before checking [these signatures](timing/v92live.sha256).

A [follow-up on search width](width/README.md) found gains in Torrent with three and four previews and Blind with three. It also measured what the extra work costs in the browser.

[Valuing the held piece](hold/README.md) tested 20 choices on two schedules. The winner in the harsher game failed to carry over to ordinary Blind survival.

At [two previews](two/README.md), letting the next reveal choose between continuations helped some deals and cut others short. The evidence fell below the threshold for changing Strong.

## Blind with all five previews

For [Strong](aftermath/README.md) the danger of a wave includes the next five placements if you live through it. For [Max](max/README.md) the useful change was to how much we charge for the boards on the way to a promising finish. Neither player sees the future wave. On both settings some new games ended earlier.

