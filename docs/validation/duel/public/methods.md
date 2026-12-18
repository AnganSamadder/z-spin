# Reproducing the public Duel experiment

Start with the archived `public83` snapshot in `dist/evidence/study-inputs.tar.zst`. Follow the setup in `docs/validation/history/README.md` and keep the exported path. Run from this study directory with Node 24.19.0. The only game code is the supplied public83 snapshot. Its manifest hash and engine hash are in the [log](notes.md). The original worktree commit predates those changes. Each run uses a fresh writable copy in the user's cache and the installed TypeScript dependencies through a symlink. After setup the scripts use the supplied engine binary. The shell functions run one batch at a time with up to two Node workers on cores 4 and 5 at nice 19. Adjust the core numbers if necessary. Keep the same cache path to resume after a restart.

```bash
export REF="$ZSPIN_INPUTS/public83"
export S="$HOME/.cache/zspin-public-duel-reproduction"
source scripts/start.sh
duel_pair scripts/collect.cjs
duel_node scripts/fit.cjs
duel_node scripts/calibrate.cjs
duel_node scripts/check.cjs
duel_pair scripts/schedule.cjs screen
duel_node scripts/report.cjs screen pack
duel_node scripts/report.cjs screen
```

Use a copy of this research folder for a fresh run. The pack step rewrites the result files, including machine-dependent timings. To verify existing match archives, source the helper and run the last command only, substituting the plan name. Each worker writes an atomic file per completed game in the cache. The schedule binds the config, scripts, fitted models and WASM to a SHA-256 digest. The report checks the ordered schedule and both seats, counters, caps, outcomes and conservation before recomputing the aggregate and intervals. Results report valid games only if all scheduled games finish. A missing proof, invalid command, incomplete pair or failed replay stops the run.

## What a seat can know

The line numbers below refer to the supplied snapshot.

| Input | Visible evidence | Restriction |
|---|---|---|
| Settled cells and gray count | GameRenderer.ts 81–85 draws both. Hud.ts 368 draws the rival. | Occupied or empty only, rows 20–39. Ignore active pieces, hold, color, ghosts, row 19 and every rival queue. |
| Ready rows | Hud.ts 139 and 506 | Current amount only. No gap or timing from a generator. |
| Cumulative sent and canceled | Hud.ts 141 and 507 | Difference their sum across completed exchanges to reconstruct the previous gross attack. Use the last four attacks, last attack size and locks since any attack. |
| Streak and difficult clears | Round.ts 214–245 and Pressure.ts 112–130 | Infer from consecutive public panels. A lock adds four cells. Each cleared line removes ten. A rise only happens on a miss. A drop in occupied count gives the exact line count on live turns. Estimate back-to-back credit from line count, inferred combo, emptiness and gross attack. A spin that empties the board can be ambiguous because perfect-clear attack replaces spin attack. |
| Geometry | The same twenty occupancy masks | Count holes, peak, non-gray material, accessible rows, a vertical well and potential T slots. Also count generic straight-drop clears over all seven shapes, unrelated to the rival's actual piece. These are possibilities, without a route or piece availability claim. |

Match.ts 54–58 gives the seats the same piece seed. A hold can advance one queue ahead of the other. Neither the rival's piece stream nor inferred piece identity enters this study. Each match gets a new reader. Both snapshots are made before either solve, only if both seats can act. Match.ts 135–155 waits for both locks, then exchanges outgoing attacks. The UI starts work for both seats after ticking both pilots in GameScene.ts 694–708. A request made while one seat is waiting must use the previous complete snapshot or fall back to ordinary Tempo.

## Fitting and scoring

The unit of separation is the entire game. Training and calibration each include both boards at each exchange. Six-game blocks vary the other seat and reverse sides every block. The fitting pool is Tempo, a width-32 variant, a variant without continuations and Spin. Calibration adds previously unseen Max and Combo. The model never receives names, seed, side or traces of commands. Each observation is made at the start of a lock. Labels are computed offline by differencing later cumulative counters in the same match. A terminal loss or simultaneous top-out ends future sends. Exclude the last two observations on each board of a capped draw to avoid treating administrative truncation as a miss.

