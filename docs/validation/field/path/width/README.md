# Can a shorter queue buy a wider search?

In Torrent with four previews, Strong Survival lasted an average of **777 pieces**, up from 514. It considered more ways to play each visible piece when the stack got high. On the shortest quarter of games, the average rose from 248 to 308 pieces.

The player normally keeps 24 candidate boards at each step. It has fewer steps to explore with three or four previews. We tried keeping 64 boards when there were at least five garbage rows or the stack reached ten rows. The check counts any announced rows due within six pieces. In Blind, the player gets no such announcement. It can count the [time since the last rise](../timing/README.md). It sees the same queue as the person at the controls.

## Where it works

Each row compares the same 512 starts between two builds. Numbers count pieces placed before losing or reaching the cap. A run still alive at the cap might have lasted much longer. The shortest quarter is computed for each player separately.

| Mode and previews | Previous mean | Wider mean | Gain and paired interval | Shortest quarter | Placements searched per move |
|---|---:|---:|---:|---:|---:|
| Torrent 3 | 336 | 395 | +59 [+33, +84] | 179 → 199 | 1.69× |
| Torrent 4 | 514 | 777 | +263 [+208, +318] | 248 → 308 | 1.84× |
| Survival 3 | 2,511 | 2,606 | +96 [−57, +249] | 601 → 659 | 1.58× |
| Survival 4 | 2,862 | 2,978 | +116 [−17, +249] | 802 → 1,039 | 1.67× |
| Blind 3 | 1,957 | 2,172 | +215 [+71, +356] | 356 → 418 | 1.47× |
| Blind 4 | 2,414 | 2,483 | +70 [−85, +224] | 511 → 496 | 1.52× |

The [first trial](PLAN.md) used 32,000 resamples of complete deals and 98.75% intervals across four comparisons. Torrent stopped at 2,500 pieces. Survival, named `burst` in the files, stopped at 4,000. The [second trial](../timing/span/PLAN.md) tested two Blind settings after adding the public clock, with 16,000 resamples, 97.5% intervals and a 4,000-piece cap. The intervals account for the number of comparisons in each trial. These are fixed-work tests. No worker had a deadline.

Only Torrent with three or four previews and Blind with three met the selection rules. The other three intervals include zero. Blind with four also lost ground in the shortest quarter. Even in the selected cases, early deaths matter.

| Case | Longer / equal / shorter | Largest loss by seed | Before → after |
|---|---:|---:|---:|
| Torrent 3 | 301 / 10 / 201 | 1597022 | 990 → 261 |
| Torrent 4 | 357 / 2 / 153 | 1597033 | 2,088 → 441 |
| Survival 3 | 187 / 171 / 154 | 1597015 | 4,000 → 108 |
| Survival 4 | 152 / 231 / 129 | 1597233 | 4,000 → 127 |
| Blind 3 | 210 / 146 / 156 | 2220036 | 4,000 → 266 |
| Blind 4 | 188 / 162 / 162 | 2220429 | 4,000 → 59 |

## Recheck the evidence

The [Torrent and Survival results](width91/results.json) come from v90price and [v91span](width.patch). The [Blind results](../timing/span/span94/results.json) come from v92live and [v94wide](../timing/span/extra.patch). Run these commands from this directory to recheck the saved records.

```sh
python3 ../report.py width91
python3 ../report.py ../timing/span/span94
```

To replay the trials, install the corresponding [archived builds](../../../history/README.md) in `builds/` beside an empty `suites/` directory. Copy [matched.py](../matched.py), [width91.json](width91.json) and [span94.json](../timing/span/span94.json) to `suites/`. Run `python3 matched.py width91 2` there, then `python3 matched.py span94 2`.

The [combined change](adopt.patch) takes v97check to [v99span](v99span.sha256). The [public-position check](projection-v99span.jsonl) compared 7,952 plans with their respective reference builds and replayed 32,522 steps, including the unchanged cases. From v99span's `tetris` folder, use `node /path/to/projection.cjs /path/to/builds blind,torrent,timing,wide,torrent3,torrent4,blind3` with [the script](../projection.cjs) and v81pace, v83line, v84clock, v87time, v91span and v94wide available.

## Live decision

[All 144 browser games](live/README.md) verified. The wider player kept at least 99.07% of the exact untimed routes in each test group. It used more fallback moves in four-preview Torrent under 4× slowdown. I selected the three settings that passed both the survival and timing checks. Quick, Max, the other styles and the replay rescue search retain their previous behavior.
