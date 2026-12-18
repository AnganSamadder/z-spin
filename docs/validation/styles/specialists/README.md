# A race and a streak

The first Sprint player used exactly 100 pieces in 235 of 256 forty-line races. [Later play](sprint/late/README.md) reached 9,804 of 10,000 on a larger sample. Four squares per piece and 400 squares to clear make that the lower bound. Combo put 35.41% of its Free play placements in streaks of eight or more consecutive clears. The trade-off comes early. Half of those games needed at least 25 placements to clear their first row.

## How to read the records

These are played games in the TypeScript host with the release WebAssembly module, five previews, Strong, the ordinary recovery rules and no wall-clock deadline. Each row includes a build hash, seed, outcome, command count and replay digest. The host reconstructed the games and checked event totals. The 2,656 games include 953,616 placements and 3,035,148 commands. The clocks in this set include contention with other experiments. Compare fixed work and outcomes here. Measure live pace separately.

| Player | Mean pieces to 40 | Perfect 100 | Mean commands |
| --- | ---: | ---: | ---: |
| Sprint | 100.098 | 235 | 240.98 |
| All clear | 101.676 | 143 | 311.51 |
| Finesse | 103.234 | 3 | 239.85 |
| Survival | 103.340 | 4 | 310.06 |

The paired Sprint saving against Survival was 3.242 pieces per game, with a 95% resampling interval of 3.008 to 3.484. Every race finished. A fixed pace makes the 100-piece lower bound a useful target for the engine. The time a person needs to press the keys is a different question.

| Mode over 400 pieces | Combo median best streak | Combo pieces in streaks of 8+ | Versus | Survival |
| --- | ---: | ---: | ---: | ---: |
| Free play | 16 | 35.41% | 0.17% | 0.00% |
| Pulse | 14 | 27.12% | 11.47% | 0.02% |
| Surge | 11 | 13.42% | 19.25% | 1.56% |

All 128 Combo games per mode reached 400. Versus reached the Surge cap in just 86. Streak shares include lost games through their actual last placement. The native study had also flagged Combo as a poor choice for duels. A steady stream of singles has very different consequences from a run of repeated doubles and quads.

## Recheck

Run `python3 styles.py` here. It reads the compressed rows, checks the verifier count and resamples matched seeds 10,000 times. The old module starts with `5256fa9f`. The next module starts with `ab70680e` and uses full T reachability for Combo. The paired difference in Free play long-streak share was +0.080 percentage points, with an interval of −0.673 to +0.498. We kept the common movement rule.

From `tetris/` with a built module, try these checks. Later builds can change the exact moves. Each call uses the release host to generate and reload the recording.

```sh
node ../docs/validation/styles/specialists/specialists.cjs Sprint sprint 296001 256 140
node ../docs/validation/styles/specialists/specialists.cjs Combo zen 294001 128 400
node ../docs/validation/styles/specialists/specialists.cjs Combo pulse 294201 128 400
node ../docs/validation/styles/specialists/specialists.cjs Combo surge 294401 128 400
```

Additional long runs used 24 seeds each starting at 295201 and 295401, in Free play and Pulse respectively, capped at 2,500. The old and new Combo players finished all of them. Two early Surge blocks were repeated after a hidden top-out exposed an error in the reporting script. The hidden lock ends play before the streak changes. Both seeds remain in the results.

See [the last eleven pieces](sprint/README.md) for a later Sprint improvement and its cost in a slowed browser.
