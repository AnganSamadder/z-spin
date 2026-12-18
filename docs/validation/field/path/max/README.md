# Giving Max room to land

**Use the newer costs at Max for Survival in Blind with five previews.** The player lasted 180 more pieces per game in one series and 143 more in a separate series. Both estimates count each game up to 2,400 pieces. In the first set, the change helped in 131 games and hurt in 41. There are new early exits, including one on piece 41.

This started with a strange observation in [a replay you can play yourself](../../../guide/decision/piece-55.html). Keeping 64 future positions was enough to survive. Keeping 65 added a promising line that won the search and lost the game. Old Max keeps 80. A wider search gave it more ways to find an attractive ending without paying for enough of the risk along the way.

The [fitted costs already used in Strong](../README.md) change how the player prices a field, a piece in reserve and moves under an overhang. They also count a twelfth of the cost of earlier fields on the route. In the original position, the earlier-field charge alone saves the game. Two separate tests ask whether either fix works out across fresh deals. Each test uses a new set of 384 deals, a fixed amount of work per decision, the real release engine running in Node, survival rules with a hidden wave and one shared queue per deal. The planner may use five previews. No wave sizes, dates or gaps are supplied.

## First test

The [selection rule](MAX.md) and [exact configuration](max109.json) came before the first trial. We checked [the two configurations](options.jsonl) differ only in the cost switch after setting the same width. [Game records](max109) and [paired estimates](max109-stats.json) include all 1,152 games.

| Player | Mean pieces | Shortest quarter, mean | Reached 2,400 | New evaluations per lock | Planner CPU, ms per lock |
|---|---:|---:|---:|---:|---:|
| Strong | 1,891.18 | 671.30 | 232 | 11,762 | 0.474 |
| Original Max | 1,788.10 | 546.25 | 206 | 23,073 | 0.896 |
| Max with fitted costs | 1,968.38 | 804.47 | 257 | 22,367 | 0.872 |

The fitted player gained **180.27** pieces against original Max, paired 95% interval **104.54 to 254.40**. It spent 2.6% less planner CPU per lock. Strong beat the original Max by 103.08 pieces on average (29.18 to 176.24). After the change Max led Strong by 77.19 pieces (6.29 to 148.09). Max still uses about 84% more planner CPU per lock than Strong. Strong remains the starting recommendation for ordinary play.

## What if we charge only for the earlier boards?

The [second plan](PATH.md) compares the full change with a [single change to the score](path.patch). The single change keeps the old field, hold and tuck prices. Everything in this table ran at width 80. See [all three streams](path109), [settings](path109.json) and [all contrasts](path109-stats.json).

| Player | Mean pieces | Shortest quarter, mean | Reached 2,400 | New evaluations per lock | Planner CPU, ms per lock |
|---|---:|---:|---:|---:|---:|
| Original Max | 1,811.26 | 578.82 | 207 | 23,057 | 0.897 |
| Earlier boards only | 1,911.11 | 727.58 | 233 | 22,012 | 0.848 |
| Full fit | 1,954.39 | 760.04 | 256 | 22,352 | 0.863 |

The single change gained **99.85** pieces (27.36 to 175.45). The full fit gained **143.12** (73.34 to 214.62). The difference between the two estimates is uncertain. Full minus single was +43.28, with a paired interval from −27.54 to +109.95. The single change passed its own test but didn't establish an advantage over the full fit. The [selection rule](PATH.md) therefore keeps the full fit and avoids maintaining a separate Rust policy for one setting.

All 4,348,579 placements in these two tests verified through the host. There were no interrupted decisions or moves that needed a substitute target. CPU time uses the planner thread and excludes rendering. Slower devices and deadlines can change which move you actually see. The intervals use 10,000 draws of whole deals with replacement and the same picks for every strategy in a comparison. The shortest quarter is a separate tail statistic for each player. Each resample sorts each side again. A cap hides later differences between survivors. A game that tied at 2,400 could still end on piece 2,401.

## Try the two worst misses

Download a pair of files and open **Replays → Two ways to play** to compare, or load just the losing run. Press **J** in that replay, select the turn and inspect the landings. Each pair shared one seed and started making different moves from the first piece. The tables count distinct choices of hold and occupied squares with the next spawn checked. After the match, we supplied the actual wave to the second rules implementation and verified all the landing outcomes again. The planner itself did not see the wave.

