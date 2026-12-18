# What happened to the original five players?

**The new Survival player reached 25,000 pieces on all 128 Flood deals.** The best of the five Classic players averaged 51.3. It was running out of space faster than it could dig.

Flood adds four gray rows every eight pieces. To keep going indefinitely you would have to clear 50 gray rows per 100 pieces. In the 3.2 million Survival placements in this test, the player removed **49.97** per 100. A measurement at 25,000 catches the stack just after a wave arrives. Classic Defensive removed **13.75** per 100 in its much shorter games.

## Same deals, different amounts of thinking time

These are the options in **v97check**. All have access to Hold and five previews. Each starts with an empty board in the survival modes. For Classic the old cost functions have been repaired. The engine checks both the current piece and a possible swap. It searches one placement ahead, with checks for the next spawn. Survival keeps several different plans alive, looks through the visible queue and can compare continuations. Every move must play out through the host. The [search-depth experiment](../horizon/PLAN.md) asks how much the horizon itself matters.

I used Strong at a fixed amount of search work per configuration. At the median Flood start the median search took 0.077 ms with Defensive, 0.121 ms with Cheese and 0.839 ms with Survival. These measurements include different states and lengths of game. Parts of the study ran before a machine restart under different load. The comparison indicates the difference between players you can choose in the game. It gives no estimate of equal-time strength.

### Steady waves

Each entry is the average number of pieces placed, limited to the maximum in the second column. Each row covers 128 deals for each of the six players. The Classic 9–0 preset can switch to recovery.

| Schedule | Limit | Balanced | Aggressive | Defensive | Classic 9–0 | Cheese | Survival |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pulse · 2 every 10 | 5,000 | 216.44 | 219.27 | 313.34 | 323.41 | 401.88 | 5,000 |
| Surge · 4 every 10 | 10,000 | 64.52 | 64.02 | 69.84 | 60.96 | 68.68 | 10,000 |
| Flood · 4 every 8 | 25,000 | 49.34 | 49.23 | 51.27 | 46.80 | 50.90 | 25,000 |

All 384 Survival runs were still alive when we stopped. None of the 1,920 Classic runs reached a limit. The [preselected comparison](PLAN.md) on Flood was against Cheese. The mean gain was 24,949.1 placements with a paired 95% interval from 24,947.5 to 24,950.7. Cheese lost 87 games on overflow, 25 to a blocked spawn and 16 when pieces locked partly above the field. The shortest quarter of its runs averaged 39.09. The 32 shortest Survival games also reached the cap. There is no way to infer how long any of those games would have lasted beyond it.

[All steady results](regular97/results.json) · [Survival on Flood](regular97/flood-Survival.jsonl.gz) · [Cheese on Flood](regular97/flood-Cheese.jsonl.gz)

### Uneven pressure

I changed the seeds and used 256 deals in each mode. Survival and Blind share a wave schedule. Players can see the next wave only in Survival. On Climb, pressure increases over the game. Here is where the cap starts to matter less.

| Mode | Limit | Balanced | Aggressive | Defensive | Classic 9–0 | Cheese | Survival player | Survival at cap |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Survival | 5,000 | 66.28 | 65.96 | 71.08 | 63.20 | 70.86 | 3,556.31 | 123 / 256 |
| Blind | 5,000 | 66.17 | 65.75 | 70.96 | 62.97 | 70.75 | 3,317.81 | 102 / 256 |
| Torrent | 5,000 | 43.26 | 43.18 | 45.03 | 41.15 | 44.45 | 2,601.16 | 43 / 256 |
| Climb | 500 | 86.88 | 86.69 | 92.74 | 93.20 | 94.93 | 206.68 | 0 / 256 |

On Blind, Survival lasted longer than Cheese on 254 seeds, tied once and lost on [2301144](irregular97/results.json). The paired mean increased by **3,247.05 pieces** [3,034.58, 3,455.92]. The shortest 64 averages were 40.92 and 928.19 respectively. Of the 154 uncapped Survival games, 100 ended on overflow, 47 on a blocked spawn and seven on a hidden lock. Both players can lose on ordinary deals. On Climb, every player lost before 500, including Survival.

| Mode | Classic leader in this series | Leader's shortest quarter | Survival's shortest quarter | Mean gain vs leader, paired 95% interval |
|---|---|---:|---:|---:|
| Survival | Defensive | 42.23 | 1,057.66 | +3,485.23 [3,277.13, 3,688.55] |
| Blind | Defensive | 42.20 | 928.19 | +3,246.85 [3,034.30, 3,455.55] |
| Torrent | Defensive | 35.81 | 683.78 | +2,556.13 [2,358.22, 2,748.45] |
| Climb | Cheese | 74.28 | 194.95 | +111.75 [109.39, 114.17] |

I chose these four Classic leaders after seeing the results. Their intervals treat each choice as fixed and omit the uncertainty in choosing the winner. Each player has its own shortest quarter. [Later Blind tests](../../field/path/aftermath/README.md) used different starts, a cap of 4,000 and a new cost for the consequences of a wave.

### Digging out of a fixed stack

