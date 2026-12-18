# Can you save a game 141 pieces before it ends?

Open the [Climb recording](example.zspin) with five previews. Click the replay counter, choose **Find a save**, then **Try more routes**. The original player loses on piece 224. The extra search found a different move on **piece 83** and played through 232. Jump to the loss in the comparison to practice the last few moves on board B.

That game helped us design the coach. To see if the change worked elsewhere I set aside [1,024 more starts](PLAN.md). The new coach found **23 more escapes**. It kept all 974 earlier solutions and left 27 games unanswered. A miss means that none of the lines examined worked.

| On the new Climb games | Games |
|---|---:|
| Solved on the first review | 853 |
| Solved by the earlier retry | 121 |
| Solved only by the extra search | 23 |
| No solution found | 27 |

After the usual retry fails, the coach can look back as far as 144 pieces. It tries 46 different boards per step and makes buried garbage more expensive over the last five waves. A final attempt keeps 88 boards with a shorter lookahead. Both passes run only on request. The extra Climb pass needs all five previews.

A successful line has to survive eight pieces beyond the original loss. Every new route was run through the game controls and an independent checker, covering 3,261 placements and 10,743 inputs. The reviewer knows where the recorded loss occurred. In live play the engine does not know what will happen many turns later.

## The wait

On the 50 previous misses, the median retry rose from 3.48 to 6.39 seconds in Node. One took 12.13 seconds. The [browser trials](browser-v85save.jsonl) reached piece 232 on the example in Chromium, Firefox and WebKit. A second example needed the last pass and took 8.3 to 10.7 seconds offline. I also [timed cancellation](cancel-v85save.jsonl) with the worker and local fallback. The [checkpoint change](checkpoint/README.md) reduced the cost of making copies for review.

## Reproduce

Run `python3 compare.py` in this folder and compare the output with [results.json](results.json), including all 27 missed seeds. The script compares [v83line](v83line.jsonl.gz) and [v85save](v85save.jsonl.gz) one seed at a time. The [earlier losses](development.tar.gz) and their [recheck](development.jsonl) stay separate.

To replay the study, restore the two [archived builds](../../history/README.md) with dependencies. Alternatively, [rebuild.sh](rebuild.sh) applies the [patch](additional.patch) to a copy of v83line. Run the following from this folder after setting `BUILDS` to the absolute parent of the archived builds. Set `RUN` to an empty output directory. These commands can run for hours.

```sh
HERE="$PWD"
export ZSPIN_SOURCE="$BUILDS/v83line/tetris"
export ZSPIN_RETRY=1 ZSPIN_CHALLENGE=1 ZSPIN_FOCUS=climb
for v in v83line v85save
do
  (cd "$BUILDS/$v/tetris" && node "$HERE/../check-saves.cjs" 1580001 1024) > "$RUN/$v.jsonl"
  gzip -n "$RUN/$v.jsonl"
done
python3 compare.py "$RUN/v83line.jsonl.gz" "$RUN/v85save.jsonl.gz"
```

Compare the solutions and game digests. Timing measurements depend on the machine.
