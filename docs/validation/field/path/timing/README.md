# Counting the quiet pieces

Blind survival now takes account of how long the stack has stayed still when Strong Survival can see three or four previews. The last rise is public. The next one stays hidden.

The [five-preview trial](../BLIND.md) gave an uncertain benefit. At two previews the early gain shrank to 40 pieces in the new games. I left both of those settings alone. Quick, Max, recovery from another style and other modes also keep their old choices.

## 512 new games per setting

Each build had the same [deals](age87.json), capped at 3,500 placements. Six batches gave 3,072 games, 5,624,850 verified locks and 18,314,080 inputs. There were no illegal moves, fallback targets or interrupted searches. The [plan](PLAN.md) set the tests before the runs. The intervals are 98⅓% paired bootstrap intervals to allow for three comparisons.

| Previews | Previous mean | With timing | Gain and interval | Shortest quarter, before → after | Reached 3,500, before → after |
|---:|---:|---:|---:|---:|---:|
| 2 | 1,428 | 1,468 | +40 [−62, +143] | 272 → 309 | 58 → 60 |
| 3 | 1,794 | 1,992 | +198 [+92, +305] | 382 → 415 | 107 → 145 |
| 4 | 2,063 | 2,242 | +179 [+70, +290] | 438 → 506 | 162 → 200 |

Three previews gave 192 longer games and 116 shorter. Four gave 169 longer and 100 shorter. On seed 1590458 with four previews, the new player lost on piece 216 and the old one lasted to the cap. On 1590214 it went from 46 to 3,500. [Full results and exceptions](age87/results.json).

## What the clock knows

The gap between waves is 5 to 15 locks. Fourteen quiet locks leave one possible arrival time. Four quiet locks leave eleven. At each step through the first six placements, the planner counts which of the seven possible wave sizes would overflow the board or block a known spawn. It charges 600 units per losing size divided by the number of remaining arrival times. The price depends on the path to the board, so it is recalculated outside the landing cache. A warning, a hidden random draw or the actual scheduled rise would give the engine an advantage a human cannot have. No such value crosses this interface.

The [study](medium.patch) compares v86tools and v87time. The [release change](adopt.patch) applies on v90price. It limits the clock to the two confirmed settings, checks the public age on proof and replay, and switches it off during retrospective rescue searches. The Rust and TypeScript builds must travel together.

## Recheck

From this folder, run `python3 ../report.py age87` and compare with [the saved result](age87/results.json). To repeat the games, place [the two archived builds](../../../history/README.md) with their dependencies under `builds/` beside a new `suites/` folder. Copy [matched.py](../matched.py), [report.py](../report.py) and [age87.json](age87.json) into that folder and run `python3 matched.py age87 2` there. The development checks paired native and WebAssembly output on four starts each at [two](v87time-n2.jsonl), [three](v87time-n3.jsonl) and [four](v87time-n4.jsonl) previews. The [integration check](projection-v92live.jsonl) compared 7,952 choices and replayed 32,522 follow-up placements. Run `node /path/to/projection.cjs /path/to/builds blind,torrent,timing` from the v92live `tetris` folder with the earlier archives installed. Timings vary by machine. Each decision here had a fixed search budget and no live deadline.