Here lower is better. Each cell shows the mean pieces to finish among successful games, then the number completed out of 256. A player that fails its hardest starts can look faster by this measure. Compare the success count first.

| Mode | Balanced | Aggressive | Defensive | Classic 9–0 | Cheese | Survival |
|---|---:|---:|---:|---:|---:|---:|
| Dig 10 · 120 limit | 58.21 / 236 | 57.11 / 236 | 44.32 / 253 | 40.60 / 253 | 40.40 / 253 | 15.93 / 256 |
| Dig 16 · 160 limit | 96.79 / 212 | 97.71 / 215 | 89.11 / 243 | 84.59 / 185 | 84.40 / 185 | 26.79 / 256 |

On the 253 shared Dig 10 finishes, Survival saved 24.47 placements [22.53, 26.50] against Cheese. On the 243 shared Dig 16 finishes, it saved 62.42 [58.81, 66.03] against Defensive. Survival's slowest quarter averaged 19.06 and 30.78 placements. See [all conditions](irregular97/results.json), including each failed seed.

## Reproduce the comparison

The two tables together include **11,520 games, 8,395,904 verified placements and 27,261,438 inputs**. The [analysis](results.py) checks seeds, limits, mode, quality, preview count, player, final status and every game's verification counters. No replay substituted a different target. The reported intervals use 20,000 paired resamples of whole deals.

From this directory, `bash repeat.sh /path/to/empty-workspace` takes a new path on disk, reassembles the uncompressed blocks from the archived rows and compares both result tables byte for byte. It also compares game blocks against the two sets of checkpoints. With Python 3.13, Node 24 and the [historical v97check build](../../history/README.md) ready, repeat all games using the second command below. Use a different destination for each run.

```sh
bash repeat.sh "$WORK/check"
ZSPIN_VERSIONS="$WORK/builds" GAMES=1 JOBS=1 bash repeat.sh "$WORK/replay"
```

The two interruptions left 547 then 572 complete steady blocks and 805 then 876 irregular blocks. All the [saved hashes](checkpoints/first.sha256) checked, including those at the [second steady stop](checkpoints/pause/regular97/saved.sha256) and [second irregular stop](checkpoints/pause/irregular97/saved.sha256). The ten incomplete blocks held ten complete games in total. Each of the ten matched after replay, excluding time. Each game appears once in the report. The saved partials include two empty files.

One of the new steady blocks, Flood Aggressive from 2300035, failed before its first game because Node could not load TypeScript. The old dependency path went through many directories. I used the direct path to the same installation and reran just that pair. The second series used the direct path too. The tier, rules and seeds stayed fixed.

## The one deal where Cheese beat Survival

On Blind 2301144, the old Survival player survived the first three rises. The fourth added seven rows. It had room for six. It swapped its T for an O, slid to the left wall and lost. Of the **43** reachable placements at piece 30, one would have kept it alive. Move the T one space left, rotate counterclockwise and drop. That clears the missing row. This count uses the actual rise in the recording. The engine had no warning of the seven.

Try [the old player](examples/blind-2301144-Survival-strong-v97check.zspin) in **Replays**. Choose **Compare landings** at the end to find the move. Or open **Compare two files**, pair it with [the current player](examples/blind-2301144-Survival-strong-v121sprint.zspin) and press **Split**. The new player changes tack five pieces earlier. On 25 it holds, moves left and drops the I. The old player turned and dropped an S. This time Survival had eight rows of space at piece 30 and lasted to the 5,000 limit. [Max](examples/blind-2301144-Survival-max-v121sprint.zspin) first differed on the second move and finished too.

[Cheese](examples/blind-2301144-Cheese-strong-v97check.zspin) made it to 42 and [Defensive](examples/blind-2301144-Defensive-strong-v97check.zspin) to 56. All 20 final landings for Cheese and all 51 for Defensive lost. See the [full counts](examples/cases.jsonl). **Find a save** went back to piece [29 for Survival](examples/blind-2301144-Survival-strong-v97check-save.zspin), [39 for Cheese](examples/blind-2301144-Cheese-strong-v97check-save.zspin) and [51 for Defensive](examples/blind-2301144-Defensive-strong-v97check-save.zspin). Those are three playable escapes through eight more placements apiece. They say nothing about living to 5,000. Each [branch](examples/rescues.jsonl) replays against the separate grid simulator and saves a file the game can open again.

Set `ZSPIN_VERSIONS` to the absolute path of the builds, with dependencies available in each. From this directory use a fresh path under `WORK` to recreate all eight recordings.

```sh
set -eu
export ZSPIN_VERSIONS
study=$PWD
out="$WORK/2301144"
cd "$ZSPIN_VERSIONS/v121sprint/tetris"
node "$study/one-loss.cjs" "$out" > "$WORK/cases.jsonl"
mv "$WORK/cases.jsonl" "$out/"
node "$study/../../field/path/aftermath/rescue.cjs" "$out" > "$out/rescues.jsonl"
diff -qr "$study/examples" "$out"
```

I chose the one loss to Cheese after seeing the other 255 results. The [follow-up across all 256](longer/README.md) tests how much this deal influenced the change.
