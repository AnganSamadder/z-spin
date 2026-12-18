# All matchups on the Z-Spin field

See [the interpretation](README.md) and [how to replay](REPLAY.md). CC1 is the original Cold Clear. CC2 is Cold Clear 2. Scores are from Z-Spin's seat. Each game gives one point for a win, half for a draw. Every seed gets two games with seats swapped.

## Results

The win, draw, loss and invalid counts include all games. The score discards both games of a pair with an invalid result. The interval uses 10,000 draws of whole intact pairs. The last column counts all legal results and gives each disputed game zero points or a full point. It is a sensitivity range, separate from the sampling interval.

The pilot blocks set the two delays. The main series tested v79w. The repeat tested v121sprint on other deals using the same delays. Balance and headstart are two other clock settings. Halves and quarters are the two sides of the rotation experiment. No row contributes to any other row's score.

| Series · opponent · records | Intact pairs | Wins | Draws | Losses | Invalid | Score [95%] | All deals, extreme bounds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [main-CC1](main-CC1.jsonl.gz) | 1,067 / 1,068 | 2,104 | 0 | 31 | 1 | 98.55% [98.03–99.02%] | 98.50–98.55% |
| [main-CC2](main-CC2.jsonl.gz) | 1,062 / 1,068 | 2,075 | 0 | 55 | 6 | 97.41% [96.70–98.07%] | 97.14–97.43% |
| [balance-CC1](balance-CC1.jsonl.gz) | 1,023 / 1,024 | 1,998 | 0 | 49 | 1 | 97.61% [96.87–98.29%] | 97.56–97.61% |
| [balance-CC2](balance-CC2.jsonl.gz) | 1,023 / 1,024 | 1,989 | 0 | 58 | 1 | 97.17% [96.38–97.90%] | 97.12–97.17% |
| [headstart-CC1](headstart-CC1.jsonl.gz) | 256 / 256 | 481 | 0 | 31 | 0 | 93.95% [91.80–95.90%] | 93.95–93.95% |
| [headstart-CC2](headstart-CC2.jsonl.gz) | 256 / 256 | 504 | 0 | 8 | 0 | 98.44% [97.27–99.41%] | 98.44–98.44% |
| [repeat-CC1](repeat-CC1.jsonl.gz) | 256 / 256 | 499 | 0 | 13 | 0 | 97.46% [95.90–98.63%] | 97.46–97.46% |
| [repeat-CC2](repeat-CC2.jsonl.gz) | 256 / 256 | 497 | 0 | 15 | 0 | 97.07% [95.51–98.44%] | 97.07–97.07% |
| [halves-CC1](halves-CC1.jsonl.gz) | 128 / 128 | 238 | 0 | 18 | 0 | 92.97% [89.45–96.09%] | 92.97–92.97% |
| [halves-CC2](halves-CC2.jsonl.gz) | 128 / 128 | 252 | 0 | 4 | 0 | 98.44% [96.88–99.61%] | 98.44–98.44% |
| [quarters-CC1](quarters-CC1.jsonl.gz) | 128 / 128 | 232 | 0 | 24 | 0 | 90.62% [86.72–94.14%] | 90.62–90.62% |
| [quarters-CC2](quarters-CC2.jsonl.gz) | 128 / 128 | 249 | 0 | 7 | 0 | 97.27% [95.31–99.22%] | 97.27–97.27% |

### Pilot results


| Series · opponent · records | Intact pairs | Wins | Draws | Losses | Invalid | Score [95%] | All deals, extreme bounds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [pilot1-CC1](pilot1-CC1.jsonl.gz) | 32 / 32 | 64 | 0 | 0 | 0 | 100.00% [100.00–100.00%] | 100.00–100.00% |
| [pilot1-CC2](pilot1-CC2.jsonl.gz) | 32 / 32 | 64 | 0 | 0 | 0 | 100.00% [100.00–100.00%] | 100.00–100.00% |
| [pilot2-CC2](pilot2-CC2.jsonl.gz) | 32 / 32 | 63 | 0 | 1 | 0 | 98.44% [95.31–100.00%] | 98.44–98.44% |

## Clocks on intact pairs

