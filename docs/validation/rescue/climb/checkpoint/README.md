# How much time did a checkpoint take?

The combined change cut the portion of the rescue scan outside the solver by 35%. The full scan used 8% less CPU. This small test helped choose a way to copy positions. It says little about how long somebody on a phone has to wait for a result.

The first attempt copied directly onto a prototype. I gave each of the four failing recordings to each build twice. [The first trial](first/) went from 875 to 891 ms outside the solver. In [the second trial](second/) I constructed the game state from the existing position and gave it independent copies of the field, masks, bags, pieces and both random streams. Finally I replaced two generic deep copies in the last event and technique counters. Replay checkpoints keep their own working histories. The game still tests that an edit on one branch leaves its neighbor intact.

| Second trial | Outside the solver | Mean of per-scan p95 slices | Full scan |
| --- | ---: | ---: | ---: |
| v83line | 868 ms | 8.14 ms | 3,532 ms |
| [Copy constructor](v84hand.patch) | 656 ms | 6.62 ms | 3,320 ms |
| [Combined](v84both.patch) | 567 ms | 5.99 ms | 3,233 ms |

A slice starts when the generator receives answers and stops when it returns or requests more work. [review.cjs](review.cjs) uses Node's thread CPU clock in microseconds. The outside portion also includes the initial generator call. This test deliberately used the same solver and search width, before adding the extra attempts. Each variant patch applies independently to v83line, including the [discarded version](v84copy.patch).

To repeat, set `study` to this directory's absolute path. Unpack `../development.tar.gz` into an empty directory, set `input` to its path and run from each build's `tetris` folder.

```sh
for i in 1 2; do
  node "$study/review.cjs" "$input"/deals/{1283004,1283046,1283102,1283055}.zspin
done
```

The archived logs omit the absolute path to the data folder.
