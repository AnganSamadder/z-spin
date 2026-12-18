# An hour of play, then Refresh

At four pieces a second, an hour of Pulse is 14,400 placements. The first recording of that game worked as a download but vanished from Recent runs after a page reload. The file needed 1,617,675 bytes. The local shelf allows 600,000 characters per item. Packing the inputs before deciding what fits brought the same run to about 197 KB. I reloaded the hosted game and the standalone file in Chromium, Firefox and WebKit. All six reopened the same moves. See the [reload checks](reload.txt).

## What gets saved

- **Recent runs** keeps up to three games. A run that still exceeds 600,000 characters after packing stays in the tab. Download it before closing the tab. Private browsing, clearing site data, an unavailable storage service or relocating an offline file can also affect this shelf.
- **Save** writes a `.zspin` file. An ordinary run keeps readable inputs. A long one switches to a compact representation. Both preserve the command, source, side, elapsed time and every lock check. The reader plays the inputs again and verifies the resulting state.
- **Limits** are two million inputs and 32 MiB. Beyond those limits the game labels the playable portion and leaves the full in-memory review open. A Duel cut respects both seats. A recording requested through the benchmark has to match its reported totals and fails explicitly if a complete file would exceed the limits.
- **Older games** use their recorded kicks. After taking over a replay the old input prefix keeps its original rules and new moves use the corrected ones. Readers from before this change cannot open the new format.

## Full games on the corrected rules

| Recording | Inputs | Pieces or paired turns | Expanded bytes | Download bytes |
|---|---:|---:|---:|---:|
| Pulse, 445350 | 1,089,767 | 350,000 | 39,679,919 | 4,772,872 |
| Duel, 445351 | 1,114,431 | 180,000 | 40,343,088 | 4,891,976 |
| Survival with extra taps, 445350 | 1,084,488 | 6,645 | 36,362,284 | 2,927,568 |

Pulse and Duel use only engine inputs. Survival includes 1,063,200 extra legal left and right taps before placements to cross the size threshold. Its score, pressure and ending match the same run without the taps. These are simulated clocks. A computer generated the commands faster than real time.

The [generator](long-games.cjs) feeds actual WASM decisions to the game, writes a file, reads it back and compares the expanded history and statistics. The [measurements](long-games.jsonl) include SHA-256 hashes. I separately ran Pulse and Duel through the public recorder after removing its old one-million-input cutoff. Both files matched this generator byte for byte. The [boundary cases](limits.jsonl) cover a million inputs at one instant, a partial turn, a replay branch and the two-million-input boundary.

## Why Undo got faster

A live review used to rebuild the entire game. The recorder now remembers the board and random streams at regular intervals. Seeking starts at the nearest checkpoint. Read-only playback shares frozen input records after checking them again. A branch can append its own moves.

On a 308,616-piece offline run, four Undo actions that previously took 3.69–4.04 seconds each took 30–43 ms after integration. The sequential playback check used 18 MiB of additional heap, down from 128 MiB. These are desktop Chromium measurements. Opening a very large file still takes seconds and a pair of long replays can consume hundreds of megabytes. [Checkpoint checks](checkpoints.jsonl) predate the larger download limit. [Later browser checks](large-browser.jsonl) show the new format, including a cancellation and a mixed pair.

## Reproduce

Build the game first. From `tetris`, use a fresh directory because the recorder refuses to overwrite an existing file.

```bash
out=$(mktemp -d)
node bench/play.cjs --mode pulse --seed 445350 --profile Survival --opponent Survival \
  --quality quick --previews 5 --pace 30 --limit 350000 --replay "$out/pulse.zspin"
node bench/inspect.cjs "$out/pulse.zspin"
node bench/play.cjs --mode battle --seed 445351 --profile Survival --opponent Survival \
  --quality quick --previews 5 --pace 30 --limit 180000 --replay "$out/battle.zspin"
node bench/inspect.cjs "$out/battle.zspin"
mkdir "$out/check"
for mode in pulse battle
do
  node ../docs/validation/endurance/long-games.cjs "$PWD" "$out/check" "$mode"
  cmp "$out/check/$mode.zspin" "$out/$mode.zspin"
done
node --test ../docs/validation/endurance/hour.cjs
node --test --test-name-pattern='a long run remains playable' test/play-browser.cjs
```

The browser runner uses a local test server on a temporary port and opens a separate file offline. Set `ZSPIN_BROWSER=firefox` or `ZSPIN_BROWSER=webkit` for the corresponding Playwright build. The historical [checkpoint study](checkpoint-study.tar.gz) and [compact recording study](compact-study.tar.gz) include the earlier experiments and test harnesses. Later changes to search and rotation can change the move sequences.
