# How much does it cost to fix a hole?

A square under a ledge and a sealed cavity both look like holes from above. The ledge may still admit a piece from the side. Teaching Survival to distinguish the two, together with a smaller adjustment for the piece in hold, took Strong from **11 to 87 survivors** in 512 Torrent games. Every nine placements the test adds five rows. Each game stops at 3,500 placements.

This study tests the combined change against v59. It already has legal tucks in its future search. The estimates apply to the specified versions, search work and time limits. They do not predict indefinite survival.

## Matched games

Both players saw five previews. They received the same seven-bag deals and rising garbage. Each decision used its normal search with reuse within a game and no wall-clock cutoff. A player that dies on the last lock contributes that lock to the mean and counts as a loss. Each interval uses 10,000 paired resamples of seeds. Interpret each row separately.

| Mode | Quality | Cap | Reached cap before → after | Mean before → after | Mean gain and 95% interval | Shorter runs |
|---|---|---:|---:|---:|---:|---:|
| Torrent | Strong | 3,500 | 11 → 87 of 512 | 1,114 → 1,827 | +713 [604, 823] | 152 |
| Blind | Strong | 3,500 | 174 → 205 of 512 | 2,145 → 2,334 | +189 [77, 301] | 139 |
| Survival | Strong | 3,500 | 291 → 314 of 512 | 2,662 → 2,789 | +127 [45, 208] | 88 |
| Torrent | Max | 2,800 | 111 → 146 of 192 | 2,262 → 2,474 | +212 [73, 345] | 32 |
| Blind | Max | 2,800 | 92 → 103 of 192 | 1,974 → 2,068 | +95 [−32, 219] | 47 |
| Survival | Max | 2,800 | 135 → 145 of 192 | 2,355 → 2,438 | +84 [−21, 187] | 25 |

The larger search and lower cap leave little room for an improvement in the last two rows. In Max Torrent, the mean of the shortest quarter rose from 1,049 to 1,494. The samples begin at seeds 1230001 and 1231001.

## What changed

The [evaluator](players/v61slight.patch) rebates 110 cost units for each covered empty cell next to an open column and 70 more where that entrance has two adjacent open columns. It rebates 220 for a row whose covered cells are all within two cells of an entrance. These are clues about repair work. The movement graph has to find a path and the host must replay it before a piece can go there. Both the six-row fast path and the general scorer apply the same test.

An I, J, L or T in hold gives the search a useful way to get out of trouble. The player charges a little more for keeping an O, S or Z. With several visible pieces, v61slight uses 70% of the short-preview adjustment. I tested [full weight](players/v61both.patch) separately on the same seeds. On Strong it averaged 16 to 32 fewer placements across the three five-preview comparisons. On Max the signs reversed. All six intervals for that difference included zero. I kept 70% for the first integration. [The integration check](cross68.py) compared 198 full game records on v68z after excluding the two time fields. All 247,710 placements matched.

### When the queue is shorter

The first pass paired 192 starts per condition from 1232001 to a cap of 1,600. In Torrent the mean gains with two, three and four previews were 19 [4, 34], 60 [35, 85] and 142 [97, 186]. The other two modes were less clear. I repeated those on 512 different starts from 1233001 to 2,400.

| Previews | Blind mean gain [95%] | Survival mean gain [95%] |
|---:|---:|---:|
| 2 | +168 [91, 242] | +116 [50, 182] |
| 3 | +112 [39, 185] | +88 [25, 153] |
| 4 | −7 [−82, 68] | +35 [−21, 92] |

The comparison with full hold weight produced one interesting lead. With exactly three previews in Blind, full weight beat 70% by 73 [3, 143] on the first block and 102 [34, 174] on the second. I kept the evidence for a follow-up. The other preview counts did not show that pattern consistently.

### Climb

The [earlier study](screen/earlier-climb.tar.gz) found a 1.35-piece gain on 4,032 pairs. When I repeated that idea on the current player the gain was 0.27 [−0.57, 1.11]. I tested other changes in a [native simulator](screen/experiments.tar.gz). It can screen many choices, but it has a different implementation of the host. Its peak statistic samples before the last overflow. Twelve of 32 cross-check games had that one numerical difference. The check also matched 6,735 placements.

[The Climb change](players/v74c.patch) starts at the first public warning of four or more rows every eight pieces. With Strong and five previews it widens early, gives hold full weight and carries one twelfth of the price of each intermediate board into later decisions. That keeps a tempting finish from hiding an expensive intermediate stack. The native trials on separate blocks of 768 gave gains of 1.78 [0.96, 2.60] and 1.27 [0.47, 2.07]. I then replayed both WASM versions on seeds 1267001 through 1269048. The mean went from 205.78 to 206.94, a gain of **1.16 [0.67, 1.66]**. The shortest quarter rose from 193.53 to 195.54. The candidate lost sooner on 700 deals. All 845,237 locks verified.

## Reproduce

The [game archive](games.tar.gz) contains the run specifications, compressed per-game results and individual summaries. Its 26,214 game records and 35,234,064 placements include development runs and repeated controls. Count a row only in the comparison it belongs to. With Node and Python available, run these commands from the project root.

```bash
d="$PWD/docs/validation"
a="$d/field/access"
work=$(mktemp -d)
mkdir "$work/reports"
(cd "$work/reports"
  tar -xzf "$a/games.tar.gz"
  node "$a/check.cjs"
  python3 "$a/cross68.py"
)
```

To rebuild the historical releases, install the [engine toolchain](../../../../engine/build.sh) and use the same shell. Each build has its own Cargo target directory. The scripts verify their outputs. The game runner uses the local Node installation and takes the number of parallel jobs as its last argument.

```bash
bash "$d/interior/controls/rebuild.sh" "$work/builds"
(cd "$work/builds"
  bash "$d/dig/forecast/source/rebuild.sh"
  bash "$d/interior/masks/source/rebuild.sh"
  bash "$a/players/rebuild.sh"
)
mkdir "$work/suites"
cp "$a/matched.py" "$work/reports/"*.json "$work/suites/"
(cd "$work/suites"
  for series in access61 extra61 access61m extra61m c61 p61 verify61 \
    link68-access61 link68-access61m link68-c61 link68-p61 clink74 climb74
  do python3 matched.py "$series" 2
  done
  node "$a/check.cjs"
  python3 "$a/cross68.py"
)
```

For the faster exploratory simulator, run the following in a new folder. The default checks the first seed of each variant and reproduced 131 native games including the order hashes. Add `--all` to replay the full screen.

```bash
mkdir "$work/native"
(cd "$work/native"
  tar -xzf "$a/screen/experiments.tar.gz"
  (cd surface && bash build.sh both)
  (cd climb68 && bash build.sh run)
  python3 "$a/screen/recheck.py" --workers 2
)
```
