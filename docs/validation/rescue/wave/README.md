# Three pieces until the floor rises

On Climb seed **2750016**, piece **166**, the T is in the air. Six gray rows will rise on 168. Quick put the T in Hold. It could still place the next two pieces. The trouble was what came up from below.

In the current game, open **Replays → Two ways to play → Climb · Three pieces left → Watch both**. Or open `Z-Spin.html#three-turns` in a new tab. Step forward twice. A has **five rows free**, B only **four**. Which would you rather have? Choose **Beat A from piece 166** to play before looking at the solution.

[Take the original controls](desktop/2750016-before.zspin) or [watch the escape](desktop/2750016-after.zspin). In Z-Spin open **Replays**, load the file and go to the end of piece 165. **Take over** lets you try the position. In the controls choose Survival, Quick and five previews. Choose **Hint → Move analysis** to inspect three placements, then **Practice 3 pieces** to step through them.

1. Send the T to the right wall. Soft drop, turn right and drop. That single opens column seven.
2. Hold. Take the S to the right wall. Turn right and drop. This one clears nothing.
3. Soft drop the I. Turn right and drop. Three lines disappear. The wave comes in. There's still room for the next piece.

Before the rise, A has room for four rows. B has room for seven. The two recordings share the first 165 placements. I checked the old first move, 68 second placements and 3,569 third placements under that move, including Hold and tucks. Every path either lost early or left no room at the rise. The repair bought three more placements. On another deal it bought eight. Try [Climb 2754408 before](desktop/2754408-before.zspin) and [after](desktop/2754408-after.zspin) from the end of 173. This time the right move starts with Hold.

Only one or two previews? [Try an escape with four possible spawns](bag/README.md). You can save them all by giving up a line clear.

## What went wrong

Survival keeps only the highest ranked fields at each step of a search. Sometimes it throws away the one field it will need two pieces later. Once all remaining fields die, the old answer starts with a move from the last layer that still had a field. It can look entirely reasonable for two pieces.

[The repair](../../../../engine/src/planner/rescue.rs) has a narrow job. When the field runs out before a known wave two or three placements away, first try to save the original move. Then try the other first moves. The visible queue must extend to the spawn *after* the wave, even if an empty Hold consumes an extra piece. The height and time of the rise are public. The holes in the incoming rows aren't needed to check that spawn. The search stops there.

An inexpensive first pass allows even placements behind a sealed roof. If none could help, there is no point looking for an input sequence. A passing field still needs a legal route. I tested this screen against individual legal positions on 10,000 generated fields for each of seven pieces. If the clock runs out, the engine keeps its completed plan.

## How often did it help?

The [initial search](PLAN.md) used 1,152 starts. It turned up nine misses by Quick and 31 in the preliminary answers a worker sends while it thinks. I wrote the [test for success](TRIAL.md), tried [two implementations](PICK.md) and kept the faster one. Both solved the same positions. The nine actual games improved by 35 placements in total.

The [next 2,432 starts](beta/fresh.json) were new. Every old game was played to loss or 280 pieces. The two versions played from the same seed. The last column counts earlier answers tested on the old fields. A worker can replace them before the piece moves.

| Schedule | Previews | Search | Starts | Longer games | Extra pieces | Improved preliminary choices |
|---|---:|---|---:|---:|---:|---:|
| Climb | 5 | Quick | 512 | 1 | 8 | 5 |
| Torrent | 5 | Quick | 384 | 2 | 3 | 8 |
| Survival | 5 | Quick | 256 | 0 | 0 | 1 |
| Climb | 5 | Strong | 256 | 0 | 0 | 7 |
| Torrent | 5 | Strong | 192 | 0 | 0 | 0 |
| Survival | 5 | Strong | 128 | 0 | 0 | 0 |
| Climb | 5 | Max | 64 | 0 | 0 | 2 |
| Climb | 3 | Quick | 256 | 1 | 1 | 8 |
| Torrent | 3 | Quick | 256 | 1 | 2 | 6 |
| Climb | 2 | Quick | 128 | 0 | 0 | 3 |
| **Total** | | | **2,432** | **5** | **14** | **40** |

Five finished games changed. None got shorter. Both versions had 563 games still going at 280. There was **no change in the results of Strong or Max** here. The evidence supports correcting a specific avoidable death. It gives little reason to expect a higher overall survival rate.

### What the checks cover

