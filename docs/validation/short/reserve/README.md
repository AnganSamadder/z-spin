# The piece left in hold

**Survival lasted 7.5% longer at Strong and 11.9% longer at Max** across four equally weighted tests with either zero previews or one. These are mean numbers of pieces placed before a loss or the 1,200-piece limit. The change helped the shortest quarter of games in every test. It can also make individual runs much worse.

| Quality | Wave | Previews | Before | After | Paired change [95% interval] | Shortest quarter, before → after |
|---|---|---:|---:|---:|---:|---:|
| Strong | Announced | 0 | 412.65 | 453.44 | +40.79 [13.07, 68.61] | 104.66 → 111.19 |
| Strong | Announced | 1 | 713.30 | 765.42 | +52.12 [17.19, 86.80] | 195.04 → 216.91 |
| Strong | Blind | 0 | 364.87 | 397.11 | +32.24 [7.82, 57.01] | 89.27 → 96.80 |
| Strong | Blind | 1 | 644.36 | 679.34 | +34.98 [1.94, 68.48] | 146.33 → 175.55 |
| Max | Announced | 0 | 411.96 | 485.65 | +73.69 [38.21, 110.69] | 111.42 → 132.75 |
| Max | Announced | 1 | 686.47 | 708.13 | +21.66 [−22.04, 65.84] | 189.53 → 206.09 |
| Max | Blind | 0 | 379.73 | 434.88 | +55.15 [17.15, 93.29] | 93.81 → 110.17 |
| Max | Blind | 1 | 601.25 | 697.79 | +96.54 [48.52, 145.41] | 166.59 → 193.03 |

At Strong the player lasted longer on 947 pairs, tied on 424 and lost ground on 677. The mean rose by 40.03 pieces [24.90, 55.34]. Max gained 61.76 [38.45, 84.95] with 508 longer, 204 tied and 312 shorter games. The one-preview Max test with announced waves is inconclusive. Each interval describes one comparison. The two quality levels used different seeds.

## What the player knows

With one preview, keeping the I in hold can be the only reliable way to deal with a deep narrow gap. The previous estimate could value two identical boards equally after leaving an I or an O in reserve. The new search prices the piece that remains in hold after each choice. It still caches the underlying board independently.

The player tries possible draws from the public bag in equal numbers. With three kinds left, it tries all six orders. It discounts lucky endings by averaging up to three of the lowest final costs, counting the best twice. A partial batch cannot choose a move. These changes apply to Survival in the ordinary and Blind wave modes at Strong and Max with at most one preview. A style temporarily recovering under pressure keeps its own settings.

## A failure worth playing

The initial study’s worst Strong loss was Blind seed 400695. The old engine reached the cap. The challenger failed at 45. After the corrected rotations and planner changes I replayed all eight earlier worst pairs. That particular failure still took exactly 45 moves. In the new sample the worst Strong Blind game with one preview went from 1,200 to 50. See [all sixteen rechecks](losses.json).

In **Replays → Try a highlight → Escape a 7-row wave**, choose **Show setup**. The game searches again with one preview. On piece 45 both lines hold for L. The original sends it left, leaving space for six rows. Soft drop, turn 180° and drop clears one line, leaving precisely seven. The wave arrives without warning. The alternative is a post-game discovery on this seed. The live player had no advance knowledge of those seven rows.

## Recheck

The [initial study](initial-study.tar.gz) includes the experimental code, individual measurements, selection notes and an independent test battery. Its older engine and 4,096 Strong pairs gave a larger 11.19% estimate. I used new seeds and rebuilt both variants on the same updated rules before making the decision above.

Run `node docs/validation/short/reserve/report.cjs` from the repository root. The script checks paired seed coverage, game settings, complete move verification and the largest regressions. It computes intervals with 10,000 paired resamples. For the pooled interval each seed keeps all four conditions together. The raw game files under [strong](strong) and [max](max) include placement counts, inputs, search statistics and event digests.

Each build played Strong seeds 239401–239912 and Max seeds 240001–240256 under Node WASM. The two tested modules had SHA-256 digests `395b21ae19a84c65b439c22c9c672c3c9c1c98a624f3ec485ebef429d0371c0d` and `697d9581cf64691bf9c3085e77c65e7fb2936e09ba0f27d0cbc9120560a4a8c0`. In total 3,396,316 placements verified, with no interrupted searches or route substitutions. These runs allowed fixed search work. A live worker also has to meet a deadline.

To run the same conditions on the current checkout, build the game and run from the `tetris` directory.

```bash
node bench/play.cjs --mode blind --quality strong --profile Survival --previews 1 \
  --limit 1200 --seed 239401 --games 512 > /tmp/blind-one.jsonl
node bench/compare.cjs ../docs/validation/short/reserve/strong/blind1-standard.jsonl.gz \
  /tmp/blind-one.jsonl
```

Use `burst` for announced waves and `--previews 0` to hide the next piece. For Max use `--quality max --seed 240001 --games 256`. Later engine changes can affect the results. The original measurements remain in the archive.
