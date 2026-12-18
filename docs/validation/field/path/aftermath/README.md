# Still alive five pieces later

**Blind survival lasted about 100 pieces longer in two independent comparisons.** Use **Survival → Strong → 5 previews**. The change also helped the shortest quarter of games in both sets. Some starts still fall apart very early. [Try the one from piece 114](examples-risk-repeat/risk-repeat-2553252-risk.zspin).

## Why look beyond the wave?

Imagine a move that survives an incoming rise by exactly one row. It gets you through this turn. Now you have to land the next piece on that stack. We wanted to know how often the player gets out.

We took 192 Blind games and followed the positions where a rise had just happened and a new piece had room to spawn. Of the 27 with no empty row left at the top, three ended in the next five placements. Only three of 464 ended that quickly with four empty rows. We used the [observed rates](AUDIT.md) to assign a small cost for leaving the next player a difficult stack, even when it can survive the rise.

Nobody gets a preview of the wave. The engine knows how long it has been since the last one. Once four pieces have passed quietly, the next could bring a rise. After fourteen, it must. There are seven possible sizes. We try each size against a projected field, check whether the next piece could appear and charge for how little space would remain. The same projected field can cost more at the end of a quiet stretch.

## Two sets of 512 starts

Every pair used the same deal and a limit of 4,000 placements. Both players had the same fitted field costs, five previews and Strong search. The experimental player also used the five-piece estimate. All **5,924,073 placements and 19,231,627 commands** ran through the game rules. There were no interrupted searches or substitutions.

| Measure | [First series](risk-main-stats.json) | [Second series](risk-repeat-stats.json) |
|---|---:|---:|
| Mean, before → after | 2,857.60 → 2,958.50 | 2,830.56 → 2,923.79 |
| Gain, paired 95% interval | +100.90 [1.63, 199.70] | +93.22 [0.42, 188.46] |
| Mean of shortest 128, before → after | 782.55 → 956.74 | 750.66 → 905.77 |
| Gain in shortest quarter, 95% interval | +174.19 [56.69, 306.61] | +155.10 [31.48, 280.56] |
| Reached the limit | 253 → 259 | 240 → 252 |
| Longer / shorter / equal | 125 / 98 / 289 | 126 / 82 / 304 |
| Planner CPU per piece | +0.86% | +0.70% |

Both lower bounds for the overall gain are close to zero. The evidence is clearer for the short games. Almost half the runs reached the cap, so these measurements cannot tell us how long those survivors would have lived.

We specified the [selection and confirmation rules](PLAN.md) in advance. The five-piece estimate did best of the eight new settings. A previous formula that charges only for immediate losses scored higher in development. Its [earlier confirmation](../README.md) at five previews did not establish a gain. There was no head-to-head confirmation against that formula here. Neither result justifies changing the separate [Max player](../max/README.md).

## Replay the wins and losses

In **Replays → Two ways to play → Compare two files**, open a pair below. **Split** jumps to their first different input. You can open a single file, press **J**, enter the turn and choose **Compare landings**. That review knows the actual size of the wave. The live player did not.

| Deal | Without the table | With it | Where to look |
|---|---:|---:|---|
| 2552127 | [63](examples-risk-main/risk-main-2552127-stock.zspin) | [4,000](examples-risk-main/risk-main-2552127-risk.zspin) | They split at 33. Seven rows arrive on 63. Two of 68 landings could save the first player. |
| 2552178 | [4,000](examples-risk-main/risk-main-2552178-stock.zspin) | [563](examples-risk-main/risk-main-2552178-risk.zspin) | All 26 final placements lose. [An earlier save](examples-risk-main/risk-main-2552178-risk-save.zspin) turns the Z on piece 530. |
| 2553130 | [94](examples-risk-repeat/risk-repeat-2553130-stock.zspin) | [4,000](examples-risk-repeat/risk-repeat-2553130-risk.zspin) | The first difference is on 93. The next wave brings three rows. The players have room for two and six. |
| 2553252 | [4,000](examples-risk-repeat/risk-repeat-2553252-stock.zspin) | [114](examples-risk-repeat/risk-repeat-2553252-risk.zspin) | Of 70 landings, 45 overflow and 24 block the next piece. Find the one that lets you play on. |

The [longer recovery](examples-risk-repeat/risk-repeat-2553252-risk-save.zspin) on 2553252 goes back to 111, uses Hold to bring in the T and plays through 122. It gives you eight more pieces past the original loss. A last-second escape on 114 promises only the next spawn.

## Try the loss yourself

Open **Replays → Try a highlight → Blind · One in 70** or start at `#one-in-70`. Leave the wave at six rows. You can try the turn yourself with the original board or look through every reachable placement. **Safe only** gives the answer away.

With the default keys press **X**, hold **←** to the wall, then press **↑**. This clears one row and saves the next spawn. A placement that stays inside the field can still put a block where the following piece must appear.

## Audit

[Rebuild the table](AUDIT.md), [inspect the experimental patch](risk.patch) or check the [frozen inputs](locked.sha256). The larger gains and losses above were selected mechanically from each completed series. [First series](examples-risk-main/cases.jsonl) and [repeat](examples-risk-repeat/cases.jsonl) keep the legal landing counts and input routes. [First saves](examples-risk-main/recoveries.jsonl) and [repeat saves](examples-risk-repeat/recoveries.jsonl) include every step from the fork.

To regenerate these examples, set `ZSPIN_VERSIONS` to the extracted versions and run from the v118max `tetris` directory. Set `STUDY` to this folder. Give each run a new output directory.

```sh
for series in risk-main risk-repeat
do
  dest="$PWD/inspect-$series"
  mkdir "$dest"
  node "$STUDY/lookback.cjs" "$STUDY" "$series" "$dest" > "$dest/cases.jsonl"
  cmp "$dest/cases.jsonl" "$STUDY/examples-$series/cases.jsonl"
  node "$STUDY/rescue.cjs" "$dest" > "$dest/recoveries.jsonl"
  cmp "$dest/recoveries.jsonl" "$STUDY/examples-$series/recoveries.jsonl"
done
```

## What reached the game

[The combined patch](combined.patch) takes v118max to v120verified. The [cost change](adopt.patch) went first, followed by the [playable loss](example.patch). The first complete test run caught a stale assertion. The old contract forbade every five-preview request with an age since the last wave. The new contract accepts one specific combination. The [updated test](clock-test.patch) switches between three, four and five previews, rejects the wrong evaluator for every length and checks seven incompatible flags or values at five. It also compares the warm result to a fresh one at ages 0, 10 and 14.

In a comparison with the frozen research builds and the previous release, 17,757 requests across 258 settings returned the expected decisions. The 144 native release tests, release tests on WebAssembly, 491 host tests and 237 Chromium checks passed. The [live comparison](../../../latency/follow/README.md) compared the actual engine change before we added the example or adjusted the native test. With fourfold CPU slowdown, both builds used backups on three cold starts.