All costs are per decision in milliseconds. In each pair of numbers Z-Spin is first, the visitor second. Delay is the time in microseconds before the relay asks for an answer. Both ratios divide visitor time by Z-Spin time. Bold rows meet both windows on the totals, 0.90–1.10 on CPU and 0.85–1.15 on reply time.

| Series · details | Decisions per side | Delay µs | CPU ms | CPU ratio | Reply ms | Reply ratio | Over 4 ms | Local search cut short |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **[pilot1-CC1](pilot1-CC1.json)** | 3,439 | 2700 | 3.176 / 2.866 | 0.902 | 3.211 / 3.146 | 0.980 | 1,416 / 156 | 1,385 |
| [pilot1-CC2](pilot1-CC2.json) | 3,366 | 2520 | 3.200 / 2.828 | 0.884 | 3.233 / 3.175 | 0.982 | 1,410 / 308 | 1,367 |
| **[pilot2-CC2](pilot2-CC2.json)** | 3,074 | 2890 | 3.383 / 3.207 | 0.948 | 3.436 / 3.671 | 1.068 | 1,631 / 806 | 1,598 |
| [main-CC1](main-CC1.json) | 109,839 | 2700 | 3.605 / 2.834 | 0.786 | 3.698 / 3.361 | 0.909 | 74,064 / 8,917 | 73,396 |
| [main-CC2](main-CC2.json) | 115,534 | 2890 | 3.608 / 3.216 | 0.891 | 3.705 / 3.751 | 1.012 | 78,692 / 32,853 | 77,935 |
| **[balance-CC1](balance-CC1.json)** | 112,284 | 3340 | 3.531 / 3.499 | 0.991 | 3.594 / 3.910 | 1.088 | 70,203 / 11,871 | 69,507 |
| **[balance-CC2](balance-CC2.json)** | 114,605 | 3230 | 3.575 / 3.554 | 0.994 | 3.630 / 4.017 | 1.106 | 74,862 / 45,617 | 74,177 |
| [headstart-CC1](headstart-CC1.json) | 35,240 | 9000 | 2.950 / 9.179 | 3.112 | 2.979 / 9.323 | 3.130 | 10,359 / 35,240 | 10,050 |
| [headstart-CC2](headstart-CC2.json) | 25,617 | 9000 | 3.009 / 9.255 | 3.076 | 3.039 / 9.620 | 3.165 | 8,131 / 25,617 | 7,905 |
| **[repeat-CC1](repeat-CC1.json)** | 27,098 | 2700 | 3.064 / 2.833 | 0.924 | 3.095 / 3.125 | 1.010 | 9,336 / 1,368 | 9,043 |
| **[repeat-CC2](repeat-CC2.json)** | 25,692 | 2890 | 3.096 / 3.155 | 1.019 | 3.127 / 3.513 | 1.123 | 9,096 / 4,616 | 8,806 |
| [halves-CC1](halves-CC1.json) | 16,783 | 9000 | 2.956 / 9.171 | 3.103 | 2.985 / 9.328 | 3.126 | 5,033 / 16,783 | 4,885 |
| [halves-CC2](halves-CC2.json) | 13,479 | 9000 | 2.993 / 9.264 | 3.095 | 3.023 / 9.612 | 3.180 | 4,177 / 13,479 | 4,056 |
| [quarters-CC1](quarters-CC1.json) | 17,959 | 9000 | 2.948 / 9.179 | 3.113 | 2.976 / 9.323 | 3.132 | 5,199 / 17,959 | 5,037 |
| [quarters-CC2](quarters-CC2.json) | 13,401 | 9000 | 3.003 / 9.284 | 3.091 | 3.033 / 9.621 | 3.172 | 4,203 / 13,401 | 4,082 |

## Include the legal mate of a disputed game

The same clock calculation over all games except the invalid ones. The other columns give legal draws that reached the turn limit, simultaneous deaths and all placements verified on both sides, including the accepted moves in invalid games.

