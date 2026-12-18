# What happens when the best move arrives late?

At 30 pieces a second there are only 33 milliseconds between locks. The first answer from the worker has to be playable. If the full answer arrives before the first input commits the move, the game can still take it.

I tried giving that first answer more time to think. The final choice at this stage was a beam 24 positions wide before the most expensive Survival searches. With a very short queue it still tries possible draws. In a fresh test on ten paired seeds with sixfold CPU throttling, that change brought the commands closer to the full solve on both the zero-preview and one-preview boards.

| Max at 30 pieces/s | Exact commands before | Exact commands after | Median speed before → after |
|---|---:|---:|---:|
| Blind, no previews, normal CPU | 1,210 / 1,211 | 1,211 / 1,211 | 30.00 → 30.00 |
| Survival, one preview, normal CPU | 1,338 / 1,339 | 1,339 / 1,339 | 30.00 → 29.99 |
| Blind, no previews, 6× | 1,199 / 1,252 | 1,211 / 1,211 | 29.80 → 29.94 |
| Survival, one preview, 6× | 1,167 / 1,242 | 1,333 / 1,339 | 29.92 → 29.52 |

These are the 80 games in [warm65](warm65.json), v64 against v65w, seeds 1235001–1235010. The benchmark asked for at most 150 locks per game. Different moves led to different boards and sometimes earlier losses. A stronger first answer can agree with a full solve even when the deadline expires. In the last row the new player took its provisional move 152 times and differed from a full solve only six times. That agreement came at a small cost in speed.

For every recorded position I gave the untimed solver the same board, visible pieces and pressure information the player saw, then compared the actual commands. That measures how faithfully the game plays at speed. It doesn't establish which player survives longer, or whether a slower device can sustain 30 pieces a second. All runs used headless Chromium at 1320 × 830 with reduced motion. The CPU setting is Chrome's emulated slowdown. Frame intervals exclude the initial warmup. Command checks include the opening.

## Earlier trials

- [part46](part46.json) let Rust return extra partial search results. Under load on Survival they matched 756 and 745 commands per 900, against 735. Neither approach was compelling enough to keep.
- [fast47](fast47.json) tested a different clock for committing moves. It gained under load but reduced normal-speed agreement on Torrent to 1,130 / 1,200. I kept the original clock.
- [warm48](warm48.json) compared provisional widths 24 and 48 on five previews. At 6× on Torrent, exact routes went from 910 / 1,272 to 1,525 / 1,800 and 1,569 / 1,800. At normal speed, 24 matched 1,754 of 1,800 and 48 matched 1,735. I used 24 before the widest search.
- [warm53](warm53.json) and [warm58](warm58.json) tested using the same idea for smaller Max beams and shorter queues. The short-queue result warranted a separate confirmation. Expanding it to all Max searches had a weaker case. On Torrent at normal speed it could add work and lose agreement.

## Check the 662 recordings

From this directory, run `node check.cjs` to match each [saved game](recordings.json.gz) to its settings and verify the counts. Each study has a JSON configuration and a compressed JSONL row per trial. [The runner](deliver.py) alternates the order of the builds for each seed. The archived timing values are observations from the study machine.

To repeat the position-by-position comparison on all 95,363 locks, rebuild the historical player with [the control script](../../interior/controls/rebuild.sh) in a new directory. That script installs the dependencies. Then run `node check.cjs --play /path/to/controls/v45i/tetris`. These studies changed timing and how the first answer was chosen. The fixed-work reference for these boards stayed the same. Later versions of Survival can choose different moves.

To measure the present build instead, run this from `tetris` after building. Use a new filename for each recording.

```sh
node bench/live.cjs --mode blind --profile Survival --quality max \
  --previews 0 --seed 1235001 --pps 30 --limit 150 --cpu 6 --replay trial.zspin
```

