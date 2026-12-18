# A gap the engine can reach on piece two

**In Torrent, Max survived 2,000 pieces in 133 of 192 games. The previous version made it in 55.** A gap under a ledge used to look expensive because the search often couldn't see how to fill it later. Moving sideways under the ledge works. Sometimes the piece has to turn after it lands.

The next move already had an exact reachability test. I changed which *later* placements the Survival search considers. The [generator](../../../engine/src/planner/landings/footprints.rs) checks where each shape fits, starts with the unobstructed columns, then grows the reachable set under the roof. A turn counts only if that destination is the first successful kick. Two orientations covering the same four cells count once. The search falls back to the full movement graph when the starting area is crowded.

A footprint alone cannot prove a spin. This shortcut stays out of attack scoring, Dig finishes and positions with incoming Duel packets. The host still checks the actual inputs for every move it plays. The earlier [v29 study](v29-study.tar.gz) includes the proof, an independent differential test and examples. Across 1,064,009 distinct boards its occupied cells matched the full graph. It found 77,205 extra placements compared with the previous shortcuts.

## What changed in actual games

The two versions played the same seeds through the release WebAssembly and TypeScript rules, with deadlines off. All moves had to verify with the first proposed target. The caps count pieces, and a loss on the final piece still counts as a loss. Each interval comes from 10,000 paired resamples of the seeds. Reusing seeds across modes makes these related comparisons.

| Five previews | Before | With tucks | Mean gain in pieces, 95% interval | Reached the cap |
| --- | ---: | ---: | ---: | ---: |
| [Strong Torrent](inside45/torrent-tucks.summary.json) | 732.71 | 945.65 | +212.94 [143.45, 282.57] | 21 → 69 |
| [Strong Survival](inside45/burst-tucks.summary.json) | 1,378.01 | 1,369.25 | −8.76 [−44.94, 25.87] | 211 → 209 |
| [Strong Blind](inside45/blind-tucks.summary.json) | 1,221.84 | 1,257.48 | +35.64 [−18.17, 88.94] | 168 → 171 |
| [Strong Climb](inside45/climb-tucks.summary.json) | 201.83 | 202.91 | +1.09 [−0.38, 2.55] | 0 → 0 |
| [Max Torrent](inside45m/torrent-tucks.summary.json) | 1,306.32 | 1,744.60 | +438.29 [335.65, 540.28] | 55 → 133 |
| [Max Survival](inside45m/burst-tucks.summary.json) | 1,828.07 | 1,832.29 | +4.21 [−64.04, 70.60] | 156 → 160 |
| [Max Blind](inside45m/blind-tucks.summary.json) | 1,482.69 | 1,523.49 | +40.80 [−51.68, 132.03] | 101 → 108 |
| [Max Climb](inside45m/climb-tucks.summary.json) | 204.42 | 207.93 | +3.52 [1.97, 5.05] | 0 → 0 |

Strong used 256 seeds starting at 246101, with a cap of 1,500. Max used 192 starting at 246401, with a cap of 2,000. In Max Torrent the shortest quarter averaged 1,007 pieces, up from 501. Eleven seeds went from reaching the cap to losing. In the opposite direction, 89 seeds that used to lose survived. The pressure in Climb increases every 40 pieces and eventually reaches seven rows every eight pieces. The more useful comparison there is how far the player gets.

The [short-preview test](inside45short/inside45short.json) used 256 new seeds starting at 246601, capped at 1,200. Mean Survival changed by −13.8 pieces at zero previews and +24.55 at one. In Blind it changed by +5.56 and +16.98. All four intervals include zero.

## What happens if we play for longer?

On [768 more seeds](inside45long/inside45long.json) beginning at 247001, both Strong players saw five previews and had a 3,500-piece limit. The longer test found an improvement in Blind that the first sample couldn't resolve. Regular Survival was still close. The intervals describe each paired comparison separately.