| Series · audit | Decisions per side | CPU ratio | Reply ratio | Capped | Simultaneous | Locks including partial games | In disputed games |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [pilot1-CC1](pilot1-CC1-audit.jsonl.gz) | 3,439 | 0.902 | 0.980 | 0 | 0 | 6,878 | 0 |
| [pilot1-CC2](pilot1-CC2-audit.jsonl.gz) | 3,366 | 0.884 | 0.982 | 0 | 0 | 6,732 | 0 |
| [pilot2-CC2](pilot2-CC2-audit.jsonl.gz) | 3,074 | 0.948 | 1.068 | 0 | 0 | 6,148 | 0 |
| [main-CC1](main-CC1-audit.jsonl.gz) | 109,886 | 0.786 | 0.909 | 0 | 0 | 219,866 | 94 |
| [main-CC2](main-CC2-audit.jsonl.gz) | 115,852 | 0.891 | 1.012 | 0 | 0 | 232,062 | 358 |
| [balance-CC1](balance-CC1-audit.jsonl.gz) | 112,334 | 0.991 | 1.088 | 0 | 0 | 224,732 | 64 |
| [balance-CC2](balance-CC2-audit.jsonl.gz) | 114,636 | 0.994 | 1.106 | 0 | 0 | 229,338 | 66 |
| [headstart-CC1](headstart-CC1-audit.jsonl.gz) | 35,240 | 3.112 | 3.130 | 0 | 0 | 70,480 | 0 |
| [headstart-CC2](headstart-CC2-audit.jsonl.gz) | 25,617 | 3.076 | 3.165 | 0 | 0 | 51,234 | 0 |
| [repeat-CC1](repeat-CC1-audit.jsonl.gz) | 27,098 | 0.924 | 1.010 | 0 | 0 | 54,196 | 0 |
| [repeat-CC2](repeat-CC2-audit.jsonl.gz) | 25,692 | 1.019 | 1.123 | 0 | 0 | 51,384 | 0 |
| [halves-CC1](halves-CC1-audit.jsonl.gz) | 16,783 | 3.103 | 3.126 | 0 | 0 | 33,566 | 0 |
| [halves-CC2](halves-CC2-audit.jsonl.gz) | 13,479 | 3.095 | 3.180 | 0 | 0 | 26,958 | 0 |
| [quarters-CC1](quarters-CC1-audit.jsonl.gz) | 17,959 | 3.113 | 3.132 | 0 | 0 | 35,918 | 0 |
| [quarters-CC2](quarters-CC2-audit.jsonl.gz) | 13,401 | 3.091 | 3.172 | 0 | 0 | 26,802 | 0 |

## Where the attack came from

Every row in the next three tables uses intact pairs. First credit the ordinary clear of the same number of lines. A T-spin adds its premium. Then add the bonuses for back-to-back, a perfect clear and a combo. The total is attack. Incoming rows can absorb a portion. Only the remainder is sent. All quantities use **rows per 100 pieces**. Every game is replayed by [account.cjs](account.cjs).

