# A better guess that seldom changes the move

**The network picked the deeper search's favorite board 48.4% of the time, up from 41.7%.** But in almost 86% of those decisions the two methods would still open with the same move. I kept the search that plays out possible next pieces. I couldn't show that adding this network kept it alive longer.

This study uses an earlier native Z-Spin simulator. It records what went into the decision to keep testing [extra search](../README.md). It cannot measure a new network running on today's browser engine.

## What the network learned

A search can reach two excellent boards through the same first move. Picking between them can change a ranking without changing anything the player sees. It gets a new piece before it needs to commit to the rest of the line.

[The teacher](inputs/teacher.rs) kept up to six positions from each search. When possible, the sample included three different starting moves. It then searched six more placements, keeping up to ten boards per layer. Every candidate at one decision got the same hypothetical draws. Each possible first piece occurred equally often. The search used at least four samples, no peeking at the actual future, and no new wave after any already incorporated in the field. The target weights on the six layers were 0, 1, 3, 5, 7 and 9, divided by 25.

The experimental [network](inputs/net.py) used [100 features](inputs/features.rs) and 32 hidden units. I trained it to correct an existing estimate. Even at full strength the predictor keeps 75% of the old score inside its formula, then adds the correction. The [integer implementation](engine/src/planner/model.rs) also preserves the original estimate on a flagged losing outcome. A half blend sits halfway between this corrected answer and the old one. The early journal used “on its own” for the network without extra continuation search. The original cost is still in that prediction.

We recovered 705,973 candidate records. After requiring six candidates and applying the [same filters](inputs/train.py), 84,306 groups went into training and 25,793 into validation. The split used whole blocks of games. We chose the checkpoint from 25 epochs using that validation set. The ranking results below tell us how that choice worked, with a separate test on new games below.

## Where the gain went

| On 25,793 decisions | Earlier estimate | Network correction |
|---|---:|---:|
| Chose the teacher's first-ranked candidate | 10,760 | 12,475 |
| Picked a line starting with that candidate's first move | 20,672 | 21,190 |
| Mean extra cost compared with that candidate, teacher units | 126.98 | 89.66 |

The [first calculation](ranking.json) uses the same order and first minimum as training, here with the integer predictor. The [second](roots.json) computes exact ties using integer weights. It also groups lines by piece, orientation, location and Hold.

* On 14,028 decisions the estimates picked the **same board**.
* On 8,114 the board changed, but the opening stayed the same.
* On 3,651 the first move changed. Giving each of those openings its best sampled continuation, the teacher preferred the new move 2,114 times and the old move 1,537 times.

The mean savings shrank from 37.31 points on the selected board to 10.21 after grouping by opening. The teacher's score measures a few more placements. Dying a hundred moves later has no direct penalty in that label.

## Separate games

Each row below gives the mean placement count at the stated limit. Every strategy in one block used the same deals. The simulated games used the native [player and seed rules](engine/src/planner/simulation.rs). They ran without a wall deadline. A draw of pieces that reaches the limit can last much longer than we measured.

| 128 starts per mode, cap 1,500 | Blind | Survival | Flood |
|---|---:|---:|---:|
| Basic forecast | 1,075.66 | 1,147.55 | 1,225.52 |
| Network correction, no extra search | 1,158.70 | 1,180.25 | 1,452.22 |
| Extra search on urgent boards | 1,174.34 | 1,238.41 | 1,493.41 |
| Same search, half blend | 1,192.48 | 1,268.95 | 1,500.00 |

The network helped the basic player on average. But we can also spend time playing out actual choices. Against the urgent search in Flood the network without extra search finished 41.2 pieces earlier, with a paired 95% interval of 8.6 to 77.6 earlier. Mixing the two looked promising. I tried that again on new games with a stronger control.

| 160 starts per mode, cap 2,000 | Blind | Survival | Flood |
|---|---:|---:|---:|
| Widen early, no model | 1,450.18 | 1,663.56 | 2,000.00 |
| Same width, half blend | 1,463.01 | 1,664.03 | 2,000.00 |
| Same width, full correction | 1,401.81 | 1,624.42 | 1,991.70 |
| Lower width, half blend | 1,377.77 | 1,638.16 | 2,000.00 |

The wider search can keep 64 lines instead of 24 under pressure. The cheaper version widens to 40. With the same width, the half blend changed mean Blind life by +12.8 pieces (−80.6 to +105.7) and ordinary Survival by +0.5 (−73.5 to +74.4). The Flood comparison hit the cap. I couldn't establish a gain from the half blend in either irregular mode. The [complete results](scores.json) include the linear controls, cap counts, timings and 10,000 paired resamples per comparison. Timing is descriptive. Some original trials shared the machine.

## Reproduce the checks

[Run list for the first trial](inputs/model_finals.json) · [Second trial](inputs/lean.json) · [4,224 game records](games.csv.gz) · [Feature and ranking check](ranking.py) · [First moves](roots.py) · [Original training log](inputs/fit-net1.log)

We first repeated 30 games, rebuilt the [generator](generator.patch), regenerated one label file per setting and refit the network from the complete archive. All five files and the emitted Rust parameters matched byte for byte. We then [reran the whole experiment](repeat.py). The [full check](repeat.json) matched all 96 original label files by hash. Each of the 4,224 game summaries matched on every saved field except timing, covering 6,152,924 placements. These summaries do not include the individual key presses.

From here use an absolute path to the separate `dist/evidence/learned.tar.zst` (SHA-256 `5b442ff08393a27ebd2b16262f08378e0d2ce18cb919aa203da98d0c33de40bf`). Set `OUT` to a new directory on disk. Use Bash, Rust, Cargo, Git, Python 3.13.18, NumPy 2.5.5, GNU tar with Zstandard and GNU coreutils. Refits can vary with the math library and CPU. The reference uses one math thread.

```sh
STUDY_REFIT=1 PYTHON=python3 bash verify.sh "$ARCHIVE" "$OUT"
```

[The script](verify.sh) checks the [source rows](rows.sha256), builds in the scratch directory, compares the summaries and runs the 30-game check. Drop `STUDY_REFIT=1` to skip regeneration and fitting. For the full comparison leave refitting on. After verification, use the same output directory. The last step compares the two digests and the counts alongside them. With one worker the replay can take well over an hour. We used three in a single memory-limited batch.

```sh
python3 -B repeat.py "$OUT" --workers 1 > "$OUT/repeat-result.json"
cmp repeat.json "$OUT/repeat-result.json"
```

