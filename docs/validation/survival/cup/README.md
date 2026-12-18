# Four players lost on piece 55

All four players lost on the same wave in Blind on deal 1276136. The first three had already run out of moves. Survival still had fifteen ways out.

In Z-Spin, choose **Replays**, open **Blind · The last drop** and choose **Outlast the ghost → Play piece 55**. Try to survive the next rise. This is the original recording. The player takes over just before the mistake. The race uses the same bag and gaps, with records disabled. On other survival recordings you can pick a turn first or start from the beginning.

<details>
<summary>One way out, plus the other three games</summary>

Soft drop, turn clockwise and hard drop. With the default keys, press ↓, X, then ↑. The earlier field had six rows of space. The changed placement left eight. Seven gray rows rose.

There is also a way out that clears **no lines**. [Watch the two escapes](exits/README.md) and try either against this same ghost.

| Player | Distinct landings on 55 | Safe landings | First change in one successful replay |
|---|---:|---:|---|
| Survival | 26 | 15 | 55 · Soft drop, clockwise, drop |
| Versus | 51 | 0 | 51 · Right wall, soft drop, clockwise, drop |
| Original Cold Clear | 51 | 0 | 53 · Hold, drop |
| Cold Clear 2 | 51 | 0 | 43 · Left, counterclockwise, drop |

[The checker](last-drop.cjs) played all 179 landings. Each [replacement line](last-drop.jsonl) reached piece 63. Those are examples. The coach does not prove the latest possible save. The original search could not see the wave. The coach checks possible lines by playing the recorded game and can tell which ones survived.

</details>

To explore this position, open **Replays → Try a highlight → Blind · All 26 landings** or start the game with `#all-landings`. The [landing study](landings/README.md) checks all four boards again with a second traversal and lets you play the alternatives.

## What the survival objective bought

In **4,992 games** the referee checked **617,662 locks** and **2,047,797 inputs**. The two local players used the same v77c binary. Survival tries to stay alive and uncover gaps. Versus (Tempo) builds attacks. The external players got a public board, queue and updates. Their protocol cannot tell them to finish a dig quickly or to expect a hidden wave. These are tests of the local solo goals. For direct fights, see [the arena](../../arena/README.md).

Each cell is mean pieces per game. Higher is better in Blind, up to 800. Lower is better in Dig. Legal failures cost 100 and 128 respectively. The table omits invalid suggestions. The [full report](report.json) includes the shortest quarter, times, outcomes, confidence intervals and bounds that assign each invalid either extreme.

| Deals | Player | Blind | Reached 800 | Dig 10 | Dig 16 |
|---|---|---:|---:|---:|---:|
| 256 | Survival | 735.84 | 213 | 15.82 | 26.63 |
| | Versus | 157.80 | 0 | 33.99 | 47.88 |
| | Cold Clear | 121.91 | 0 | 43.86 | 61.11 |
| | Cold Clear 2 | 99.93 | 0 | 47.31 | 64.54 |
| 128 new | Survival | 728.76 | 103 | 15.41 | 26.17 |
| | Versus | 167.23 | 0 | 32.20 | 47.93 |
| | Cold Clear | 129.79 | 0 | 43.91 | 62.16 |
| | Cold Clear 2 | 103.48 | 0 | 48.83 | 65.59 |
| 32 new | Survival | 684.72 | 25 | 15.91 | 26.94 |
| | Versus | 179.09 | 0 | 32.56 | 47.41 |
| | Lemon Tea 2 | 315.19 | 4 | 32.12 | 46.84 |
| | Sold Slear | 314.47 | 3 | 37.38 | 51.35 |

On the first 256 deals the paired Blind lead over Versus was 578 pieces (95% bootstrap interval 555–601). The shortest quarter averaged 543 for Survival and 61 for Versus. Survival finished all 832 digs. Faster individual players still beat it on some deals. See Dig 10 on 1276222 and Dig 16 on 1276163.

The clocks were different. In the first Blind group Survival and Versus used 1.23 and 1.56 ms of thread CPU per decision. Cold Clear and Cold Clear 2 used 4.33 and 4.23 ms of process CPU. In the separate sample Lemon used 52.20 ms and Sold used 84.34 ms. Local searches can stop between layers. The other players used the [recorded protocol settings](PLAN.md). Playback speed is synthetic.

### What went wrong

* Original Cold Clear returned no suggestion on Blind 1276175. Cold Clear 2 proposed a landing with no verified route on 1276222. The first sample has 255 complete pairs against each.
* Sold claimed two T-spins with no qualifying route on Blind 1278018 and 1278025. Its Dig 16 move on 1278005 also failed route verification. A referee with different movement or spin rules could accept them.
* Lemon closed its output on Blind 1278026. The [partial timing log](interruptions/lemon-1278026.wire.gz) survives. The fresh protocol retains replies only when the game finishes. Rerunning that block preserved the completed 1278025 row byte for byte. The rerun on 1278026 lasted 201 pieces. Counting that deal as missing instead and assigning it any lifetime from 0 to 800 leaves a mean lead of 350.81–375.81 pieces for Survival on those 32 deals.

## Reproduce

From the project root, Python 3.11+ can check the three compressed tables without launching an opponent. The sample audit uses the TypeScript host. The original tournament used Node 24.19.0 on Linux. The final command also writes four originals and four playable saves into a **new** directory.

```bash
d="$PWD/docs/validation/survival/cup"
python3 "$d/report.py" | cmp - "$d/report.json"
cd tetris
for group in first repeat long; do node "$d/audit.cjs" "" "$group"; done
node "$d/last-drop.cjs" "$(mktemp -d)" | cmp - "$d/last-drop.jsonl"
```

There are 54 complete sample files in [examples](examples), including all five disputes. To verify every game, unpack the local archive `dist/evidence/solo-recordings.tar.gz` (SHA-256 `7c3f3944a28710eb91bbb133b1d4aab70b35a3359a17b2fbf7f1dcc91e12df94`) and replace the empty argument with its directory. The audit replays the accepted inputs and checks each stored suggestion. It needs neither a new search nor an internet connection. Results from the native players depend on timing.

For a new study, use [the v77c reconstruction](../../rescue/rebuild.sh), [native setup](../../../../tetris/bench/arena.md) and [settings](PLAN.md). Point `NATIVE_CC1`, `NATIVE_CC2` and `NATIVE_Lemon` to the three release executables. Set `ZSPIN_S2_SOURCE` and `ZSPIN_S2_WASM` for Sold. From v77c/tetris, run `taskset -c 17 bash "$d/series.sh" "$raw" first` and repeat for the other two groups. Use a fresh absolute directory for `raw`. Set `REPLAY_ONLY=1` to check the recorded rows against the accepted turns. Run `python3 "$d/report.py" --private "$raw"` to summarize. Use the original archives for the exact results.

[Rebuild v80p](rebuild.sh) from [v79w](../../rescue/retry/rebuild.sh) to repeat the ghost lesson with its original coach. The gameplay change is in [last-drop.patch](last-drop.patch).