| Series · player | Normal | Spin premium | Back-to-back | Perfect clear | Combo | Attack | Canceled | Sent | Risen |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [main-CC1 · Z-Spin](main-points.json) | 12.78 | 28.53 | 6.00 | 0.77 | 32.16 | 80.25 | 12.69 | 67.56 | 20.03 |
| [main-CC1 · CC1](main-points.json) | 22.68 | 11.50 | 1.31 | 0.03 | 10.38 | 45.91 | 13.15 | 32.77 | 52.09 |
| [main-CC2 · Z-Spin](main-points.json) | 12.39 | 27.25 | 5.20 | 0.67 | 37.83 | 83.34 | 16.90 | 66.44 | 24.55 |
| [main-CC2 · CC2](main-points.json) | 26.01 | 20.55 | 2.96 | 0.08 | 5.31 | 54.91 | 13.35 | 41.56 | 50.59 |
| [balance-CC1 · Z-Spin](balance-points.json) | 12.69 | 28.16 | 5.82 | 0.76 | 35.08 | 82.51 | 13.99 | 68.52 | 20.96 |
| [balance-CC1 · CC1](balance-points.json) | 23.66 | 12.66 | 1.48 | 0.05 | 11.83 | 49.68 | 14.65 | 35.02 | 51.64 |
| [balance-CC2 · Z-Spin](balance-points.json) | 12.34 | 27.39 | 5.19 | 0.59 | 38.22 | 83.73 | 17.36 | 66.37 | 24.61 |
| [balance-CC2 · CC2](balance-points.json) | 26.38 | 21.02 | 3.09 | 0.06 | 5.36 | 55.91 | 13.84 | 42.07 | 50.22 |
| [headstart-CC1 · Z-Spin](headstart-points.json) | 12.60 | 27.32 | 5.43 | 0.51 | 46.95 | 92.81 | 20.77 | 72.03 | 25.53 |
| [headstart-CC1 · CC1](headstart-points.json) | 26.31 | 17.60 | 2.70 | 0.17 | 19.69 | 66.47 | 20.01 | 46.46 | 49.98 |
| [headstart-CC2 · Z-Spin](headstart-points.json) | 12.56 | 28.11 | 5.67 | 0.66 | 42.27 | 89.26 | 18.92 | 70.35 | 26.02 |
| [headstart-CC2 · CC2](headstart-points.json) | 27.99 | 22.41 | 4.06 | 0.09 | 4.37 | 58.93 | 13.89 | 45.04 | 53.40 |
| [repeat-CC1 · Z-Spin](repeat-points.json) | 12.96 | 28.63 | 6.21 | 0.91 | 37.32 | 86.02 | 14.85 | 71.17 | 21.95 |
| [repeat-CC1 · CC1](repeat-points.json) | 23.57 | 13.55 | 1.51 | 0.07 | 13.14 | 51.83 | 14.93 | 36.90 | 53.92 |
| [repeat-CC2 · Z-Spin](repeat-points.json) | 12.88 | 28.33 | 5.87 | 1.05 | 38.21 | 86.35 | 16.90 | 69.45 | 24.89 |
| [repeat-CC2 · CC2](repeat-points.json) | 25.99 | 21.21 | 3.14 | 0.09 | 5.04 | 55.47 | 13.59 | 41.88 | 52.97 |
| [halves-CC1 · Z-Spin](halves-points.json) | 12.36 | 27.84 | 5.52 | 0.82 | 45.96 | 92.51 | 19.54 | 72.97 | 25.55 |
| [halves-CC1 · CC1](halves-points.json) | 26.06 | 17.43 | 2.79 | 0.00 | 19.25 | 65.52 | 20.33 | 45.19 | 50.50 |
| [halves-CC2 · Z-Spin](halves-points.json) | 12.61 | 28.51 | 5.71 | 0.89 | 41.58 | 89.31 | 19.63 | 69.68 | 25.82 |
| [halves-CC2 · CC2](halves-points.json) | 28.33 | 22.01 | 4.04 | 0.18 | 5.76 | 60.33 | 14.77 | 45.56 | 52.13 |
| [quarters-CC1 · Z-Spin](quarters-points.json) | 12.21 | 26.50 | 5.29 | 0.70 | 47.27 | 91.97 | 20.81 | 71.16 | 25.93 |
| [quarters-CC1 · CC1](quarters-points.json) | 26.35 | 17.13 | 2.61 | 0.07 | 20.59 | 66.75 | 19.81 | 46.94 | 49.05 |
| [quarters-CC2 · Z-Spin](quarters-points.json) | 11.87 | 27.24 | 5.33 | 0.72 | 44.73 | 89.88 | 19.38 | 70.50 | 25.30 |
| [quarters-CC2 · CC2](quarters-points.json) | 28.44 | 22.47 | 4.33 | 0.13 | 5.10 | 60.47 | 15.59 | 44.88 | 52.12 |

## Direct half turns

One row per player. Multiple direct half turns on the same placement count once. Two taps means replacing each direct half turn with two clockwise or two counterclockwise inputs worked. Other route means a different path with quarter turns worked. Cells means that no such path reached the occupied squares. Credit means a path reached them but the local spin label differed. Affected games have at least one placement in either of those last two groups. The subsequent score can change if an earlier choice has to change.