| Mode | Mean before → after | Change, 95% interval | Shortest quarter before → after | Finished before → after |
| --- | ---: | ---: | ---: | ---: |
| [Torrent](inside45long/torrent-tucks.summary.json) | 766.38 → 1,150.02 | +383.65 [321.44, 445.29] | 305.32 → 372.19 | 1 → 16 |
| [Survival](inside45long/burst-tucks.summary.json) | 2,690.77 → 2,712.67 | +21.90 [−49.04, 92.26] | 925.60 → 948.39 | 431 → 445 |
| [Blind](inside45long/blind-tucks.summary.json) | 2,154.23 → 2,265.11 | +110.88 [21.00, 200.43] | 455.85 → 575.51 | 252 → 289 |

In Blind, 122 games that previously ended early reached 3,500 moves. Another 85 went the other way. In Torrent, even the stronger version lost 752 games before the limit. That left room to investigate what to leave in hold and which gaps really are expensive to cover.

## Reproduce the comparison

From `tetris`, recompute any row using the paired files. For example,

```sh
d=../docs/validation/interior
node bench/compare.cjs "$d/inside45m/torrent-standard.jsonl.gz" "$d/inside45m/torrent-tucks.jsonl.gz"
```

Each folder contains its arguments, paired records, and summaries. The historical [source archive](controls/v45i-source.tar.gz) includes the shared host and the engine with tucks. The [rebuild script](controls/rebuild.sh) reverses [the tuck change](controls/tucks.patch) for v44 and adds [the scoring optimization](controls/packed.patch) for v54i. It installs the pinned dependencies, builds each engine separately, and checks the [three WASM hashes](controls/wasm.sha256).

```sh
d=$(realpath ../docs/validation/interior)
work=$(mktemp -d)
bash "$d/controls/rebuild.sh" "$work/versions"
for v in v44 v45i v54i
do
  (cd "$work/versions/$v/tetris" && node bench/play.cjs --profile Survival --quality max \
    --mode torrent --previews 5 --seed 246401 --games 192 --limit 2000 > "$work/$v.jsonl")
done
node bench/compare.cjs "$work/v44.jsonl" "$work/v45i.jsonl"
```

## Cutting the cost of the extra moves

For the common case where six rows above the garbage fit into one 64-bit word, the [scorer](../../../engine/src/planner/scoring.rs) counts holes, roughness, cover and work above each incoming gap with bit operations. A clear, a high stack or a different set of weights can still use the general calculation. The [cache](../../../engine/src/planner/memo.rs) stores the same costs and spawn checks.

I repeated the earlier speed study after adding tucks. The integrated builds agreed on 40,108 ordered responses, 40,028 locks in 231 games, and the commands and public events. The harness also checked 9,000 generated observations, 7,716 compatibility calls and 8,373 simulated deadline boundaries. [Raw records and timing summary](packed/evidence/summary.json) include every profile and both directions of the comparison.

| Workload | Timed pairs | Total time saved | 95th percentile before → after |
| --- | ---: | ---: | ---: |
| Max | 9,052 | 28.0% | 23.07 → 16.28 ms |
| Strong | 5,792 | 26.3% | 3.73 → 2.65 ms |
| Short previews | 5,008 | 25.4% | 2.70 → 2.03 ms |
| Dig | 352 | 25.7% | 2.92 → 2.34 ms |
| Versus | 5,520 | 1.0% | 8.77 → 8.80 ms |

In Node 24.19 on the loaded desktop, all 36 timed Max passes improved. The builds alternated which went first, with one warmup pass followed by four timed passes. A busy host adds noise, especially on brief calls. Classic initially took 34% longer in aggregate across five games despite a slightly lower median. I repeated whole games in alternating order with six warmup passes, then measured thread CPU time for 28 passes. [That check](packed/evidence/smooth.jsonl) found a 2.8% saving on Classic. I draw no conclusion for Classic or Versus. Browser scheduling can still change decisions when a faster worker completes another layer.

```sh
node "$d/packed/report.cjs" --audit "$d/packed/evidence"
export BASE="$work/versions/v45i" PATCHED="$work/versions/v54i"
export RUN="$work/run" EVIDENCE="$work/evidence"
bash "$d/packed/run.sh"
```

The timed batch used Linux CPU 17. Set `SPEED_CPU` to select an available CPU. Use a fresh directory for each new pair of binaries.

