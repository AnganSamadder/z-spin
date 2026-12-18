# Stop digging when the job is done

See also [the later Dig comparison](forecast/README.md), including the zero-preview rematch and all three historical players.

At the end of [seed 3](../../../tetris/test/fixtures/dig-last.zspin), a T can clear the last gray row. The previous player put that T in hold and placed an O instead. It liked the shape of the stack several moves later. In Dig, those later moves don't exist.

The Survival player now gives a finished dig priority at the first complete layer that reaches it. A final clear does not need room for another spawn. The cache distinguishes a timed dig from an endless game on the same board. In the browser, the last search can beat the provisional estimate by **finishing sooner**. [Seed 632](../../../tetris/test/fixtures/dig-two.zspin) tests a two-piece finish against a provisional three-piece plan.

To try either position, import it through **Replays**. Move the slider to the end, choose **Take over**, select Survival and ask for a hint. In seed 3, the first T ends the run in 18 pieces. In seed 632, play the L first to finish in two pieces. The archives below measure deterministic search. Live timing and input can change a choice.

## Results

Both versions finished every game in this test. With five previews the new one usually saved one piece. It also searched fewer placements, down from 7,829 to 5,880 per lock in Dig 10 and from 7,945 to 6,796 in Dig 16. The run totals were 6,144 games, 158,194 verified locks and 508,575 inputs. Every chosen landing passed its first route check.

| Mode | Previews | Seed pairs | Pieces before → after | Slowest quarter | Pieces saved, 95% interval | Faster / tied / slower |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dig 10 | 5 | 1,024 | 17.41 → 16.38 | 20.99 → 19.59 | 1.03 [0.96, 1.10] | 575 / 448 / 1 |
| Dig 16 | 5 | 1,024 | 28.97 → 27.80 | 33.42 → 32.03 | 1.16 [1.08, 1.24] | 616 / 406 / 2 |
| Dig 10 | 2 | 256 | 19.14 → 18.33 | 23.91 → 23.00 | 0.81 [0.69, 0.93] | 128 / 128 / 0 |
| Dig 16 | 2 | 256 | 32.13 → 31.33 | 38.83 → 37.92 | 0.80 [0.66, 0.95] | 117 / 139 / 0 |
| Dig 10 | 0 | 256 | 29.93 → 29.45 | 40.83 → 40.34 | 0.47 [0.36, 0.60] | 75 / 180 / 1 |
| Dig 16 | 0 | 256 | 47.90 → 47.51 | 61.08 → 60.63 | 0.39 [0.31, 0.49] | 72 / 184 / 0 |

I paired the same queues and garbage layouts at Strong without a clock. Each interval uses 10,000 resamples of the seeds in its row. The five-preview pairs used seeds 268001–269024. The other four rows used 269101–269356. The cap was 100 pieces. Each build's slowest quarter contains its own longest runs. Paired differences use unrounded game lengths. The four slower finishes were Dig 16 on 268612 and 268676, Dig 10 on 268955, and Dig 10 with no previews on 269209. The last one took four extra pieces. The others took one.

## Recheck

The compact archives keep every run's command digest, lock totals, inputs, clears and search counts. From `tetris`, the following loop pairs them again. A failure costs the full limit in a race, so an early top-out cannot look like a fast time.

```sh
d=../docs/validation/dig
for game in dig-5 deep-5 dig-2 deep-2 dig-0 deep-0
do
    node bench/compare.cjs "$d/$game-before.jsonl.gz" "$d/$game-after.jsonl.gz"
done
node bench/play.cjs --mode dig --quality strong --limit 100 --seed 268955 --replay slower.zspin
```

The two WebAssembly SHA-256 hashes are `fd8a5ec4b410e84041abdce84000fea735e7b6e25ef3dd2198ceee2121b91bbc` and `1495be2bfc9c83435f47a858abaabd3142b83e0f6e80001332425a8b9a9a039d`. The command uses your installed build. Later searches can choose different moves.
