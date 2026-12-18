# Which moves made it to the board?

Each version plays the same deal in desktop Chromium, then replays its own positions without a clock. The tables count actual commands that agree with the engine's first choice in that replay. When the live player takes another move, all subsequent comparisons start from that new position. The results measure delivery within a deadline. See the individual strength tests for effects on lifetime and speed.

Each pairing uses four seeds at 30 pieces per second, with and without simulated 4× CPU slowdown. This includes the cost of starting a new game. Each game runs alone in its own browser. See the [order and review criteria](PLAN.md). A backup move can be perfectly legal. A late message can also arrive after the full plan is already in use. Counts for late answers, backups and different inputs can overlap. No tests here used physical mobile hardware.

## Blind with five previews at Max

The [change to how we value early boards](../../field/path/max/README.md) kept all 720 decisions at the normal clock. Under slowdown, all five uses of backup moves across both builds occurred on cold starts. All 16 games and all 2,880 locks verified. No check needed a follow-up under the original criteria. These short samples cannot establish that one build delivers more often.

| Chromium | Original agreement | Updated agreement | Original median pieces/s | Updated median pieces/s |
|---|---:|---:|---:|---:|
| Normal | 720 / 720 | 720 / 720 | 30.00 | 29.91 |
| 4× CPU slowdown | 717 / 720 | 718 / 720 | 29.99 | 29.95 |

[Paired recordings](max/records.jsonl.gz) · [Summary](max/summary.json) · [Search settings](max/spec.json)

## Blind with five previews at Strong

The [five-piece estimate](../../field/path/aftermath/README.md) matched the untimed player just as often at both speeds. The six backup moves came on the first placement. Under slowdown the worker delivered four late answers on the old player and five on the update. All 2,880 placements verified. No player needed an alternative target.

| Chromium | Original agreement | Updated agreement | Original median pieces/s | Updated median pieces/s |
|---|---:|---:|---:|---:|
| Normal | 720 / 720 | 720 / 720 | 29.91 | 29.91 |
| 4× CPU slowdown | 717 / 720 | 717 / 720 | 30.00 | 30.00 |

[Paired recordings](risk/records.jsonl.gz) · [Summary](risk/summary.json) · [Search settings](risk/spec.json)

## Sprint with five previews at Strong

The [updated endgame](../../styles/specialists/sprint/entry/README.md) verified on all four deals at both clocks. The older player needed 101 pieces on one deal in each condition. Every other run ended in 100. At the slower clock, the updated player used two cold backups. One chose the same route as the full player. No search reported an interruption or an alternative target. The 1,602 placements include the complete opening of each race.

| Chromium | Original agreement | Updated agreement | Original median pieces/s | Updated median pieces/s |
|---|---:|---:|---:|---:|
| Normal | 401 / 401 | 400 / 400 | 29.91 | 29.90 |
| 4× CPU slowdown | 400 / 401 | 399 / 400 | 29.96 | 29.97 |

[Paired recordings](race/records.jsonl.gz) · [Summary](race/summary.json) · [Search settings](race/spec.json)

## Check a comparison

From this folder, substitute `risk` or `race` for `max` to check the other two studies. Run `node clock.cjs check max` and `python3 results.py max` to check the saved statistics. To audit the recorded inputs, set `ZSPIN_VERSIONS` to the folder containing the two [archived builds](../../history/README.md) with dependencies installed, then run `node clock.cjs audit max "$ZSPIN_VERSIONS"`. To time fresh games, build each site's assets first, create an empty output directory and copy just the study's `spec.json` into it. Then use `node clock.cjs run ./new-results "$ZSPIN_VERSIONS"`, substituting that new directory. Processor speed, scheduler decisions, worker startup and browser version all affect timing.

