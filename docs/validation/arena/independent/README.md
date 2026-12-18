# Z-Spin under a second referee

The unmodified [intetrigence arena](https://github.com/seipass/intetrigence/tree/9facacb487e9837e8020e9c5175b10c78b1ffd03) accepted Z-Spin's first choice **40,623 times in 192 games**. That includes 22 placements requiring a half turn and 110 clears involving hidden rows. No forfeits, substitutions or changed spin labels occurred. These are offline compatibility checks. The time budgets, queue handling and scoring differ from the home arena.

Run `node bench/tbp-player.cjs --rules intetrigence` from [tetris](../../../../tetris/bench/tbp-player.md). The flag chooses the external referee's movement, spawn and spin rules at the protocol boundary. Ordinary play and the default offline player keep the local rules. The adapter checks reachability across the entire field. On very high stacks, the ranking can miss good targets deep in a well.

In a [follow-up with 21 rows already filled](high/README.md), a guard against blocked spawns avoided 45 early losses on balance. Only 22 fewer losses remained at the end, with two fewer wins. The following numbers use the original player, which is still the default for this referee.

| Start | W | L | Turn limit | First choices accepted | Response p95 |
|---|---:|---:|---:|---:|---:|
| Empty, depth 8 × width 96 opponent | 96 | 9 | 23 | 38,521 | 6.83 ms |
| 21 rows already filled | 11 | 18 | 3 | 768 | 12.94 ms |
| 12 rows plus four every six turns starting on 10 | 30 | 2 | 0 | 1,334 | 10.79 ms |

The last two series used a depth 4 × width 12 opponent. Starts were repeated in both seats. Turn limits were 600, 80 and 240 respectively. One response took 100.005 ms. Z-Spin ran Tempo at Strong with its default work limit. The opponent had up to 100 ms. A capped game counts separately regardless of who looked ahead.

## Recheck

The [plan](PLAN.md), [raw per-game table](results/games.csv), [aggregate counts](results/results.json), [sample suggestions](results/sample-locks.json) and [source patch](independent.patch) cover this series. The local evidence bundle `dist/evidence/referee-86.tar.zst` has [this checksum](results/referee.sha256). It contains replays, the public transcripts and the checks. A process stopped after 57 complete games in the first series. I kept the partial replay, rechecked all 178 file hashes and resumed on the unfinished seat. The early files and the original 14 timing records survived unchanged.

1. Obtain the pinned checkout linked above. Use Rust with its locked dependencies and Node 24. On Linux, install Bubblewrap. In the upstream checkout, run `cargo fetch --locked` and `cargo build --frozen -j1 --release -p intetrigence-arena --bin arena`. Here the release executable's SHA-256 was `228a8f04e2f873be4af1f3a597d0bb866a43da9077197ef0064de43d781c1cb4`.
2. Set `ARENA` and `S2_SPEC` to the absolute paths of that executable and its checkout's `docs/s2-spec.md`. [check.sh](check.sh) checks the specification bytes. Install the dependencies of [archived v87away](../../history/README.md) with `npm ci` in its `tetris` folder.
3. Run `./check.sh /path/to/v87away /path/to/results`. It reuses complete groups, asks the referee to verify its own replays, replays the protocol conversations through Z-Spin and [checks the proposed cells independently](scripts/grid.cjs). Use a fresh results directory for new games or the extracted `series` folder to check saved games. The runner gives the programs read-only access to the source and runs offline. Use a copy of the results when checking an archive because the referee writes another timing record.
