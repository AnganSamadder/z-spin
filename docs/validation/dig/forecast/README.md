# Dig through the last gray row

**With no previews, Strong finished Dig 16 in 4,093 of 4,096 games.** The previous release finished 4,085. On completed boards the mean fell from 47.17 to 38.51 pieces. With five previews both players cleared all 4,096 boards across Dig 10 and Dig 16. Strong saved 0.62 and 1.05 pieces per game respectively.

## Play the difference

Open **Replays → Open replay file** and choose [the loss](examples/ceiling.zspin) or [the escape](examples/through.zspin). Both start on Dig 16 seed 1204265. Set previews to zero to practice with the engine's information.

At piece 18 of the losing game the Z cannot lock in view. All 68 landings considered across the active and held pieces put at least a cell above the ceiling. Looking back with the next pieces visible, the previous T could have set up a way out. The player had no way to know which piece was next. In the second recording the engine compared multiple possible draws before the field got that high and finished on piece 41. This example came from development. It is outside the test series below.

## What changed

1. **v54i** is the earlier Dig player. It already takes an immediate win, including a final clear that leaves no room for another spawn. Its provisional search remains available.
2. **v59** considers placements under ledges during later locks. It discounts the price of a held piece while it still has a known queue to work with. After the first move, different draws can use different replies to that move. A winning layer can stop once a parent produces a finish. At Strong with five previews the engine spends more work on layers two and three, then narrows the frontier before forecasting.
3. **v62d** compares promising moves on the same hypothetical pieces. Each possible next draw gets the same number of trials. The player knows the public seven-piece bag and can deduce the final missing shape. It has no access to the hidden queue or the seed. A trial stops when the last gray row disappears. A predicted finish counts only in that trial. The game still checks every actual drop.

The extra work applies to **Survival** at Strong and Max in Dig 10 and Dig 16. Quick and emergency switches from other styles keep their original budgets. On the earlier [L and S example](../../../../tetris/test/dig.test.cjs) the original player looked five moves ahead and missed a two-piece finish. The new player finds the L, clears one row, then checks the S again against the actual remaining board.

## Paired results

Each row uses the same seeds across three WASM modules. We compared the initial and final players on 12,800 boards each, and played every board once more with the intermediate player. All **1,141,642** locks in the 38,400 games passed the host check. No search was interrupted and no secondary target was needed.

These means charge a loss the 200-piece limit. The intervals use 10,000 paired resamples of games within a row. Rows that share seeds are related. Intervals have no adjustment for the number of comparisons.

| Level | Previews | Pairs | Initial | With tucks and hold | With forecasts | Pieces saved over initial, 95% interval |
|---|---:|---:|---:|---:|---:|---:|
| [Dig 10](records/dig-5-total.summary.json) | 5 | 2,048 | 16.49 | 16.14 | 15.87 | 0.62 [0.55, 0.70] |
| [Dig 10](records/dig-4-total.summary.json) | 4 | 512 | 16.88 | 16.56 | 16.20 | 0.68 [0.50, 0.86] |
| [Dig 10](records/dig-3-total.summary.json) | 3 | 512 | 17.48 | 17.09 | 16.57 | 0.91 [0.71, 1.11] |
| [Dig 10](records/dig-2-total.summary.json) | 2 | 512 | 18.72 | 18.07 | 17.21 | 1.51 [1.24, 1.78] |
| [Dig 10](records/dig-1-total.summary.json) | 1 | 512 | 20.45 | 19.92 | 17.90 | 2.55 [2.22, 2.89] |
| [Dig 10](records/dig-0-total.summary.json) | 0 | 512 | 29.01 | 28.37 | 24.61 | 4.40 [3.73, 5.09] |
| [Dig 16](records/deep-5-total.summary.json) | 5 | 2,048 | 27.92 | 27.31 | 26.87 | 1.05 [0.93, 1.17] |
| [Dig 16](records/deep-4-total.summary.json) | 4 | 512 | 28.60 | 28.13 | 27.47 | 1.13 [0.87, 1.40] |
| [Dig 16](records/deep-3-total.summary.json) | 3 | 512 | 29.83 | 29.35 | 28.06 | 1.77 [1.45, 2.08] |
| [Dig 16](records/deep-2-total.summary.json) | 2 | 512 | 32.12 | 31.07 | 29.14 | 2.98 [2.58, 3.37] |
| [Dig 16](records/deep-1-total.summary.json) | 1 | 512 | 35.40 | 34.09 | 30.43 | 4.97 [4.46, 5.51] |
| [Dig 16](records/deep-0-total.summary.json) | 0 | 4,096 | 47.58 | 45.76 | 38.63 | 8.95 [8.53, 9.37] |

In Dig 16 with no previews the final player finished all eleven games the initial player lost. Three other games became losses. Pieces blocked at spawn on seeds 1224830 and 1226491. A hidden lock ended seed 1225411. The slowest quarter fell from 61.54 to 47.80 including the losses. At five previews the final player took longer on 286 Dig 10 boards and 457 Dig 16 boards.

There is a cost to looking further. On Dig 16 without previews, search expanded about 18,297 positions per piece, up from 3,039. The median of the per-game 95th percentile search times rose from 0.99 to 2.74 ms. At five previews it rose from 0.91 to 1.30 ms. These were Node measurements with other workloads running. A busy browser on a live deadline can play a different move. Each solver had a fixed search budget here and no wall-clock cutoff.

## Reproduce

Use the [historical build instructions](../../interior/README.md#reproduce-the-comparison) and a fresh directory. The recorded CLI and input protocol are compatible with the v54i host. The script builds each version separately and checks the [WASM hashes](source/wasm.sha256). It reruns the under-ledge finish and the checks on hidden state, provisional answers and unrelated policies. The scripts require the same Rust and Node tools as the host.

```sh
# From the project root
d="$PWD/docs/validation"
work=$(mktemp -d)
bash "$d/interior/controls/rebuild.sh" "$work/builds"
cd "$work/builds"
bash "$d/dig/forecast/source/rebuild.sh"
python3 "$d/dig/forecast/source/audit.py" --play 6
```

The audit checks all [stored games](records) and replays six per version and condition. I repeated those 216 games with matching digests, commands, expansions and scores. Pass `--play 4096` to check every game. In the filenames, `initial`, `before` and `extra` refer to v54i, v59 and v62d in order. Five previews start at seed 1220001. Dig 16 without previews starts at 1223001. The remaining settings start at 1228001.

```sh
# From the rebuilt versions directory
records="$d/dig/forecast/records"
node v62d/tetris/bench/compare.cjs "$records/deep-0-initial.jsonl.gz" "$records/deep-0-extra.jsonl.gz"
node v62d/tetris/bench/play.cjs --mode deep --profile Survival --quality strong --previews 0 \
  --seed 1225411 --games 1 --limit 200 --replay loss.zspin
```

