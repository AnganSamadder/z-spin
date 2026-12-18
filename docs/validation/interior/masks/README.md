# Faster future moves

The rules permit a piece to enter a space underneath a ledge. A straight drop can miss that space. Z-Spin's Survival search can look for these moves on future boards. The expensive part was rebuilding a list of legal heights for each position and rotation.

For one piece and column, imagine a vertical strip of lights. A lit position means the piece fits at that height. The new implementation starts with one strip per board column, shifts the four corresponding strips by the cell offsets and keeps heights where **all four** cells fit. It uses the same shape definitions as the rest of the game. It still checks kicks in order and retains all four pivot labels for I, S and Z. See the [source change](source/footprints.patch) and its single-blocker tests.

## Same decisions on the integrated game

The two WASM builds agreed on 13,007 verified locks over 62 games, including the order of the choices, search counters and recorded events. I also checked 4,096 synthetic positions, 3,072 calls through the older interfaces and 5,740 simulated deadlines. At 4,415 of those deadlines the planner actually ran out of time. Both builds stopped in the same place each time. This test controls the solver's clock. In live play the faster player may finish a deeper search.

| Survival | Matched timed decisions | Search CPU saved | Whole-game CPU saved | Whole-game elapsed time saved |
|---|---:|---:|---:|---:|
| Max | 19,276 | 7.71% [7.53, 7.89] | 7.40% [6.49, 8.24] | 7.55% [6.28, 8.77] |
| Strong | 18,948 | 6.85% [6.25, 7.46] | 5.76% [4.31, 7.04] | 6.47% [4.17, 8.97] |

Each quality ran on five games each of Torrent, Survival, Climb and Blind. One warmup preceded four passes per game. I reversed the order for each pass and alternated the order of the individual calls. All 40 games used less planner CPU. Two Strong games took longer end to end. The integrated WASM grew by 5,556 bytes.

The brackets show 95% bootstrap intervals for the measured savings. Each draw samples five whole seeds with replacement within each mode, keeping all repetitions and both sides together. That's a small test of fixed work in Node 24.19.0 on one CPU. It doesn't predict phone performance. The [initial v57g study](v57g-study.tar.gz) also counted the exact order of 108,567,621 placements using an instrumented engine. It predates the Spin lab changes.

## Reproduce

1. From this directory, run `python measure/report.py` to check the [archived records](measure/matched.jsonl.gz) and regenerate the table.
2. Run [the initial build script](../controls/rebuild.sh) with a new absolute directory as its argument. From that new directory run [the Dig build script](../../dig/forecast/source/rebuild.sh), then [this build script](source/rebuild.sh). Both later scripts expect to find their predecessors in the working directory. They check the WASM digests at the end.
3. In that directory point `measure` to the absolute path of [the measurement script](measure/check.cjs). Run the following two commands on a quiet machine. The first can take several minutes.

```sh
export BASE="$PWD/v66z" PATCHED="$PWD/v67f"
node "$measure" time --full > timing.jsonl
node "$measure" proof --full > proof.jsonl
cat timing.jsonl proof.jsonl | gzip -n9 > repeat.jsonl.gz
```

Pass `repeat.jsonl.gz` as an argument to [report.py](measure/report.py) for fresh timings. The source sequence also builds v68s, the separate experiment that changed how the planner values accessible holes. The timing comparison ends at v67f.

