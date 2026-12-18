# How far past the preview should Z-Spin look?

**A wider first look helped on one batch and mostly disappeared on the next.** For now, the Strong player keeps the original rule. Once it has placed the pieces it can see, it can start each forecast from as many as eight boards per candidate first move. One lucky continuation can be misleading.

## What the planner knows

The next few pieces come from a seven-piece bag. The board, the piece in hold, the visible queue and a public warning are enough to model many ways the game could continue. The planner first checks legal placements for the current piece and hold. On later turns a beam keeps a bounded number of promising fields. In Survival it accounts for the height of a known wave but keeps the new gaps private.

At the limit of the queue the planner estimates the cost of the next piece over the remaining bag. On difficult boards it can go further. It compares several moves on identical hypothetical continuations. They all see the same imaginary pieces and the same imaginary gaps. If a time limit stops a comparison partway through, none of its estimates count.

## Explore, then repeat

These tests use a standalone Rust runner to screen ideas quickly. The baseline uses the v27 Strong search, width 24 in calm positions and up to 64 when widening is active. A cap limits the contribution from long games. Each difference below is in pieces before loss or cap, with the same seed on both sides. The 95% intervals resample whole seed pairs. This is a development log with many candidates. None of these intervals adjusts for the number of ideas tried.

| Change and mode | Seeds | Cap | Difference | 95% interval |
| --- | ---: | ---: | ---: | ---: |
| Hand off one piece earlier, Torrent | 60 | 1,500 | −194.8 | −311.7 to −90.0 |
| Hand off two pieces earlier, Torrent | 60 | 1,500 | −354.0 | −465.9 to −251.8 |
| Start from up to 20 boards, Torrent | 288 | 1,900 | +120.5 | +56.8 to +192.2 |
| Same change, four rows every seven pieces | 288 | 1,900 | +47.5 | +14.7 to +83.0 |
| Repeat with 20, Torrent | 160 | 1,800 | +30.8 | −53.6 to +116.0 |
| Repeat with 20, Survival | 160 | 1,800 | +17.5 | −50.3 to +84.9 |
| Repeat with 20, Blind survival | 160 | 1,800 | +4.4 | −63.0 to +74.9 |

The repeated Torrent control averaged 787.3 pieces. Keeping all 64 possible starts added 75.4 pieces there, with an interval from −16.9 to +165.4. It lost 10.6 in Survival and 20.6 in Blind. The shortest quarter of Blind games averaged 560 pieces with 20 starts, 540 with 64 and 522 in the control. No one setting won consistently.

In a second experiment I widened the intermediate beam by half and then trimmed it back. One variant limited the first pass to twelve boards per held piece. Compared with 20 starts alone, it added 54.3 pieces in Torrent and 32.5 in four-every-seven. Both intervals included zero. Favoring progress on digging helped in four-every-seven and hurt in Torrent.

The `reserve` check separates these two ideas on 160 more seeds per mode. The limit per held piece lost 24.4 pieces in Torrent, 13.7 in Survival and 72.2 in Blind against the original player. Combining it with 20 starts gained 38.4, gained 18.2 and lost 0.8 respectively. All six intervals included zero. In Blind the shortest quarter fell from 605 to 554 even with both changes. I kept the original search.

I also tried announcing hypothetical gaps to the continuation the instant the wave rose. This cost 85 pieces in four-every-seven. Spending extra work to keep more options at the handoff brought the estimate back to a loss of just 1.5 pieces. The main queue still used only the public warning. The exercise did not justify exposing the search to a guess sooner.

## Learning directly from lifetime

I kept the legal moves fixed and let game length decide which field features to reward. Each training round played the original score, the current estimate and fourteen pairs of opposite changes. Every comparison shared the same twelve seeds on each of four pressure schedules. Early rounds used a small beam. The last eight rounds used a width of 16, rising to 32 on dangerous boards. The objective gives a short game a strong vote, with a cap on the influence of any one bad seed. Over 42 rounds the [training run](training.json.gz) played 60,480 games and 18,480,633 placements.

I froze the current and smoothed weights after rounds 18, 34 and 42. The `ml1`, `ml2` and `ml3` games used the full Strong search on different seeds. The smoothed round-34 weights bought 62.9 pieces in Torrent, but cost 69.6 in Blind. The final round's current weights gained 16.6 in Torrent, lost 4.8 in Survival and gained 2.2 in Blind. All three intervals included zero. I kept the earlier field score.

Run `python3 check-training.py` to recompute every training objective, verify continuity and compare the six saved vectors with the ones used for validation. The [trainer](fit.py) records the update rule. To repeat training, extract the simulator archive in a scratch directory, build variant D with `cargo build --release --locked --example survival` and put its executable in a separate working directory under the name `D`. Run `python3 /path/to/fit.py training 4` from that working directory. I used NumPy 2.5.5. Different linear algebra libraries can change the direction of sampled perturbations. Each generation in the compressed record contains all thirty vectors and all 1,440 game lengths.

