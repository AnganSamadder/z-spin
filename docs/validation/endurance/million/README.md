# One deal, a million pieces

**Flood stopped at the cap with the engine still playing.** The [plan](PLAN.md) specified seed 2210001 and the stopping rule before the run. The first deal reached a million. I didn't need the two easier modes.

Four gray rows arrived after every eighth placement. Of the 500,000 rows sent, the player cleared 499,996. The last four had just arrived. Z-Spin cleared 849,995 lines in total, made 16 perfect clears and scored 181,278,582. The longest consecutive stretch with five or fewer empty rows above the stack lasted eight placements. [Game totals](result.json) · [Wave margins and positions](moments.json)

This is one deal on a regular schedule. [Matched pressure trials](../../field/path/README.md) answer the separate question of how results change across deals. The recorder's clock runs at 30 placements per second, so this game represents 9 hours, 15 minutes and 33 seconds of playback. Offline play took about 39 minutes of measured execution plus setup, verification and a restart. A browser running in real time can miss a worker deadline. I later [ran the same deal on the browser clock](../../release/clocked/README.md). Every command matched. You can [play what came next](../../release/clocked/after.zspin).

## Try the escapes

In the [full recording](../../../../dist/replays/one-million-flood.zspin), press **J** or select the number under the board. Enter **614,696** and choose **Before**. Try the incoming four rows yourself with **Play from here**. The recorded answer uses **Left**, **Z**, **Up** on the default controls. To see the result directly, jump to the same number and choose **After**.

For the short versions, open **Replays**, choose one of these files and use **Play from here** at the start. Step forward to see what the engine did. The longer versions start three pieces earlier. Their final stack, including each new hole, matches the million-piece game.

| Last piece | Piece placed | Ways to survive the last move | Short recording | Longer recording |
|---:|:---:|---:|---|---|
| 166,880 | T | 50 of 68 | [One move](drills/flood-166880-from-166880.zspin) | [Four moves](drills/flood-166880-from-166877.zspin) |
| 614,672 | O | 33 of 43 | [One move](drills/flood-614672-from-614672.zspin) | [Four moves](drills/flood-614672-from-614669.zspin) |
| 614,696 | Z | 30 of 51 | [One move](drills/flood-614696-from-614696.zspin) | [Four moves](drills/flood-614696-from-614693.zspin) |
| 710,608 | I | 34 of 34 | [One move](drills/flood-710608-from-710608.zspin) | [Four moves](drills/flood-710608-from-710605.zspin) |

Only four of 125,000 waves left a single blank row. The last one looks precarious but every legal landing would have worked. On 614,696, 21 of the 51 choices would have ended the game. Count distinct sets of occupied cells, separating hold and direct play. Survival here means the next spawn fits. It does not predict the outcome of a longer game.

[The extractor](moments.cjs) verifies each original control and uses only pieces visible at the start of a drill. It assigns a local Board lab seed after play to reproduce the four gaps already in the recording. That seed never enters the search. These small puzzles restart the clock, chain and score, and stop after the wave. [The browser checks](play.cjs) load them offline, step to the end and back, then play each solution on the keyboard. All [24 trials](drills.jsonl) matched the expected board and drill score across Chromium, WebKit and Firefox.

## Proof and reproduction

Use version v90price from the [build history](../../history/README.md), Node 24.19 and the installed dependencies in its `tetris` directory. Set `study` to the absolute path of this directory. The local evidence bundle contains `dist/evidence/million-blocks.tar` with SHA-256 `c040e00288ca2c03a0cb860230b13ee7e950e7bde54abfb2786a078cfb8a0cbd`. The commands below use an empty working folder for that bundle.

```bash
# From the built tetris directory
work=$(mktemp -d)
tar -xf "$archive" -C "$work"
(cd "$work" && sha256sum -c --quiet "$study/blocks.sha256")
node "$study/run.cjs" "$work"
node "$study/moments.cjs" "$work" "$work/drills"
cmp "$study/moments.json" "$work/drills/moments.json"
(cd "$work" && sha256sum -c --quiet "$study/drills.sha256")
ZSPIN_BROWSER=chromium node "$study/play.cjs" "$work/drills"
```

For a fresh search, run `node "$study/run.cjs" "$work/new"` with an empty output folder. Keep the runner unchanged because its hash binds the saved blocks. Compare lock hashes and game statistics. Execution times vary. The original run resumed at the boundary after piece 669,696 when a process stopped. Restarting clears the search cache. All 327 earlier blocks retained their hashes.

The [runner](run.cjs) called the real Survival player at Strong with five previews, deterministic work and cache reuse. Each lock went through another copy of the game and a separate grid oracle. They checked occupied cells, cleared rows, spins, perfect clears, attack, score and rises. All 489 blocks passed a second extraction and full replay without planning. The updated game also reproduced all 3,291,285 inputs with the same final hash.

The [block table](blocks.json) records the first tightest wave in each block. Two close calls shared a block. The complete [input scan](moments.json) counts both. The final running SHA-256 is `3317f39434acb9008a2a63b6f7c51c0d7ebe748f1761d346313ff47a3e6bd7be`. Each placement contributes its encoded command string, a space, the decimal lock digest and a newline.

## Open the entire game

The [complete recording](../../../../dist/replays/one-million-flood.zspin) is 14,110,257 bytes. Choose **Replays** and open it in the updated game. It verifies the inputs as it loads. This file needs a reader that supports four million compact inputs. A recording that exceeds four million inputs or 32 MiB gets a labelled playable prefix. The previous plain and compact formats still open. In code, slice a long action history into an array before using structured cloning.

I built the file from the extracted blocks with [to-file.cjs](to-file.cjs), then [opened it](open.cjs) in the offline game. All three browsers reached piece 1,000,000, stepped back and forward, and downloaded a byte-identical recording. After taking over piece 1,000,000, I used two more inputs to reach the same final state and score. [Export measurements](portable.json) · [Browser measurements](imports.jsonl)

| Headless browser | Import and verification | Jump to end | Step back |
|---|---:|---:|---:|
| Chromium | 10.7 s | 34 ms | 42 ms |
| Firefox | 15.2 s | 45 ms | 92 ms |
| WebKit | 11.1 s | 28 ms | 48 ms |

These were single runs on a Linux desktop. Chromium retained about 52.5 MB more JavaScript heap after loading the game. I didn't measure memory on a phone.

```sh
# In the built tetris folder, with the same extracted work directory as above
study=../docs/validation/endurance/million
node --expose-gc "$study/to-file.cjs" "$work" "$work/million.zspin"
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node "$study/open.cjs" "$work/million.zspin"
done
```

The [jump controls](jump.patch) use one-based piece numbers in solo games, exchanges in Duel and individual locks in Live duel. A final unfinished turn is accessible too. The [offline test](jump.cjs) jumps to six positions, steps back, plays the saved escape from piece 614,696 and checks that the controls and digits stay visible. The [first attempt](jump-before.jsonl) failed at 10 of 17 viewport sizes in Chromium. The [updated version](jump-after.jsonl) passed all 17 on each of three engines. From the built game, run `ZSPIN_BROWSER=chromium node "$study/jump.cjs" ../dist/replays/one-million-flood.zspin`.

The [recorder patch](recorder.patch) applies to v97check. The [original compact storage study](recorder-study.tar.gz) includes the earlier long-session and compatibility checks. The recording SHA-256 is `f786838ea15fd978a499fe252b28021d54acd33b1bc1c7be40dd89eb2d411cf3`.

