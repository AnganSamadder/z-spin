# How far should a player look?

**Give two players the same five previews. Let one plan the current move. Give the other up to six moves.** On Blind the first player lasted 105 pieces on average. The second lasted 458. We stopped each run at 500.

Both players use the same scoring and movement code. Both can use Hold. Both can see which pieces are coming. What changes is how far they play out a choice before committing to it. At each step Z-Spin ranks the resulting boards and keeps up to 24. It traces the winning line back to the first move. Once that piece lands the search begins again from the real board.

The first move can differ before there is even a stack to worry about. On the 256 Blind deals here, going from one to six layers changed the opening commands 210 times. But going from five to six **never** changed the opening. Why? Hold starts empty. Filling it spends a preview, and the planner needs to support a possible swap. Once a piece is in reserve, the search can use the extra layer.

## How often did it survive?

Each cell gives **the average number of pieces placed** and the **number still alive at 500**, out of 256. Flood adds four rows every eight pieces. Survival and Blind send one to seven rows every five to fifteen moves. Their wave schedules match on each deal. Only Survival tells the player what's coming.

| Maximum placements in the plan | Flood | Survival | Blind |
|---|---:|---:|---:|
| 1 | 60.19 · 0 | 106.28 · 0 | 105.39 · 0 |
| 2 | 95.52 · 0 | 218.89 · 19 | 212.92 · 15 |
| 3 | 156.33 · 0 | 334.55 · 89 | 342.45 · 92 |
| 4 | 287.40 · 21 | 423.30 · 170 | 407.56 · 158 |
| 5 | 437.26 · 150 | 451.90 · 203 | 446.45 · 197 |
| 6 | 494.15 · 246 | 471.41 · 224 | 457.92 · 212 |

The [primary test](PLAN.md) uses the same starts for one and six layers. The intervals resample 256 whole deals 20,000 times, separately for each mode. The two shortest quarters can contain different seeds.

| Mode | Mean gain, paired 95% interval | Longer / tied / shorter | Shortest quarter, one → six | Search ms/piece, one → six |
|---|---:|---:|---:|---:|
| Flood | 433.96 [429.38, 438.02] | 256 / 0 / 0 | 43.33 → 476.59 | 0.020 → 0.150 |
| Survival | 365.13 [351.75, 377.73] | 256 / 0 / 0 | 48.38 → 385.62 | 0.023 → 0.169 |
| Blind | 352.53 [337.61, 366.78] | 255 / 1 / 0 | 47.33 → 331.69 | 0.023 → 0.166 |

On Blind with one layer, the planner reported 62 expansions per piece. At six, it reported 5,567. It can reuse evaluations and get more work done per millisecond deeper into a search. We measured elapsed time inside the solve on the resulting positions. These are fixed amounts of work. A slower device may run out of time before reaching layer six.

## What happens after the visible pieces run out?

For context I tried four more players on all the same deals. The first is the repaired Classic Cheese strategy. The next two start with six layers and compare future draws allowed by the public bag. The last is what you get by choosing Survival at Strong with five previews.

| Player | Flood | Survival | Blind |
|---|---:|---:|---:|
| Classic Cheese | 52.07 · 0 | 73.86 · 0 | 73.48 · 0 |
| Six plus one uncertain draw | 499.86 · 255 | 472.86 · 229 | 460.68 · 217 |
| Also try longer continuations when digging | 500.00 · 256 | 480.06 · 235 | 472.48 · 229 |
| Full Strong settings | 500.00 · 256 | 486.42 · 240 | 477.87 · 232 |

Strong can widen its search when the field gets dangerous. In Blind, it also uses [different field costs](../../field/path/README.md) and estimates [the danger of a rise](../../field/path/aftermath/README.md). It knows how long the field has stayed quiet. It never sees the next wave.

The plain six-layer player is a useful way to measure a warning. Both modes make the same choice at the start on every deal. Of 256 pairs, 99 repeated the same commands throughout. Among the other 157 the median first difference came on piece 203. The warning increased mean capped survival by 13.48 pieces. It gave longer games on 28 deals, shorter ones on six. The remaining 222 finished with equal lengths.

## Watch where a choice goes wrong

Load a pair through **Replays → Two ways to play → Compare two files**. Select **Split** to stop on the first different move. The demonstration files run at eight placements a second.

* On [Flood with one layer](replays/flood-2640001-d1.zspin), the next piece cannot spawn on 69. [With six](replays/flood-2640001-d6.zspin), the opening is identical, the second placement differs, and the player reaches 500. This is the first deal in the experiment.
* On Blind 2640126, [one](replays/blind-2640126-d1.zspin) and [six](replays/blind-2640126-d6.zspin) both lose on 51. This was their only tie. [Classic Cheese](replays/blind-2640126-cheese.zspin) outlasts [full Strong](replays/blind-2640126-strong.zspin) by one, 39 to 38. The [narrower player with continuations](replays/blind-2640126-tails.zspin) makes 500.
* [Six layers in Survival](replays/burst-2640074-d6.zspin) last to 500 on 2640074. [Strong](replays/burst-2640074-strong.zspin) loses on 97. It was the earliest seed in this series where the extra features shortened that game. I picked the last two examples after seeing the results.

## Repeat the measurements

The integrated player is [v121sprint](../../history/README.md). The [trial data](trials.jsonl.gz) cover **7,680 games, 2,575,238 placements and 8,331,396 commands**. The [driver](measure.cjs) compares every accepted command sequence with the separate [grid implementation](../../../../tetris/test/oracle/reference.cjs), checks the rise schedule and fails on a substituted target or an interruption. See the [settings and hashes](run.json), [tables](stats.json), [playable examples](examples.json) and [plan](PLAN.md). Trials have no tuning role.

Set `GAME` to the absolute path of the extracted version's `tetris` folder with dependencies installed. Give `WORK` a fresh absolute directory on disk. Start in this study directory.

```sh
set -eu
study=$PWD
mkdir "$WORK"
sha256sum --check --quiet SHA256SUMS
python3 -B analyze.py > "$WORK/stats.json"
cmp stats.json "$WORK/stats.json"
cd "$GAME"
python3 -B "$study/examples.py" "$study/trials.jsonl.gz" "$WORK/replays" > "$WORK/examples.json"
cmp "$study/examples.json" "$WORK/examples.json"
diff -qr "$study/replays" "$WORK/replays"
python3 -B "$study/repeat.py" "$WORK/full" --check "$study/trials.jsonl.gz"
```

The last step plays all 256 deals again and checks every stored value apart from elapsed time. It uses one process by default. The measurement used three on separate blocks of eight deals. `burst` is the internal name for visible Survival.

