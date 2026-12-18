# Same four cells

Open the game at `#same-cells` or go to **Replays → Two ways to play → Board lab · Same four cells → Watch both**. Start with the next-input button and stop on 3. The T is already in place on both boards. Decide whether you can still earn a spin.

The position comes from game 1291603 against CC2, original seats, just before exchange 29. The player holds the J to get a T. Both routes turn it left and drop it into the gap. A locks the piece. B turns it through 180° twice. Watch the center of the T slip down two rows, then kick back up. Both pieces finish on the same four squares, clear the same row and leave the same board.

| Route | Points for descent | Points at lock | Board lab |
|---|---:|---:|---|
| C, Z, ↓, ↑ | 11 | 100 | Single, misses the goal |
| C, Z, ↓, Shift, Shift, ↑ | 11 | 200 | T-spin single |

B's last movement was a turn and three corners were occupied. The final drop covers zero rows and keeps that evidence. In the original Duel the spin generated two rows of attack. One canceled a pending row and one went to CC2. The lesson copies the position and public pieces into a single-player spin exercise. It resets the score, clears the meter and removes the opponent. **Try the spin** lets you drive. On the default keys, H offers a hint and N plays the move.

## Check the exhibit

From `tetris` in the updated source, with the project dependencies installed, build the offline file and run these checks. The match input is the [complete main CC2 set](../main-CC2.jsonl.gz). The extractor reads the recorded commands without asking either engine for another move.

```bash
set -eu
e=../docs/validation/arena/retained/cells
out=$(mktemp -d ./example.XXXXXX)
node "$e/example.cjs" "$e/../main-CC2.jsonl.gz" "$out" > "$out/cells.jsonl"
cmp "$e/cells.jsonl" "$out/cells.jsonl"
for run in tap twice
do
    cmp "public/runs/$run.zspin" "$out/$run.zspin"
done
node --require ./test/register.cjs --test test/credit.test.cjs
node --test --test-name-pattern='Same four cells' test/play-browser.cjs
for engine in chromium firefox webkit
do
    ZSPIN_BROWSER="$engine" node "$e/sizes.cjs" > "$out/$engine.json"
done
```

The second rules implementation in the test suite checks both routes, the score and all four cells independently. Re-extraction on v117credit reproduced both recordings and [all three observations](cells.jsonl) byte for byte. Site and file tests replay the lesson, scrub across the first lock, take over, return to the recording, open another comparison, and finish with the built-in hint. Each browser also passed 112 offline layout checks across 16 viewports and all seven steps, plus the touch sequence. These are [Chromium](chromium.json), [Firefox](firefox.json) and [WebKit](webkit.json) desktop runs with touch emulation. The [source change](adopt.patch) is relative to v116only.