| Series · player | Placements | With half turn | Two taps | Other route | Cells | Credit | Affected games |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [main-CC1 · Z-Spin](main-credit.json) | 109,839 | 10,054 | 8,464 | 598 | 992 | 0 | 789 / 2,134 |
| [main-CC1 · CC1](main-credit.json) | 109,839 | 13,231 | 12,344 | 887 | 0 | 0 | 0 / 2,134 |
| [main-CC2 · Z-Spin](main-credit.json) | 115,534 | 10,892 | 9,251 | 654 | 986 | 1 | 782 / 2,124 |
| [main-CC2 · CC2](main-credit.json) | 115,534 | 10,695 | 10,104 | 591 | 0 | 0 | 0 / 2,124 |
| [balance-CC1 · Z-Spin](balance-credit.json) | 112,284 | 10,361 | 8,751 | 597 | 1,013 | 0 | 758 / 2,046 |
| [balance-CC1 · CC1](balance-credit.json) | 112,284 | 12,995 | 12,128 | 867 | 0 | 0 | 0 / 2,046 |
| [balance-CC2 · Z-Spin](balance-credit.json) | 114,605 | 10,935 | 9,212 | 643 | 1,080 | 0 | 821 / 2,046 |
| [balance-CC2 · CC2](balance-credit.json) | 114,605 | 10,490 | 9,893 | 597 | 0 | 0 | 0 / 2,046 |
| [headstart-CC1 · Z-Spin](headstart-credit.json) | 35,240 | 3,364 | 2,861 | 219 | 284 | 0 | 204 / 512 |
| [headstart-CC1 · CC1](headstart-credit.json) | 35,240 | 3,848 | 3,585 | 263 | 0 | 0 | 0 / 512 |
| [headstart-CC2 · Z-Spin](headstart-credit.json) | 25,617 | 2,471 | 2,097 | 161 | 213 | 0 | 175 / 512 |
| [headstart-CC2 · CC2](headstart-credit.json) | 25,617 | 2,228 | 2,096 | 132 | 0 | 0 | 0 / 512 |
| [repeat-CC1 · Z-Spin](repeat-credit.json) | 27,098 | 2,507 | 2,129 | 130 | 248 | 0 | 187 / 512 |
| [repeat-CC1 · CC1](repeat-credit.json) | 27,098 | 3,147 | 2,943 | 204 | 0 | 0 | 0 / 512 |
| [repeat-CC2 · Z-Spin](repeat-credit.json) | 25,692 | 2,370 | 2,034 | 142 | 194 | 0 | 163 / 512 |
| [repeat-CC2 · CC2](repeat-credit.json) | 25,692 | 2,291 | 2,183 | 108 | 0 | 0 | 0 / 512 |
| [halves-CC1 · Z-Spin](halves-credit.json) | 16,783 | 1,609 | 1,392 | 79 | 138 | 0 | 103 / 256 |
| [halves-CC1 · CC1](halves-credit.json) | 16,783 | 1,853 | 1,718 | 135 | 0 | 0 | 0 / 256 |
| [halves-CC2 · Z-Spin](halves-credit.json) | 13,479 | 1,293 | 1,092 | 94 | 107 | 0 | 84 / 256 |
| [halves-CC2 · CC2](halves-credit.json) | 13,479 | 1,171 | 1,105 | 66 | 0 | 0 | 0 / 256 |
| [quarters-CC1 · Z-Spin](quarters-credit.json) | 17,959 | 0 | 0 | 0 | 0 | 0 | 0 / 256 |
| [quarters-CC1 · CC1](quarters-credit.json) | 17,959 | 0 | 0 | 0 | 0 | 0 | 0 / 256 |
| [quarters-CC2 · Z-Spin](quarters-credit.json) | 13,401 | 0 | 0 | 0 | 0 | 0 | 0 / 256 |
| [quarters-CC2 · CC2](quarters-credit.json) | 13,401 | 0 | 0 | 0 | 0 | 0 | 0 / 256 |

## First shortage of room

Count the first time a player begins a turn with more rows ready to enter, up to the six-row cap, than there are empty rows above its stack. Clearing can postpone the rise. A move can still end the game before a rise. The survival count checks the end of that placement. The win count checks the recorded result of that game. Cases after a first shortage have no effect on these numbers.

