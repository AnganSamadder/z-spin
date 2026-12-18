# Finesse

**Finesse used 116,600 fewer commands over 174,650 placements in Free play.** It saved commands on all 499 paired seeds, while scoring fewer spins. Try it for a demonstration you can follow. Use Survival for digging under uncertain pressure.

## Try a shorter route

In Free play, choose seed 23 and switch off gravity. Tap left, tap right and drop. Open **Move analysis**. The same I can land with a single drop. The coach shows the landing and a route that saves two commands. Rewind the recording and check the same piece again.

The [coach](../../../tetris/src/modules/wasm/Finesse.ts) works backward from the most recent lock. It removes the rise, reinstates the cleared rows, takes out the four cells, and searches from the original spawn. If the player used hold, the route must also use it. An earned spin must still earn its spin. The coach replays the proposed route with the game's own inputs. It leaves out edited practice fields. When automatic falling or locking contributed, the suggestion describes how to do it without gravity.

Each accepted movement, wall shift, rotation, descent, hold or hard drop is one command. Holding a key can generate several commands. A single wall shift can cross nine columns. The counts describe the recorded actions and do not measure fingers or elapsed time.

## How the bot plays

At the first placement the [engine](../../../engine/src/planner/finesse.rs) works through legal commands in order of path length. Among paths reaching the same occupied cells it prices the first one, including hold and final drop. It pays extra for awkward entries or routes longer than three commands. Later layers use a cheaper estimate. The costs include intermediate board quality so a quick placement cannot avoid all responsibility for the next move. Garbage, a high stack or an imminent visible rise sends the decision to Survival. Blind hides that last warning.

## Held-out games

The study used 344501–344999 with hold, five previews and Strong search without wall-clock limits. Each player got identical pieces and gap streams. The first release of Finesse reproduced every recorded command digest, score and clear count in the 1,497 Free play, Survival and Blind reruns. We also checked 64 Free play pairs at each smaller preview count. With zero previews the saving fell to 3.02%.

| Free play, 350 placements per game | Survival | Finesse |
| --- | ---: | ---: |
| Commands per drop | 2.996 | 2.328 |
| One or two commands | 28.75% | 59.03% |
| At least four commands | 27.75% | 2.77% |
| Descent before locking | 11.19% | 0.47% |
| Credited spins | 1,321 | 1 |
| Average stack height | 2.45 | 2.90 |

The saving of 0.668 commands per piece has a paired 95% interval of 0.663–0.672 across seeds. Both profiles reached all 350 locks every time. A pre-drop descent can indicate a tuck. It does not uniquely identify one.

| Completed out of 499 | Survival | Finesse |
| --- | ---: | ---: |
| Dig 10, within 100 | 499 | 499 |
| Dig 16, within 100 | 499 | 499 |
| Survival, through 500 | 456 | 458 |
| Blind, through 500 | 425 | 414 |

The two Dig sets produced identical replay hashes on every pair. Blind completion changed by −2.20 percentage points with a seed-paired bootstrap interval of −5.41 to +1.00 points. The uncertainty includes zero. The experiment covers capped games and does not estimate indefinite survival.

The [compressed records](finesse.jsonl.gz) include input histograms, game and replay digests, and the independent lock counts. Run `node docs/validation/styles/finesse.cjs` to check them. Each of the 1,558,433 placements in 5,630 games went through the real host and a second grid implementation. An interrupted collection was resumed on the frozen candidate. To generate new results, run these commands from `tetris`.

```sh
node bench/play.cjs --mode zen --profile Finesse --quality strong --previews 5 \
  --seed 344501 --games 499 --limit 350 > /tmp/finesse.jsonl
node --require ./test/register.cjs --test test/finesse.test.cjs
```
