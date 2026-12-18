# What does the hundredth piece do?

**1,959 of 2,048 new Sprint games reached 40 lines in exactly 100 pieces.** An empty field needs 400 filled cells for 40 lines. Every piece adds four. The only way to finish in 100 is to leave no cells behind. A straight drop that saves one keypress can easily waste a whole piece later.

During the last eleven placements the Sprint player looks for openings that work with several possible draws. It counts ways the small remaining gaps fit hypothetical combinations of pieces, with hold and the public bag taken into account. Once six placements remain and the queue covers them, it can test real finishes and compare their commands. A possible shape fit is a planning hint. A reported finish needs a legal sequence. See [setup scoring](../../../../../engine/src/planner/prepare/endgame.rs) and the [last six placements](../../../../../engine/src/planner/sprint.rs).

See [the later 10,000-game study](late/README.md) for the change that brought the 100-piece rate to 98.04%. Try the [comparison on piece 93](lesson/README.md) to see why giving up an easy single can help.

## Fixed work

These are new paired games against the previous Sprint policy in v42s. The v43s policy was integrated into v44. Each game has a 160-piece cap, hold and no deadline. All 6,656 games cleared and all 666,244 placements passed host checks.

| Search | Seeds | Reached 100 before → after | Took 102+ before → after | Mean commands before → after |
|---|---:|---:|---:|---:|
| [Strong](sprint43/sprint43.json) | 241401–243448 | 1,853 → 1,959 | 38 → 3 | 241.03 → 239.68 |
| [Quick](sprint43q/sprint43q.json) | 243501–244012 | 461 → 484 | 8 → 3 | 241.87 → 240.68 |
| [Max](sprint43m/sprint43m.json) | 244101–244612 | 473 → 493 | 5 → 1 | 240.88 → 239.35 |
| [Strong, four previews](sprint43c/sprint43c.json) | 244701–244956 | 191 → 191 | 12 → 12 | 242.13 → 242.13 |

Except for the last row, every game used five previews. At Strong, 161 games took fewer pieces and 44 took more. The mean fell from 100.115 to 100.045. With four previews the new setup logic stayed off and all 256 replay digests matched. Each linked directory holds both builds’ compressed game records and a paired report. The [earlier v37 study](v37-study.tar.gz) includes development trials, held-out seeds, costs and the original selection procedure. Its 6,000-game Strong comparison used 17.3% more planner CPU. Expansion counts omit some setup work.

## In a browser

I tested the [same eight seeds](sprint43live.json) in headless Chromium at 30 pieces per second. The earlier builds gained only the Sprint benchmark entry point. Replay verified all 4,809 placements. In ordinary Strong play the new build reached 100 every time and executed the full reference commands on all 800 pieces. The earlier build reached 100 in five games. Under sixfold CPU throttling the new build reached 100 seven times at Strong and six at Max. In those two sets the final section from piece 91 used the reference commands on 79 of 81 and 79 of 82 placements. Timing and earlier fallback moves can change the ending. Eight seeds are a delivery check, with too few games to rank policies by live success.

[Browser measurements](browser.jsonl.gz) include speed, provisional answers and late replies. From a built `tetris` directory, one repeat looks like this.

```sh
node bench/live.cjs --mode sprint --profile Sprint --quality strong --previews 5 --seed 245101 --pps 30 --cpu 6 --limit 120
```

### Follow-up studies

* [Save the T?](lesson/README.md) freezes the board on piece 93. Both choices face all 720 orders of the unseen pieces.
* [Starting the finish earlier](late/README.md) tests a revised endgame on 10,000 new deals.
* [A pocket under the I](entry/README.md) checks which endings a piece can really reach, then races 10,000 new deals.
* [Faster finishes](performance/README.md) measures the change in CPU time when the selected moves stay the same, then checks how often those moves arrive in time in a browser.
