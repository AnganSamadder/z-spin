# Repeat the visible-wave study

The [decision rule](PLAN.md) predates the validation deals. [CLOCK.md](CLOCK.md) sets a separate test for any version that earns a browser trial. These two experiments use different amounts of time on purpose. The first asks which moves are good. The second asks if the worker can deliver them before the player has to act.

## Check the original results

Use Python 3.12 or later with assertions enabled. In this directory run the following command. It reads the compressed results, checks every configuration, repeats the choice on the development seeds and regenerates each percentile interval. It also looks for the [80 hashes](before-pause.sha256) in the *expanded* Torrent streams. The old paths are names for individual games. It needs no original checkpoint directory.

```sh
python3 -B audit.py
```

The first two short checks, `smoke` and `wide`, are included as controls in [audit.json](audit.json). Their 72-piece games do not contribute to the study totals. The first Strong comparison and the repeat are separate decisions under the plan. We do not pool them to turn an inconclusive result into a positive one.

The [game runner](games.cjs) checks the seed's wave schedule against an independent generator. It verifies the visible queue length, option flags, search width and depth. It calls the unmodified WebAssembly with a copy of the packed input, changing only element 13, the index of the evaluator. A second grid in [the host tests](../../../../../tetris/test/oracle/reference.cjs) checks movement, cleared rows, spin, perfect clear and score. The runner refuses an interrupted plan, a substitute target or a missing lock. Each game's row includes the ending, input count, work counters and a digest over the play. `perLockUs` is thread CPU inside the WebAssembly call per placement. `allUs` includes verification. Neither measures the time a player waits in a browser.

## Replay the extremes

Use [v121sprint from the historical builds](../../../history/README.md) with Node 24.19.0 and its installed JavaScript dependencies. Set `REF` to that version's absolute directory. Set `OUT` to a new directory on a disk with room for your results. In a shell starting in this directory run these commands.

```sh
study="$PWD"
mkdir -p "$OUT"
python3 -B audit.py --reference "$REF"
cd "$REF"
sha256sum --check --quiet signatures
cd tetris
for phase in validation repeat torrent; do
  node "$study/forks.cjs" "$study/results" "$phase" "$OUT/examples/$phase"
  diff -r "$study/examples/$phase" "$OUT/examples/$phase"
done
```

[The example runner](forks.cjs) picks the largest individual gain and loss from each completed comparison. It plays each game again, checks its digest and creates a recording. Its last-choice check enumerates distinct landings by hold and occupied cells. A different sequence that leads to the same four cells can still change scoring. The count here describes survival. The check for a choice among the seven preceding pieces describes immediate escapes. It cannot prove the latest possible turn on which to save a longer game.

## Generate new game records

From the same reference `tetris` directory run each phase in order. The last argument of [study.py](study.py) sets the worker count. Use one on a memory-constrained machine. Leaving it out recomputes a summary from existing files. The runs here used at most three workers after the pause. Each process handles a few consecutive pairs. It alternates who plays first and resets the cache for each game. Leave the version and output directory unchanged if a job stops.

```sh
for phase in smoke wide development validation repeat torrent; do
  python3 -Bu "$study/study.py" "$phase" "$OUT/results" 1
done
python3 -B "$study/audit.py" --reference "$REF" --other "$OUT/results"
(cd "$REF" && sha256sum --check --quiet signatures)
```

The comparison excludes the four clock fields. On different hardware the CPU condition in development could affect advancement. Check the actual chosen name before comparing the later stages. Each point estimate counts placements up to a fixed limit. Two games at the limit can have very different prospects on the next piece. A failure on the last piece contributes the full length but no successful finish. Each bootstrap draw samples complete pairs. The shortest quarter is sorted and recomputed separately for each player in each draw.


The [original clock plan](clock-original.txt) is preserved with its initial checksum. The linked edition fixes the relative path to the previous timing study. All settings and criteria are unchanged.
