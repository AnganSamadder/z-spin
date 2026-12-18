# What if the first pass fails?

The wider retry found 29 more escapes in 45 missed games. Across 644 losses the coach found 628 lines that reached eight pieces beyond the loss. You can watch a verified line, practice its first move or take over near the end. The answer describes this recording. Another sequence of garbage holes can turn a good escape into a loss.

Try [Climb 1270051](../../../../tetris/test/fixtures/climb-retry.zspin) in **Replays** with five previews. Pick **Find a save**, then **Try more routes** if the first pass misses. With v79w the original overflows at 208. The alternate holds at 68 and reaches 216. At 208, seven rows rise. The first field has room for six. The other has room for ten.

## The extra search

[FindSave.ts](../../../../tetris/src/modules/wasm/FindSave.ts) tries two groups of eight nearby turns first. For each group it tries a narrow search and the full Survival player. When those fail, it lets several alternatives compete after each placement. It keeps six paths over 40 turns, then tries up to 80 turns at a time. Zero or one preview gets a cheap two-step search from the oldest fork as well.

The optional retry rewinds up to 144 turns. It can retain 40 distinct fields and held pieces per turn. Each public position gets a search width of 12 and a depth limit of six with forecasts. A branch receives the current board price, 540 units for each step down the list of suggested moves and 40% of its earlier cost. A fresh fork receives a 400-unit discount. Lower cost wins. The proof checker plays each accepted target through the actual game. At the end the host replays the changed commands from the original fork to build the lesson.

I tried 30 configurations on 34 misses from the earlier experiment. This one recovered 28. The [development archive](development.tar.gz) includes those recordings, plans, per-run measurements and the trial code. They are selection data. To repeat the search in a disposable writable v68z tree with its dependencies installed, unpack the archive at the root, move the old result directories `miss76`, `back76` and `late` aside, create the empty `late` directory and run `python3 coverage.py 2`, `python3 deep.py 2` and `python3 late.py 2`.

## Fresh starts

I used [256 new seeds](design.json), 1283001–1283256, in four modes. Each game used Strong Survival with reuse, no time cutoff and a cap of 800 pieces. The initial game came from v78t. The coach in v79w used the same release WASM. Each seed appears in four rows of the data. Counts below are attempts. They do not measure the probability that any given player can be rescued.

| Mode and previews | Lost before 800 | First pass | Extra | Still missed | New placements checked |
|---|---:|---:|---:|---:|---:|
| Climb, 5 | 256 | 213 | 28 | 15 | 19,438 |
| Torrent, 5 | 56 | 56 | 0 | 0 | 2,326 |
| Survival, 0 | 197 | 196 | 0 | 1 | 8,048 |
| Blind survival, 1 | 135 | 134 | 1 | 0 | 3,843 |
| **Total** | **644** | **599** | **29** | **16** | **33,655** |

The alternate games used 110,651 commands. The median extra scan took 3.21 seconds in Node with other jobs running. Most people would see that cost only after an explicit retry. I kept 49 completed four-seed blocks after a process stopped, then repeated the incomplete blocks on their original seeds. The [per-game records](v79w.jsonl.gz) keep first-pass timings inside the retry records. A null result means the game reached the cap. A null turn is a failed search.

## Reproduce the tests

Run `python3 docs/validation/rescue/results.py` from the repository root to check the tables against the stored measurements. To repeat the actual games, start with the [field study rebuild](../../field/access/README.md#reproduce) through `players/rebuild.sh`. Keep the same `d` and `work` paths in that shell.

```bash
r="$d/rescue"
(cd "$work/builds"
  bash "$r/rebuild.sh"
  bash "$d/styles/twist/rebuild.sh"
  bash "$r/retry/rebuild.sh"
)
python3 "$r/challenge.py" "$work/builds" "$work/first"
python3 "$r/results.py" --compare "$work/first"
python3 "$r/challenge.py" "$work/builds" "$work/retry" \
  --source v78t --players v79w --retry --seed 1283001 --seeds 256
python3 "$r/results.py" --compare "$work/retry"
```

The [runner](../challenge.py) compares starting digests and reuses complete blocks in the output folder. Use a new output folder for a different configuration. The [verifier](../check-saves.cjs) reloads the branch and steps through its instructions as a player. A separate grid checks each changed placement, spin, perfect clear, attack, score and row removal. The comparison ignores elapsed time, slice count and longest slice. Timing depends on local hardware and current load.

