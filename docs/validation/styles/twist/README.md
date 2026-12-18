# The T builds the roof. The Z gets the triple.

Choose **Replays → Build a Z-spin → Show setup** and play the last two pieces of [seed 1512024](../../../../tetris/public/runs/roof.zspin). Push the T to the right wall, come back one space and drop. Now push the Z right, soft drop, turn clockwise and lock in place. The Z can't move in any direction. It earns the normal 500 points for a triple, plus the earlier movement points. The twist tracker is separate from T-spin scoring and garbage.

For a tougher exercise choose **Five twist triples**. The buttons take you to the last input before each turn begins. Use **Play from here** to try it. The [original 1,894-piece game](../../../../tetris/public/runs/five.zspin) includes Z on 79, L on 101, S on 813, J on 992 and I on 1894. I picked that game for variety. A J triple is rare enough that none appeared in the shorter measurement set.

## How it plays

In Free play or Pulse, set the engine to **Twist**, Strong, five previews. The search likes immobile clears, particularly a Z that can take two or three lines. It looks for places to build the roof before the piece arrives. The movement solver still has to find a legal sequence. The game checks the final rotation, the four blocked translations and the clear. Move analysis counts only the clears it saw. Rewinding restores the historical counts. The new style has wire ID 19.

Each cell below counts events per 100 placements. For each style the same 64 seeds, 1536000 through 1536063, ran for 500 pieces. This was a fixed search with no clock cutoff.

| Mode | Player | Twists | Z-spins | Twists clearing at least two lines |
|---|---|---:|---:|---:|
| Free play | Twist | 21.56 | 12.71 | 15.72 |
| Free play | Survival | 0.83 | 0.21 | 0.16 |
| Pulse | Twist | 20.13 | 10.09 | 13.48 |
| Pulse | Survival | 0.93 | 0.19 | 0.17 |

All 128 Twist games used all five shapes. The play style trades points, speed and headroom for difficult turns. Fewer previews make setups harder. Use Survival for a punishing run. At zero previews Strong and Max keep a public-bag forecast to reduce poor emergency decisions.

## Reproduce the checks

The [original v66z study](study-v66z.tar.gz) contains the experiment log, comparisons with Spin and Survival, controls that remove parts of the policy, and the test for whether a roof was actually new. The counts for Survival in the table are from that study. Integration used the newer v77c host and its existing policy IDs through 18. [The complete change](merged.patch) includes the UI, recordings and build list. The separate [rebuild](rebuild.sh) starts in the directory with v77c from [the rescue controls](../../rescue/rebuild.sh). It checks [211 files](source.sha256), runs six focused tests and compares the old policies with v77c. Use the source builds for the most direct comparison.

From the repository root with the control directory in `builds` and an empty directory in `scratch`, run

```bash
d="$PWD/docs/validation/styles/twist"
(cd "$builds" && bash "$d/rebuild.sh")
tar xzf "$d/study-v66z.tar.gz" -C "$scratch"
study="$scratch/twist-study"
cd "$builds/v78t/tetris"
for mode in zen pulse
do
  node "$study/measure.cjs" 1536000 64 500 "$mode" Twist > "$scratch/$mode.jsonl"
done
node "$study/reprove.cjs" "$builds/v77c/tetris" "$scratch/"*.jsonl public/runs/{five,roof}.zspin
npm run build
node "$d/watch.cjs"
```

Use absolute paths and set `ZSPIN_BROWSER` to `firefox` or `webkit` to repeat the last command in those browsers. The [integration run](holdout.jsonl.gz) has one timing summary after each block. [Earlier host verification](locks.jsonl) checked 64,000 placements and both recordings. [Parity](parity.json) covered 4,514 planner responses and 837 finish scans. [The browser checks](browser.log) jumped to piece 1,894 and took over play on nine layouts per engine, including local files. These were headless tests with emulated viewports. They do not measure physical touch latency or rule out a different route under a live deadline.