A depth-six tree with at least 240 training observations per leaf predicts several conditional means. The small tree has depth four and omits the generic drop scan. The target vector contains a gross attack, a positive send, a send of at least three rows, the first such burst within two or three locks, and net sends at each of the next three locks clipped at six. The split objective is a fixed weighted sum of squared-error reductions in fit.cjs. The prior always predicts training means. Meter alone, meter with cadence and meter with geometry separate the feature groups.

For binary forecasts report Brier loss, the mean squared probability error. Calibration bins are fixed tenths with count, predicted rate and observed rate. ECE is the weighted mean absolute gap between the last two. Row forecasts use mean squared error. Pooled errors weight all observations equally. Seed gains average the loss reduction within each game first so long games do not control the interval.

## How forecasts affect play

Every call uses a normal Duel Match with the benchmark's 350-lock cap. On the last lock the cap prevents a further rise, as in Round.ts 252–255. A win earns one, a draw half and a loss zero. The candidate is Tempo Strong at width 48 with ordinary exact search, depth six subject to known pieces, forecast and continuations. Both seats use the same previews, zero wall deadline and no reuse. Each Match.act command passes the original proof. The first examples also round-trip through Replay.read.

The pressure rules use only the existing v5 post-lock entries in a search copy. The first forecast enters after the current attack and first rise have been resolved, as in engine/src/planner/mod.rs 488–499. Nothing guessed reaches the actual ready meter or proof. There is one solver call per player per turn. The existing packet mechanism was designed for known deliveries. Here it treats an estimate as certain and leaves unknown future holes out of the beam.

| Rule | Search change | Ablation |
|---|---|---|
| now | Round predicted net rows for the next send. | Training mean. |
| wave | Round cumulative expected sends for the next three locks, then difference. | Training means. |
| spike | For a burst probability of at least 0.30, reserve at least two rows after this lock. | The prior is below threshold, yielding the unchanged move. |
| guard | With own peak plus up to six ready rows at least 11, forecast the next two amounts with margins of burst probability and 0.25 rows. | Same own-board gate, constant prior. |
| finish | With opposing peak plus up to six ready rows at least 14, favor the highest immediate send among up to four returned actions, preserving ties. | Always apply the preference. This control changes how often the rule runs. |

For each seed and opponent, play both seats for each rule. Alternate arm and seat order. Compare the average of the two seats against the same seeds in each control. All intervals use the bundled bench/timed.cjs percentile bootstrap with 10,000 whole-seed resamples. A change interval resamples the within-seed difference. Search cost is main-thread CPU per decision, including public-panel and forecast work for enabled arms. The wall metric uses elapsed time around the same work. The proof, referee, replay and logging are outside it. CPU ratios across differing opponent budgets describe those particular matchups. The fair policy comparison is candidate versus control on the same schedule. These are local fixed-work measurements, without browser deadlines.

## Comparing work on identical positions

```bash
duel_node scripts/cost.cjs screen base now now-prior wave wave-prior guard guard-prior spike finish finish-prior
duel_node --max-old-space-size=128 scripts/cost.cjs features base now-small now-cadence now-board now-meter wave-small guard-small spike-small
```

Use 2010050 as warm-up and 2010051–2010070 as measurement games. Both seats execute the unmodified baseline. At each start, rotate the order of candidate calls, prove every route on the same observation and count exact command changes. Do not feed the baseline's action into a policy. Compare the reconstructed streak and difficult-clear flag with the measuring seat's own public observation. The feature-model timing includes its own panel scan. Report main-thread per-call CPU as a ratio of means, plus a separate interval for the equally weighted mean of game ratios. The wall and panel arrays are p50, p95 and p99 in microseconds. These measure a warm synchronous process and exclude Worker message transfer and rendering.

The second development round uses three forecast rules, their cheaper versions and their matching prior controls. It adds Spin to the opponent pool. The selection formula was recorded before either worker began.

```bash
duel_pair --max-old-space-size=128 scripts/schedule.cjs selection
duel_node scripts/report.cjs selection pack
duel_node scripts/report.cjs selection
duel_node scripts/select.cjs
```

## Frozen test and independent diagnostics

