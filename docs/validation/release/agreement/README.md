# Can we reproduce the move?

**A comparison stopped before the first drop.** I had asked the Strong player in Torrent with three previews to match `v97check`. The launch options already disagreed. The integrated player widens its search for tucks. The proposed reference never requested that option.

I went back to the [width experiment](../../field/path/width/README.md) and checked all 258 settings. The original plan for this check had used the wrong build for **three** of them. In the [corrected list](integrated.json), Torrent with three and four previews uses `v91span`. Blind with three uses `v94wide`. I kept the equality check on the options and the numerical request. With those references the host played the same first moves in 308 games, using 76,158 commands. Every requested hint line played through. A bad comparison could have hidden a good change.

## What counts as agreement

The [first plan](../AGREEMENT.md) uses 258 settings. For Survival, combine nine modes, three levels of search and six preview lengths. That gives 162. Sprint on 40 lines adds 18. Thirteen other styles on Free play and Burst at Strong, each with zero, two or five previews, add 78.

The [checker](compare.cjs) starts a new process for each reference and clears each engine's cache between games. It catches a difference before letting either player change the shared position. It compares all the information the planner returned except elapsed time and the passed search options. Where options must match too, the check compares those explicitly. It then has the game prove the leading move. A substitute is a failure. Finally it plays the commands, checks every lock and counts how much of the hint is still playable. A digest covers every input observation, plan and command sequence in order.

A hint's later pieces are conditional. An unexpected rise can make them impossible, which is why we count short projections separately. A matching replay tells us what this player would do without a deadline. See the [browser plan](../PLAN.md) for real locks on a clock.

## Which changes were allowed

| Stage | Reference or change | Saved decisions |
|---|---|---|
| [First control](first.json) | Same options after the wave lesson | [15,289](first-result.json) |
| [Max](max.json) | Five-preview Blind uses the measured 80-wide search | [16,677](max-result.json) |
| [Strong](risk.json) | Five-preview Blind uses the pressure estimate from `v109risk` | [17,757](risk-result.json) |
| [Sprint](race.json) | Five-preview Strong uses reachability near the finish | [16,390](race-result.json) |
| [Combined](integrated.json) | Match each of these three experiments and the three earlier changes of width | [24,470](integrated-result.json) |
| [Check two or three moves before a rise](../../rescue/wave/README.md) | Eleven forced losses required extra work | [15,289](../../rescue/wave/rescued-counts.json) |
| [One piece still unknown](../../rescue/wave/bag/README.md) | Six positions required extra work | [15,289](../../rescue/wave/bag/masked-counts.json) |
| [Quick with zero to two previews](../../short/quick/README.md) | Forecast public draws | [15,320](../../short/quick/shorter-result.json) |
| [Code cleanup](standard.json) | Unchanged | [15,320](standard-result.json) |
| [Replay tools](shipped.json) | Unchanged | [15,320](shipped-result.json) |
| [Quick with five](../../short/quick/full/README.md) | Search a sixth piece and count accessible gaps | [15,320](../../short/quick/full/wider-result.json) |
| [Quick with two and four](../../short/quick/middle/README.md) | Apply the measured settings on each queue | [15,316](../../short/quick/middle/middle-result.json) |
| [Quick with three](../../short/quick/eleven/README.md) | Try another draw with eleven slots | [15,332](../../short/quick/eleven/eleven-result.json) |
| [No way down](../../guide/spawn/entry/README.md) | Unchanged | [15,332](../../guide/spawn/entry/entry-result.json) |
| [Study recordings](finalcontrols.json) | Unchanged from the last Quick change | [15,332](finalcontrols-result.json) |

The two rescue comparisons first failed on additional work counts. Their own scripts check the conditions that can justify inspecting more moves. They verify each exception with a separate grid search and still compare the returned decisions. The reports retain the original and new counts. No exceptions apply to the [last check](PLAN.md).

The same deals appear in several rows. Adding up these numbers gives the amount of testing. Treating the sum as independent games would inflate the evidence about playing strength.

## Repeat from the archive

Use the source folder with dependencies installed under `tetris/`. The [historical archive](../../history/README.md) comes in the separate evidence download. Extract on disk. Run the following from the source root with Node 24, Python 3.11 or later, GNU tar, zstd and sha256sum.

```sh
set -eu
builds=$(mktemp -d "$HOME/z-spin-versions.XXXXXXXX")
tar --zstd -xf dist/evidence/versions.tar.zst -C "$builds"
script=docs/validation/release/agreement/repeat.py
python3 -B "$script" --summary
python3 -B "$script" "$builds" --sets integrated
python3 -B "$script" "$builds" >"$builds/results.txt" 2>"$builds/progress.txt"
```

[The runner](repeat.py) checks the plans and saved counts before each repeat. Without `--summary` it also checks every file in each requested snapshot against the archive manifest, verifies both players' binary hashes, runs one comparison at a time and requires the reproducible JSON to match byte for byte. It sets `NODE_PATH` to the current game's dependencies so that the old players can use the same TypeScript loader without rebuilding their WebAssembly.

### Last clean build

The [extra deals](release.json) produced the same requests and commands in both builds. I recorded [45,771 placements and 140,868 commands](release-result.json) across 774 games. This checks the change to the developer tools plus the ability to run the archived player under a fresh dependency installation. Both versions produce the same WebAssembly.

The very first repeat flagged the first report even though all 258 move digest prefixes matched. Sending the same JSON through a pipe and immediately calling `process.exit(0)` left a 73,728-byte prefix of the 146,158-byte report three times. Letting the process finish its write restored every byte. I used a regular output file as in the original experiments, then checked that the JSON parsed, every required group was present and all bytes matched. The recorded results were never rewritten.

**All 16 reports matched byte for byte.** The [repeat log](repeat.txt) includes the digest of each file. The check read 25 builds from the extracted archive and played 894,135 commands for 289,524 pieces across 4,723 runs, including the overlapping controls. All 289,524 numerical planner requests matched their intended reference after the settings specified in each plan.