| Series · player | Games | In trouble | Cleared | Still playing | Won the game |
| --- | ---: | ---: | ---: | ---: | ---: |
| main-CC1 · Z-Spin | 2134 | 40 | 27 | 27 | 25 |
| main-CC1 · CC1 | 2134 | 1347 | 628 | 628 | 1 |
| main-CC2 · Z-Spin | 2124 | 67 | 51 | 51 | 32 |
| main-CC2 · CC2 | 2124 | 1426 | 731 | 731 | 5 |
| balance-CC1 · Z-Spin | 2046 | 49 | 31 | 31 | 19 |
| balance-CC1 · CC1 | 2046 | 1294 | 647 | 647 | 0 |
| balance-CC2 · Z-Spin | 2046 | 67 | 48 | 48 | 33 |
| balance-CC2 · CC2 | 2046 | 1387 | 733 | 733 | 4 |
| headstart-CC1 · Z-Spin | 512 | 34 | 21 | 21 | 18 |
| headstart-CC1 · CC1 | 512 | 328 | 183 | 183 | 1 |
| headstart-CC2 · Z-Spin | 512 | 8 | 7 | 7 | 5 |
| headstart-CC2 · CC2 | 512 | 348 | 164 | 164 | 1 |
| repeat-CC1 · Z-Spin | 512 | 12 | 7 | 7 | 4 |
| repeat-CC1 · CC1 | 512 | 350 | 181 | 181 | 1 |
| repeat-CC2 · Z-Spin | 512 | 18 | 12 | 12 | 8 |
| repeat-CC2 · CC2 | 512 | 357 | 182 | 182 | 4 |
| halves-CC1 · Z-Spin | 256 | 24 | 15 | 15 | 10 |
| halves-CC1 · CC1 | 256 | 167 | 91 | 91 | 1 |
| halves-CC2 · Z-Spin | 256 | 14 | 11 | 11 | 10 |
| halves-CC2 · CC2 | 256 | 177 | 95 | 95 | 0 |
| quarters-CC1 · Z-Spin | 256 | 29 | 16 | 16 | 13 |
| quarters-CC1 · CC1 | 256 | 170 | 91 | 91 | 3 |
| quarters-CC2 · Z-Spin | 256 | 9 | 7 | 7 | 4 |
| quarters-CC2 · CC2 | 256 | 178 | 85 | 85 | 2 |

## Disputed endings

These do not change the scores. We ran the final position through [a separate move search](disputes.cjs) and played its landings in the game. Legal counts include losing placements. The last column counts choices with a legal next spawn after paying any incoming rows. Hold and play are counted separately. The visitor received no meter reading.

| Series · seed · visitor on | Turn | First reply | Waiting rows | Legal | Still alive |
| --- | ---: | ---: | ---: | ---: | ---: |
| [main-CC1 · 1292033 · left](main-disputes.jsonl) | 48 | blocked swap | 0 | 17 | 0 |
| [main-CC2 · 1291007 · left](main-disputes.jsonl) | 61 | empty | 1 | 51 | 51 |
| [main-CC2 · 1291040 · right](main-disputes.jsonl) | 40 | empty | 0 | 68 | 68 |
| [main-CC2 · 1291309 · right](main-disputes.jsonl) | 27 | blocked swap | 0 | 18 | 2 |
| [main-CC2 · 1291770 · left](main-disputes.jsonl) | 7 | empty | 0 | 43 | 43 |
| [main-CC2 · 1291812 · right](main-disputes.jsonl) | 15 | empty | 0 | 36 | 36 |
| [main-CC2 · 1291967 · left](main-disputes.jsonl) | 35 | empty | 0 | 51 | 2 |
| [balance-CC1 · 1294477 · left](balance-disputes.jsonl) | 33 | blocked swap | 3 | 17 | 1 |
| [balance-CC2 · 1294535 · right](balance-disputes.jsonl) | 34 | empty | 1 | 51 | 51 |

The files cover 11,632 games including the pilots. The referee checked 1,276,294 placements, of which 582 preceded 9 disputed endings. The last table covers the 9 disputes after the pilots.
