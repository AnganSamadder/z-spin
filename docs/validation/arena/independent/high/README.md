# Does checking one more spawn save a match?

**Keep the original adapter.** We escaped more early traps but won two fewer matches. On 256 new deals, the change in loss rate ranged from a plausible 10.35 percentage point improvement to a 1.76 point setback. The experiment missed both parts of the [decision rule](PLAN.md). I kept the implementation here for study.

## What went wrong

Start 21 rows high. The local engine can only rank this position after borrowing some headroom. The offline player already rechecks the landing on the unmodified board. A legal landing can still make the following placement a dead end.

Look at **1595201, sheet A, fourth move** in [eight actual decisions](positions.jsonl). The old answer is a J at (2, 22) in its south orientation. Four legal replies. All four leave the next spawn blocked. Use hold instead. A horizontal I at (5, 20) leaves 42 replies. Twenty-five of them have room for the following piece. This assumes no further rows arrive during those two moves. The match still belongs to the independent referee.

## New matches

Both versions played both seats at 21 rows on each seed. Each game stopped at 80 turns or on a referee decision. The external opponent used one thread, depth four and width twelve.

| Results in 512 games per player | Original | With the check |
|---|---:|---:|
| Wins | 250 | 248 |
| Losses | 208 | 186 |
| Reached the turn limit | 54 | 78 |
| Losses by turn 10 | 144 | 99 |
| Losses after turn 10 | 64 | 87 |
| Accepted placements | 13,260 | 16,903 |
| Rejected first choices | 0 | 0 |
| 95th percentile response on high boards | 27.70 ms | 30.62 ms |

The early improvement shrank by the end. On twenty of the previously lost games the newer player stayed alive to the limit. On 29 earlier wins it also reached that limit. We do not know how those unfinished matches would have ended.

Across all the matches, the change in loss rate was −4.30 percentage points, with a paired 95% interval of −10.35 to +1.76. The change in win rate was −0.39 points, with an interval of −6.45 to +5.86. Both intervals resample complete seed pairs. The opponent never made the first different move in a pair. At the end of the comparison the players had made identical choices throughout 167 pairs of games.

The referee and offline reviewers agreed on all 30,163 accepted moves. The independent movement check considered 1,328,565 legal positions across those turns. Every one of the 64,989 proposed moves, including backups, had a route. The slowest response was 39.05 ms. The opponent sometimes stopped before the requested depth. These are results for this external ruleset, starting position and clock.

[All paired games](high/games.csv) · [Statistics and latency](high/results.json) · [Original losses](high/base-losses.csv) · [New losses](high/candidate-losses.csv)

## Selection

I tested on 32 earlier deals, with two seats per deal. A win counts one point and reaching the turn limit counts half. Only these development games affected selection. The earlier 16 deals show real positions, including the trap above. [Decision rule](PLAN.md) · [full results](development.log) · [code for each idea](variants)

| Player, 64 games each | Wins | Limits | Losses | Points |
|---|---:|---:|---:|---:|
| Original adapter | 32 | 7 | 25 | 35.5 |
| Five-move search | 26 | 10 | 28 | 31 |
| Four-move digging search | 20 | 13 | 31 | 26.5 |
| Prefer immediate clears and spare height | 29 | 3 | 32 | 30.5 |
| Use Survival when very high | 29 | 10 | 25 | 34 |
| Check two locks on the real field | 35 | 8 | 21 | 39 |
| Start that check one row sooner | 35 | 8 | 21 | 39 |
| Check three locks | 37 | 8 | 19 | 41 |
| Check two and consider a safe clear | 39 | 6 | 19 | 42 |

I selected the last player. On stacks reaching above the visible rows it keeps any ranked move that can survive the next two locks and spawn. If none qualifies it looks through all legal first moves. Among qualifying ranked moves it can bring a clear forward to extend a combo or protect a fragile spawn. If it finds no such continuation, it keeps the original ranking. It needs at most the active piece, three visible previews and the hold slot for this check. The underlying search can use the rest of the permitted previews.

The extra check is off when the caller sets a positive time budget, requests one move of depth or offers fewer than three previews. The experiment uses the [external referee settings](../README.md). Z-Spin's own rules and the default offline adapter never run it.

## Same positions

[32 illustration games](buffer-same.json) and [64 development games](dev-same.json) contained 2,696 decisions. I recovered the previous player's complete response at each point and compared the candidate on the same observation. It changed the top choice 88 times. Fourteen times it restored a way to survive two locks and the next spawn. It never removed that possibility on these boards. Other changes mostly affect when to clear.

I also altered hidden pieces and the mask describing the unseen bag. The ordered suggestions stayed identical across 2,805 comparisons with zero to four previews. The [script](tools/agree.cjs) checks the live field, hold, queue, bag and chains after each request. A separate command-line test turns invisible previews into getters that throw on read. [Player tests](fixtures.log) · [recorded patch](guard.patch)

## Does it help on another board?

In 672 additional games, the referee accepted the first suggestion on all 30,554 placements. The checker found a legal route for all 69,016 suggestions including backups. No response took over 100 ms. Each column gives wins, losses and games stopped at the limit.

| Starting position | Games per player | Original | With the check |
|---|---:|---:|---:|
| 21 rows, the original examples | 32 | 11 / 18 / 3 | 16 / 14 / 2 |
| 20 rows | 128 | 58 / 57 / 13 | 59 / 57 / 12 |
| 19 rows | 64 | 25 / 34 / 5 | 27 / 30 / 7 |
| 12 rows, four more every six turns starting on ten | 64 | 55 / 9 / 0 | 55 / 9 / 0 |
| 21 rows, deeper opponent | 32 | 5 / 17 / 10 | 4 / 18 / 10 |
| Empty, deeper opponent | 16 | 11 / 3 / 2 | 11 / 2 / 3 |

The clearest result came against the deeper opponent. Early losses dropped from 16 to six on high boards. The eventual count went from 17 to 18. The extra turns rarely produced a win. On the empty field, six pairs first diverged on an opponent decision. Only one pair first diverged on a Z-Spin move. These small samples are diagnostic. None entered the primary decision.

[Individual games](transfer/games.csv) · [Timing and checks](transfer/results.json) · [Rebuild both players](reproduce.sh)

## Playing again

[Reproduction guide](REPRODUCE.md) · [Research log](JOURNAL.md) · [Independent count check](flip.json) · [Checksums](SHA256SUMS)
