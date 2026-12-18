# Looking one draw further with two previews

**Keep the current Strong player.** The wider search with a choice of replies reached 3,000 pieces on 28 more deals. It also turned some wins into very short games. It used 46% more search work per piece and the average gain remains uncertain.

## The decision that can wait

Imagine you put the Z under the left lip. When the next preview is revealed, you may want a flat stack if it is an O and an open column if it is an I. Our usual forecast rates each continuation separately. The [reply experiment](v105g.patch) lets you defer that part of the decision. Every possible draw can take a different continuation provided the first move, including any hold, is identical. The current queue stays public. The [width experiment](v105w.patch) carries up to 64 fields when the player faces pressure. We also tried [both](v105b.patch).

In the [development games](two105-results.json), putting both changes together improved all three capped means. Blind and Torrent both lost ground on the shortest quarter. Only ordinary Survival, called `burst` in the results, qualified for new deals under the [plan](PLAN.md). We [froze the choice](locked.json) before opening those games.

## What happened in 512 new games per side

| Strong, two previews | v104save | Both changes |
|---|---:|---:|
| Mean pieces through 3,000 | 1,655.23 | 1,724.05 |
| Reached 3,000 | 131 | 159 |
| Mean of shortest 128 runs | 350.36 | 351.71 |
| Placements searched per piece | 15,439 | 22,520 |

The candidate lasted longer on 202 deals, less on 175 and equally long on 135. On 2511317 the result improved from 128 to the limit. On 2511397 it fell from the limit to 113. The [paired difference](two105burst-results.json) was +68.83 pieces, with an interval from −45.04 to +180.70. We kept the planned 98⅓% interval to allow for three possible comparisons. The cap hides differences beyond 3,000.

## Check the records

The real host verified 2,653,900 placements and 8,673,295 commands across all 2,176 games. Every turn completed without an interruption or a substitute target. The experiment fixed the search budget. More placements searched may cost more time in a browser.

Run `python3 -B check.py` here to check the saved deals, player settings, selection, confidence interval and digests. To replay them, extract v104save, v105w, v105g and v105b from the version archive, provide the project's matching `tetris/node_modules` for each and use a new output directory.

```sh
ZSPIN_VERSIONS=/absolute/path/to/versions JOBS=1 bash repeat.sh ./repeated
```

[The runner](repeat.sh) checks all four source manifests. It repeats selection and compares every game after removing just the two wall-clock readings.
