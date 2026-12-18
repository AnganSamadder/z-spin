# Can Spin build a triple and survive the next wave?

**Yes on Pulse.** Spin made 102 T-spin triples in 256 practice games, up from zero. Its combined rate of doubles and triples rose from 7.50 to 8.84 per 100 pieces. All 512 games in that pair reached the 450-piece cap. See one yourself in Replays → Try a highlight → T-spin triple. The setup is from Pulse seed 290001, before piece 32.

## How the style changed

Earlier versions recognized a few specific ways to turn a T under an overhang. The new one follows legal horizontal moves, drops, both quarter turns and a half turn at each height. It groups possible positions in bit sets. On 500,000 varied starting positions a slower move-by-move reference agreed on 20,913,056 landings, including 426,387 spins and 27,845 triples. There is still a second check. The browser has to play a valid route and earn the predicted spin.

The style prefers multiple lines, prices a wasted T more heavily, and pays more for a stack above eight rows. In Practice, Spin can keep a setup until three covered holes, seven rows of space or a public rise due within four pieces leaving seven rows. In ordinary play its original safety switch stays in force. The public board and forecast remain the entire source of information.

## First comparison

The files starting with `v37` and `v38spin` are release WebAssembly games with the same host rules and matched seeds. Five previews, Strong unless specified, no time limit on a decision. A cap is a count of placements. “Large” means a T-spin clearing two or three rows. The table shows totals per hundred placements. Intervals in the script use 10,000 paired resamples of the differences between per-game rates.

| Practice | Pairs | Cap | Earlier large | New large | Earlier mean pieces | New mean pieces |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pulse | 256 | 450 | 7.497 | 8.844 | 450 | 450 |
| Surge | 128 | 450 | 2.505 | 3.201 | 450 | 450 |
| Free play | 128 | 450 | 10.285 | 11.125 | 450 | 450 |
| Survival | 256 | 1,100 | 2.695 | 3.210 | 970.75 | 1,012.14 |
| Blind survival | 256 | 1,100 | 2.846 | 3.513 | 856.57 | 816.52 |
| Pulse, Quick | 96 | 450 | 5.919 | 7.375 | 450 | 450 |
| Pulse, Max | 96 | 450 | 8.521 | 9.472 | 450 | 450 |

The primary improvement was 1.346 more big spins per hundred pieces in Pulse, with a 95% paired interval from 1.229 to 1.463. The average gain of 41.4 pieces in Survival had an interval from 8.8 to 73.9. Blind practice lost 40.1 pieces, with an interval from −85.2 to +5.2. That warning led to a separate test.

The ordinary Spin player also improved its double and triple rate across all four tests. On 128 Blind games capped at 880 it averaged 781.86 pieces, up from 750.45. The difference in length remains uncertain. The full sample was 3,456 games, 2,201,895 verified placements and 7,310,947 commands.

## A different rule when the wave is hidden

I screened ten choices on 96 separate Blind seeds. I chose to begin digging at four garbage rows instead of five in Spin Practice, only in Blind. That leaves a row for a wave that can arrive without warning. I then froze the rule and tested three builds on 512 more matched seeds from 299001 through 299512. I required a survival gain over the first change and retention of at least 80% of its large spins per hundred. All three had five previews, Strong, Practice on and a 1,500-piece cap.

| Build | Mean pieces | Mean of shortest quarter | Reached cap | Large per 100 | Triples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier v37 | 1,033.88 | 275.55 | 226 | 2.821 | 0 |
| New v38b | 1,045.34 | 262.75 | 232 | 3.428 | 176 |
| Earlier digging v38g | 1,100.05 | 328.76 | 259 | 2.922 | 127 |

On fresh seeds, v38b did slightly better than v37 in mean length. The initial loss did not repeat. Digging earlier still bought 54.7 more pieces than v38b, with a paired interval of 10.3 to 97.6, and retained 85.2% of the combined double and triple rate. Against v37 the average improvement was 66.2 pieces, with an interval of 24.2 to 110.6. This separate sample covers 1,627,793 placements. Individual runs can end much earlier.

## Check it

Run `python3 spin-report.py` and `python3 blind-report.py` in this directory to check the compressed raw results. Both require every planned placement to verify without switching to another target. Timing reflects a busy test machine. To play one of the same seeds on the current build, run the following from `tetris/`.

```sh
node bench/play.cjs --mode pulse --profile Spin --practice --quality strong --previews 5 --seed 290001 --games 1 --limit 450
node bench/play.cjs --mode blind --profile Spin --practice --quality strong --previews 5 --seed 299001 --games 1 --limit 1500
```

For the exact movement check, run `SPIN_N=500000 cargo test --release` in `engine/`. The games here document specific revisions. A later release can choose a different move. The saved highlight always uses the actual inputs, independently of the current search.