## Spending spare work

With two to four previews the known search ends earlier. I tried using those savings to widen it, test extra hypothetical continuations or do both. The combined option raised average length in Survival by 9.7, 48.2 and 87.6 pieces respectively on 96 matched seeds per preview count, capped at 1,200. In Blind, it gained 51.2 with two previews and lost 7.8 and 47.3 with three and four. At four previews it cost 65% more evaluations in Survival. I left the narrower search in place. Use `midcheck2`, `midcheck3` and `midcheck4` to inspect these pairs.

Another idea was to look much harder only at apparent dead ends. In `esc1` a second beam kept up to 128 states per step and followed complete movement paths on every layer. In 640 game pairs it tried again 2,420 times, found a deeper surviving line 22 times and changed the first move ten times. Only seven games lasted longer. Over 160 ordinary Survival seeds no game changed length. A single exception might still make a good rescue puzzle. The test gives little reason to spend that much time on every urgent decision.

In the first Max experiment, `maxi`, each candidate played the same 80 Torrent seeds with a 1,750-placement cap. Nine simulated layers beyond the queue cost 252.5 pieces on average. More scenarios at the original six layers looked promising, with 29 games reaching the cap against 12. Its estimated gain of 132.9 pieces had a paired interval from −21 to +281. The repeat used 192 new seeds per mode, 237701 through 237892, with a cap of 2,400 pieces. All contenders saw the same hypothetical pieces and garbage gaps. We rounded the minimum number of scenarios up to a multiple of the number of remaining pieces in the bag. A bag with five possible next pieces therefore took five trials in the control and ten in the candidate. The game seed was unavailable to the search.

| Max on the earlier quarter turns | Minimum 3 | Minimum 7 | Paired change and 95% interval | Shortest quarter | Reached cap |
|---|---:|---:|---:|---:|---:|
| Torrent | 1,164.8 | 1,393.6 | +228.9 [92.7, 361.8] | 414.7 → 472.2 | 28 → 38 |
| Survival | 1,981.5 | 2,085.7 | +104.2 [28.3, 185.0] | 871.4 → 1,143.0 | 126 → 144 |

The cost matters. Torrent went from 101,472 to 160,809 expansions per placement. Survival went from 83,406 to 126,378. A timed player can finish the smaller comparison first, then use its answer if the extra work runs out of time. A partial vote would favor whichever candidate happened to be first.

## Digging through nearly full rows

A stack can have one empty square directly above the next garbage gap. Should a bot treat that row like a continuation of the trench? In `cover1` we mixed in 65% of the score from temporarily treating up to four consecutive nine-cell rows as garbage. This bought 15.7 pieces in Torrent and 22.8 under an irregular hidden schedule on 72 seeds. Both intervals crossed zero.

On 240 new seeds in `cover2`, the same move lost 32.9 pieces in Torrent [−83.0, +20.6]. Combining several promising changes lost 55.0 [−101.1, −8.6]. I kept the existing score. The archive covers 30,224 screening games and 24,964,631 locks, separate from the training games above. The results describe the historical rule tables in the supplied simulators.

## Check the evidence

The [settings](settings.json) list all arms in order. The first arm of each study is its control. `shape`, `assess` and `taper` explore layer width, depth, forecast weight and candidate count. `starts` separates starting width from score smoothing. `branches` is the repeat. `variety` and `reveal` use 20 starts in their controls. `ml1` checks two learned weight vectors after eighteen generations.

The [per-game results](results.csv.gz) contain the stop reason, placement count, clears, digs, holds, forced moves, work counters and a digest of the game. The [report](report.py) verifies seed coverage, rejects duplicates and recomputes the intervals and shortest quarters using the Python standard library.

```sh
cd docs/validation/frontier
python3 report.py starts branches
python3 report.py
python3 reproduce.py starts --mode torrent --arm open --limit 2
```

The [reproducer](reproduce.py) takes Python 3.12+ and a Rust toolchain with Cargo. It builds the relevant [research source](simulators.tar.gz) in a temporary folder and compares every saved field. It defaults to one game per arm and mode. I rebuilt the B, D, E and F runners from this archive and compared eight selected games, including 7,510 placements. They matched.

The simulator checks legal locks, clears, rises and spawns. It skips rendering, input replay, worker deadlines and the TypeScript proof. Before screening, I matched the starting policy against full games in the TypeScript host, including hold counts, cleared lines, spins, rejections and total search work. Any decision to change the released player needs a separate run with real inputs and new seeds.
