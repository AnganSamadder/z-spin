# How many futures does a hard move need?

**Thirty more games reached 3,000 placements on Torrent.** When Max runs through the visible queue, it can compare a handful of first moves on the same made-up pieces. Each possible next draw gets an equal vote. That last detail matters. With four pieces left in the public bag it takes four trials to give them one vote each, or eight to give each of them two.

I kept the first balanced comparison, which uses at least three samples. The new build can continue through the next complete round that gets it to at least seven. Seven remaining pieces already meet both thresholds. If a deadline expires during a second comparison, all partial votes are discarded. The engine retains the last complete answer. This is for Max on Survival, Torrent and Climb, with at least two previews. Search width, main depth and information about future garbage stayed the same.

## Paired results

The [configuration](draw41.json) uses seeds 239001–239256, both v40 and v41q, five previews and a 3,000-piece cap. The comparison uses the production host and WebAssembly with no deadline. Differences and 95% paired intervals count the losing placement. Intervals describe these particular tests and do not account for selection across all experiments.

| Mode | Mean before → after | Difference | Reached cap before → after | Longer / tied / shorter |
|---|---:|---:|---:|---:|
| [Torrent](torrent-extra.summary.json) | 1,061.65 → 1,444.25 | +382.61 [236.33, 529.39] | 12 → 42 | 157 / 3 / 96 |
| [Survival](burst-extra.summary.json) | 2,450.44 → 2,540.98 | +90.54 [−6.37, 192.21] | 169 → 184 | 52 / 166 / 38 |
| [Climb](climb-extra.summary.json) | 203.16 → 204.86 | +1.70 [0.41, 3.00] | 0 → 0 | 111 / 68 / 77 |

More search on Torrent cost 161,000 expansions per lock on average, up from 101,000. The bottom quarter of those games went from 337 pieces to 470. In Survival two thirds of the pairs stayed in the game through the cap. There is substantial uncertainty about the change in its mean.

## The cost of running at full speed

In [Chromium](play42.jsonl.gz) at 30 pieces per second, the previous Max on four Torrent seeds followed the complete reference commands on 764/768 pieces. The new build did so on 759/768. Under sixfold CPU throttling that changed to 750/768 and 689/753. The worker had more good lines to compare but less chance of getting the answer to the board before movement began. These trials prompted the follow-up work on delivery. This file also contains the [short-preview](../../short/reserve/README.md) trials. The browser’s synthetic slowdown is a stress test.

Recompute a summary from `tetris` with

```sh
folder=../docs/validation/max/samples
node bench/compare.cjs "$folder/torrent-standard.jsonl.gz" "$folder/torrent-extra.jsonl.gz"
```

The original compressed rows retain game digests and build hashes. Later changes to reachable tucks and scoring can change both the decisions and the result.
