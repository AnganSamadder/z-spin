# When does the new Versus player win?

The [newest comparison](later/README.md) adds 5,504 games. The revised Versus player improved with the attack meter visible or hidden.

The first change to Versus scored **63.7%** against the previous build in turn-based Duel. Across the same 512 seeds, hiding the incoming meter brought the score to **49.9%**. Both builds had to play without the meter in that trial. It matters when comparing results with [external opponents](../arena/README.md), whose protocol omits the same information.

Versus now rewards rows sent more than rows canceled and pays a smaller bonus for speculative combos. It can also see more vertical T finishes beside a wall or under a roof. On the primary Duel test it credited 23,697 spins versus 14,080, sent 153,055 rows versus 108,139, and took 61,212 rising rows versus 76,755. The search evaluated 0.68% more placements. The attacks themselves still follow the same rules.

## Integrated builds, December 13

Each row compares the same two WebAssembly engines. The host, queue settings, pressure rules and controls are identical for both seats. Both use Strong with deterministic search limits, no deadline and no reuse. For each seed the engines play again with seats exchanged. We stop at the first defeat or 350 turns. Live duel runs at five placements a second per player with a 70-second limit. Draws include simultaneous defeats and the time or turn limit. A win earns one point and a draw earns half. The 95% intervals use 10,000 resamples of whole seed pairs.

| Mode and public information | First seed | Seeds | Wins / draws / losses | Points | 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Duel, 5 previews](battle.jsonl.gz) | 265001 | 512 | 494 / 317 / 213 | 63.72% | 61.33–66.11% |
| [Duel, 5 previews, no meter](hidden.jsonl.gz) | 265001 | 512 | 456 / 110 / 458 | 49.90% | 46.92–52.88% |
| [Live duel, 5 previews](rush.jsonl.gz) | 265601 | 384 | 245 / 453 / 70 | 61.39% | 59.18–63.61% |
| [Duel, 2 previews](view2.jsonl.gz) | 266501 | 256 | 329 / 51 / 132 | 69.24% | 65.43–72.95% |
| [Duel, no previews](view0.jsonl.gz) | 266501 | 256 | 230 / 2 / 280 | 45.12% | 40.92–49.41% |

All 3,840 games completed with 1,473,964 verified locks and 4,904,977 commands. The primary question was Duel with five previews. The short-preview and hidden-meter tests investigate the limits of the result. Counting every comparison as an independent confirmation would overstate the evidence. The new policy actually **lost ground with zero previews**. In these builds an empty hold stays empty throughout that setting.

The estimated advantage of showing the meter was 13.82 percentage points (95% interval 10.16–17.53). The estimate tracks a *change in the relative result* when the same information is available to both engines. It cannot tell us how either would fare against an unrelated opponent. We resampled all four games from each seed together.

## Recheck the numbers

From `tetris`, run these against the archived results. Each record contains binary hashes, outcome, seat statistics and command digests. The records cannot play the controls back. Recreating a trajectory requires the corresponding binaries and host code. Both binaries used the same WebAssembly interface.

```sh
d=../docs/validation/versus
for series in battle hidden rush view2 view0
do
    node bench/selfplay.cjs "$d/$series.jsonl.gz"
done
node bench/change.cjs "$d/hidden.jsonl.gz" "$d/battle.jsonl.gz"
```

The candidate SHA-256 was `9f2be99eaf42988354ce250538993407995662633024404f411b3790167fccd6`. The earlier engine was `170a3bc9f3016e5d36398d6ff52d6e0caafe837a320c14067c5d4f52b8fcf8ff`. Use [the paired harness](../../../tetris/bench/arena.md#compare-two-z-spin-builds) to test later revisions.

## What happens after the fifth preview?

The v26 Versus player won 378 of its 512 Strong Duel games against v25, drew 47 and lost 87. With the incoming meter hidden, it still won 368 of 512. Both searches knew five previews and neither received private queue information.

After working through the visible pieces, v26 plays the leading moves through several possible continuations. The alternatives face the same possible draws from the remaining bag, and the same hypothetical holes when rows rise. They can choose different replies. If the extension misses its deadline in a real game, the last complete choice remains available.

I kept the rules, seat swaps and point system above. Work here means placements evaluated by v26 divided by placements evaluated by v25 across both seats. The last two series use width 32 for v26 and 48 for v25 to bring those counts closer. The game clock never cuts off the search in these runs. Live duel uses a simulated clock. This is a test of the decisions under those search limits. For actual time limits see [the external matches](../arena/README.md).

| Setting | First seed | Seeds | Wins / draws / losses | Points, 95% interval | Work |
|---|---:|---:|---:|---:|---:|
| Strong Duel | 270001 | 256 | 378 / 47 / 87 | 78.4% [75.1, 81.6] | 1.58× |
| Strong hidden | 270257 | 256 | 368 / 13 / 131 | 73.1% [69.3, 76.8] | 1.56× |
| Strong Live duel | 270513 | 128 | 174 / 65 / 17 | 80.7% [77.1, 84.2] | 1.60× |
| Max Duel | 270641 | 128 | 198 / 12 / 46 | 79.7% [74.6, 84.4] | 2.31× |
| Max hidden | 270769 | 128 | 212 / 0 / 44 | 82.8% [78.1, 87.1] | 2.25× |
| Max Live duel | 270897 | 128 | 184 / 52 / 20 | 82.0% [78.3, 85.5] | 2.35× |
| Narrower Duel | 271025 | 192 | 233 / 50 / 101 | 67.2% [63.0, 71.4] | 1.04× |
| Narrower hidden | 271217 | 192 | 260 / 7 / 117 | 68.6% [64.1, 73.2] | 1.03× |

The host verified 817,399 placements across these eight series. The records show no alternate-target fallback. To recalculate the results, run this from `tetris`.

```sh
for f in ../docs/validation/versus/v26-*.jsonl.gz
do
    node bench/selfplay.cjs "$f"
done
```

Each archive records the two WebAssembly hashes. The next revision, v27, changed how quickly a board is scored. Its [equivalence checks](../latency/README.md#scoring-the-same-field-faster) use the v26 binary as the control.

## When more attack costs games

I kept the existing Versus policy after testing a new one with the corrected half turns. The proposed player sent more, but the case for changing what people play was weak. In 4,800 five-preview Strong games with a visible meter it earned 50.96% of the available points (95% paired interval 49.72–52.21%). With a hidden meter it earned 51.28% (49.90–52.71%). Pooling the two in the first round put the lower bound just above 50%. A separate 4,800-game repeat gave 51.29% (49.97–52.64%). At two previews it managed just 34.51% visible and 36.59% hidden. All of these trials used identical schedules for the two seats. Draws count for half a point.

The [experiment archive](attack42.tar.gz) includes the rejected patch, development history, 21,600 frozen games, resampling code, failures and the timing protocol. Extract it and run `sha256sum -c SHA256SUMS` inside `attack42/`. The historical scripts target the December 13 v42s snapshot. The reference build path in those scripts describes the original machine. The archived game records can be scored without compiling that build.

One match found a real problem in the reader. Both players survived to the 2,625th frame at eight pieces per second, each with 348 locks. For seed 775129 the time budget ran out before either player reached the 350-piece target. The [reader](../../../tetris/bench/selfplay.cjs) now records the end time and checks it against the same 60 Hz clock as the referee. [The original pair](../../../tetris/bench/fixtures/frame-draw.json) still counts 698 verified locks for each player across the two games. A draw without clock evidence still needs the original lock count.