Use the [fixed schedules and decision](plans/freeze.md). Rerun against an empty cache for fresh timings, or omit the first two lines inside the loop to verify existing archives.

```bash
for plan in confirm transfer zero one features
do
  duel_pair --max-old-space-size=128 scripts/schedule.cjs "$plan"
  duel_node scripts/report.cjs "$plan" pack
  duel_node scripts/report.cjs "$plan"
done
duel_node --max-old-space-size=128 scripts/divergence.cjs confirm now-small base 512
```

The small tree's rounded one-lock output needs only ready rows, the inferred clear streak, counts of near-complete rows with uncovered gaps and a possible T double. It makes a positive estimate on about one starting position in four in the second development sample. The baseline uses no guessed rows and the prior always tries one. Both the current packet and the actual sequence of holes remain outside that estimate.

The additional [timing control](plans/freeze.md) uses already frozen outcomes against the same seed and seat. Its deterministic sequence depends only on lock index. It cannot duplicate the exact activation rate on each trajectory. Measured cost differences include effects of position and run time.

```bash
duel_node scripts/marginal.cjs fit
duel_pair --max-old-space-size=128 scripts/marginal.cjs run
duel_node scripts/marginal.cjs pack
duel_node scripts/marginal.cjs check
```

## Recovery after interruption

The T3 service restarted during confirmation. Before resuming, verify that prior workers are gone and run `duel_node scripts/audit.cjs confirm`. This checks the frozen code signature, seat and seed for every saved game, verifies command and attack accounting, and reports a SHA-256 of ordered filenames and contents. The collectors and match schedules skip any atomically completed game. A new audit after completion can verify a saved prefix by supplying its JSON file as the next argument. Archived games include run-specific timings, so the previous prefix digest applies only to the original run.

## Check the games at both pauses

Run `duel_node --max-old-space-size=248 scripts/boundary-check.cjs` with the original packed confirmation file. The checker takes the original row order within each partition. It checks each saved group of complete games against the SHA-256 of the original ordered filenames and file bytes. It checks the ordinary control twice on every seed, then takes the first and last games of each partition plus up to two on either side of each interruption. Both players choose from the same exchange boundary, with the right player going first for computation and input replay this time. The independent grid from the snapshot replays every input, lock, line, score and attack. The check also reopens the recording and compares the final state. A fresh timing run changes the file bytes, so keep the original archives in a separate copy if you use this check.

## Following a change in result

Only after the primary test did I look at how often a win became a draw, a loss became a win and so on. The [outcome table](results/outcomes.json) matches the seed and seat in ordinary play against that same seed and seat in the forecast trial. It includes descriptive 95% intervals using the same whole-seed resampling procedure. Each row of the time series counts wins, losses, draws already recorded and games still running by that exchange of the original trial. A new match with a shorter limit could change the last rise. These counts cannot reconstruct that match.

```bash
duel_node --max-old-space-size=250 scripts/outcomes.cjs > outcomes.json
cmp results/outcomes.json outcomes.json
```


## Recheck the saved records

For a shorter verification, extract [the extra study inputs](../../history/README.md) first. Set `REF` to the resulting `public83` directory. Set `ZSPIN_DEPS` to the absolute path of its dependencies. From this directory, choose a new folder on disk.

```sh
export REF="$ZSPIN_INPUTS/public83"
export ZSPIN_DEPS="$ZSPIN_INPUTS/deps/node_modules"
S="$HOME/.cache/zspin-public-check" bash verify.sh ../../../../dist/evidence/public-panels.tar.zst
```

The command uses [the recorded CPU affinity](scripts/start.sh) on this machine. If either CPU 4 or 5 is unavailable, adjust the pair in that shell file before running. The [verifier](verify.sh) extracts 1,200 training games, 600 calibration games and 1,024 records of the first change on a common prefix. It refits and recalibrates the predictor, checks [the five run signatures](scripts/frozen.cjs), rechecks selection, recomputes the reports on all seven schedules and the fixed packet schedule, replays the interruption cases, then recreates all 1,024 common-prefix records. It checks the resulting files against their archived hashes. This doesn't replay every full game. Use the full sequence above to do that.