* [The comparison](confirm.cjs) tested 480,604 complete answers and 162,828 preliminary answers on matched positions. The planner saw the specified number of previews. A separate grid followed each command using the game's real queue after the choice was fixed. The checker compared cells, cleared rows, score, spin and pressure. It tried every continuation of each changed first move under the old answer. It collapses placements with the same held piece and the same four occupied cells when only survival matters.
* Of 5,822 short answers, 5,750 had no escape. Another 27 kept the same first move but acquired a longer verified line. The remaining 45 changed their first move. Those include the 40 preliminary changes. Some preliminary and finished answers refer to the same game and turn.
* In the fresh sample the new search added 3.29 microseconds of CPU on average per request. The 99th percentile among the 5,822 short answers was 2.994 ms and the maximum was 7.981 ms. All timed calls together peaked at 29.898 ms. The thread clock returned zero on many short calls. Treat small differences as approximate.
* [The browser check](browser.cjs) ran the standalone game from disk. On all 14 changed deals across the two sets, each browser opened the old recording and took over at the split. It followed the displayed hint one input at a time and also ran Quick at 30 pieces per second. Each downloaded branch had to load, preserve the old input prefix, survive the correct rise and agree with the intended commands. A guided sequence and a bot that searches again after each lock can make different later choices.
* [Chromium](desktop/chromium.json), [Firefox](desktop/firefox.json) and [WebKit](desktop/webkit.json) agreed on all 42 guided branches and 42 clocked branches. Chromium also passed all 14 clocked branches under a fourfold CPU slowdown. The 164 clocked moves included no provisional choices. These are short desktop tests of known positions. They cannot tell us how often that happens over a full game or on a phone.

### Why the work counts changed

A strict check against v121sprint first stopped on Climb 2620001, piece 183 with two previews. A losing move now took 1,559 expansions instead of 602. The extra attempts are real work. [The repeat](rescued-counts.cjs) still demands identical answers. For a difference in effort it also requires a warning with enough known pieces, the old search ending before the wave, more expansions, no smaller rejection count and a separate check that every alternative loses. The [258 settings](rescued.json) gave [15,289 identical decisions](rescued-counts.json), 47,112 commands and 11 reopened positions with 9,909 extra expansions in all. Different seeds can change a move, as the 14 recordings above show.

### A ghost to beat

The [lesson](lesson.patch) in v124story uses the two full recordings from Climb 2750016. The engine is the same as in v123escape. The game shows the first move on both fields, starts the challenge just before 166 and checks that you beat the ending on 168. The [layout test](sizes.cjs) follows the seven states of the comparison at 16 sizes. I checked 112 views in each of [Chromium](layout/chromium.json), [Firefox](layout/firefox.json) and [WebKit](layout/webkit.json), then played the escape with the touch controls in emulation. From the built v124story game directory run `ZSPIN_BROWSER=chromium node "$STUDY/sizes.cjs"`. Do the same with `firefox` and `webkit`. A [separate test](../../../../tetris/test/play/moments.cjs) plays the keys from the menu and opens the recording from the new link.

## Reproduce

From this directory with Python 3, check the saved records against the schedules and re-create the summaries.

```sh
sha256sum --check --quiet SHA256SUMS
python3 -B screen.py pilot pilot
python3 -B confirm.py pilot beta
python3 -B confirm.py fresh beta
python3 -B verify.py
```

For a new play-through, prepare [historical versions](../../history/README.md) `v121sprint` and `v123escape` with Node 24 and their dependencies. The [first patch](alpha/first.patch) and the [selected patch](repair.patch) each start at v121sprint. Rebuild WebAssembly after applying either patch to a source copy. The snapshots already have their own modules. From a fresh output directory on disk, supply absolute paths to the two snapshots and to this study as `OLD`, `NEW` and `STUDY`.

```sh
out="$PWD"
(cd "$OLD/tetris" && python3 -B "$STUDY/screen.py" pilot "$out/screen" 1)
cd "$NEW/tetris"
python3 -B "$STUDY/confirm.py" pilot "$out/run" --old "$OLD/tetris" --workers 1
python3 -B "$STUDY/confirm.py" fresh "$out/run" --old "$OLD/tetris" --workers 1
./node_modules/.bin/rollup -c
node scripts/standalone.mjs
for b in chromium firefox webkit
do
  ZSPIN_BROWSER="$b" node --require ./test/register.cjs "$STUDY/browser.cjs" "$out/local"
done
```

The work comparison runs from this study with `STUDY="$PWD" node rescued-counts.cjs "$BUILDS" rescued.json`, where `BUILDS` contains both prepared snapshots. Compare its standard output to `rescued-counts.json`. Install the three Playwright engines before the browser check. The browser script reuses the archived moves in `beta` so the same 14 cases can be checked independently. The first two [host tests](../../../../tetris/test/last-wave.test.cjs) and the [Rust test](../../../../engine/src/planner/tests.rs) failed before the change. For a longer geometry check, change 96 to 10000 in the [resting pose test](../../../../engine/src/planner/landings/footprints/tests.rs) in a disposable copy and run `cargo test --locked --release rescue_screen_includes` from its engine directory. The normal tests use the smaller set.