| Deal | First loss | Room at the losing lock | Legal landings surviving the wave | Original | Fitted |
|---|---:|---:|---:|---|---|
| 2560063 | 41 | 4 of 5 needed | 0 / 51 | [2,400](swings-max109/max109-2560063-max.zspin) | [41](swings-max109/max109-2560063-fit.zspin) |
| 2580224 | 101 | 5 of 6 | 46 / 68 | [2,400](swings-path109/path109-2580224-max.zspin) | [101](swings-path109/path109-2580224-fit.zspin) |
| 2560021 | 105 | 6 of 7 | 0 / 51 | [105](swings-max109/max109-2560021-max.zspin) | [2,400](swings-max109/max109-2560021-fit.zspin) |
| 2580276 | 56 | 4 of 6 | 0 / 26 | [56](swings-path109/path109-2580276-max.zspin) | [2,400](swings-path109/path109-2580276-fit.zspin) |

In three of the four, you have to move earlier to make room. On **2580224**, try a different idea on 101. Max holds the T, brings out the J and builds at the left wall. Turn the T left instead, take it to the right wall and lock. It clears a line and survives the rise. Nine other placements lost because the next piece couldn't spawn even though the rise fit. A test based only on free rows would count those nine incorrectly.

These are deliberately the largest swings in each direction, with ties resolved by [the analysis](analyze.py). They illustrate how a policy changes games. To estimate how often it helps, use all the deals above.

### Rewind before the trap

The replay coach found a branch through eight more pieces past each loss. It could look back at the failure. Each new decision used only the public board and queue. This search doesn't establish the latest possible rescue or how long the branch would last after the recording. In the game, load a losing run and choose **Find a save**, or open the saved pair directly.

| Deal | Turn to change | First move of the alternative | Last recorded piece |
|---|---:|---|---:|
| 2560063 | 39 | Turn right and go to the left wall | [49](swings-max109/max109-2560063-fit-save.zspin) |
| 2580224 | 101 | Hold, move one column left and lock | [109](swings-path109/path109-2580224-fit-save.zspin) |
| 2560021 | 102 | Go to the right wall, step left and turn right | [113](swings-max109/max109-2560021-max-save.zspin) |
| 2580276 | 43 | Hold and turn left | [64](swings-path109/path109-2580276-max-save.zspin) |

Notice how the coach solved 2580224. It also used hold, just as the losing player did. The J could keep the game alive by moving **one** column left. It never needed to reach the wall.

## Reproduce the decisions

The two reports can be rebuilt from the condensed game logs here. This takes a few seconds. For a full rerun, use the [archived versions](../../../history/README.md). Extract v109race, v109path and v117credit into one folder, verify each manifest and provide the corresponding npm dependencies. Set `ZSPIN_VERSIONS` to the absolute path to that folder. Run the commands from this directory. Choose an output folder on a disk with free space.

```bash
set -eu
for trial in max109 path109
do
  python3 -B analyze.py "$trial" | cmp - "$trial-stats.json"
done
JOBS=1 bash repeat-max.sh ./new-run
here=$PWD
cd "$ZSPIN_VERSIONS/v117credit/tetris"
for trial in max109 path109
do
  new="$here/new-run/swings-$trial"
  node "$here/tails.cjs" "$here" "$trial" "$new" > "$here/new-run/$trial.jsonl"
  cmp "$here/new-run/$trial.jsonl" "$here/swings-$trial/cases.jsonl"
  node "$here/recover.cjs" "$new" > "$here/new-run/$trial-saves.jsonl"
  cmp "$here/new-run/$trial-saves.jsonl" "$here/swings-$trial/recoveries.jsonl"
  for file in "$here/swings-$trial/"*.zspin
  do
    cmp "$file" "$new/${file##*/}"
  done
done
```

The [reader](identical.py) checks that only the four clock fields can differ. The [timer](cpu.cjs) measures the same commands as the ordinary benchmark. The [pre-run signatures](locked-path.sha256) record the paths used on the study machine. The two WASM entries refer to the original `../builds` directory. The host used to regenerate the recordings is v117credit because the older v109race lacks the landing comparison tool. The WASM binaries match. We also checked the observed lock, line, command, score, status and action digest fields against the original runs.

## In the game

The [change to v117credit](adopt.patch) enables the tested costs through the preset and checks the old failure at piece 55 with no warning in the query. [See the search change](../../../guide/decision/piece-55.html) by selecting Old Max and New Max. In the [scheduled browser runs](../../../latency/follow/README.md), the new player used 720 of 720 full choices at the normal clock and 718 under slowdown. The change leaves default Strong, the other modes, shorter queues and emergency switches from other play styles alone.
