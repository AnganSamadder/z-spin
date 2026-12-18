# The clock you can keep in your head

**Counting quiet pieces helped. It didn't help enough to change Quick.** Across 8,192 paired Blind games, a player that counted how long it had been since the last rise survived 22 pieces longer on average. The increase was 2.28%. I set the target at 5% [before running the comparison](PLAN.md). The current Quick preset stays as it is.

Try the [49-piece loss](examples/blind-2-2905247-stock.zspin) with two previews. The first 48 moves are identical in [the game with the counter](examples/blind-2-2905247-count.zspin). The Z can slide one place right, or go to the wall and turn. Move once and the T can't enter when six rows rise. Turn at the wall and one row clears. That game reaches 1,600.

The player knew neither the size nor the date of the rise. Five pieces had gone by quietly. Out of the ten equally likely dates left, **today was one**. Reverse the lesson on [2904437](examples/blind-2-2904437-count.zspin). Count diverged on 77 with a T-spin single, then lost on 80. Only one of 44 landings saves the S on that last move. [Stock](examples/blind-2-2904437-stock.zspin) kept going. These are the largest swings at two previews, chosen after seeing the games.

## Knowing when to worry

I wanted to distinguish two reasons a player might live longer. Perhaps the engine could use a little more caution near the ceiling. Or perhaps it could use the **timing** of that caution.

* **Stock** plays like v133fast.
* **Flat** adds a price for each of the seven possible rises that would put a projected field over the top or in the next known piece's way. It uses the average likelihood of a rise if you arrived at a random time. The first five future dates each get a one-in-ten chance of being the first rise. The sixth gets one in eleven.
* **Count** prices the same dangers but keeps track of how many placements have passed since the previous rise. Through the first four placements the chance of an immediate rise is zero. After fourteen quiet placements the next one is certain. For each step it uses the probability that the first rise will happen on that step.

All three keep the same beam, forecast, visible queue, prices for covered holes and value of the held piece. There's no access to the actual future wave, its gaps or the remaining piece order.

## What the games say

Each player got the same 2,048 new deals in each row. Games that reached 1,600 placements count as 1,600. A losing placement counts. The last column counts games where Count lost sooner than Stock.

| Previews | Stock | Flat | Count | Shorter |
|---|---:|---:|---:|---:|
| Two | 703.9 | 694.1 | 712.1 | 573 |
| Three | 928.4 | 941.7 | 950.9 | 498 |
| Four | 1,097.0 | 1,105.0 | 1,133.1 | 350 |
| Five | 1,130.1 | 1,142.7 | 1,151.1 | 381 |
| Mean length | 964.9 | 970.9 | 986.8 | |
| Mean of each row's shortest quarter | 245.8 | 253.3 | 262.0 | |
| Reached the cap | 2,707 | 2,758 | 2,854 | |
| Planner µs per decision | 86.8 | 87.1 | 87.3 | |

Count gained **21.95** pieces over Stock, with a 97.5% paired interval of 11.93 to 31.91. Against Flat it gained **15.93** pieces, interval 5.13 to 26.81. Timing made a detectable contribution. The 24,000 bootstrap draws resample entire deals, retaining all four preview lengths as a group. Individual rows are descriptive. CPU rose 0.62% against Stock. The [complete results](results/main-summary.json) show every decision criterion.

Across all three players the independent grid checked **23,941,558 placements**. No plan was interrupted or substituted. This used fixed work with no wall clock. The pre-test found a mistake in [the original instrument](first-smoke/game.cjs). It converted only the outgoing request, so the host expected the old format back. I made the host ask for the new format itself, repeated the smoke test and froze the revised code before opening the main deals. A separate Rust check enumerated [7,064,064 clock, step, board and spawn combinations](rust.log).

I then ran all 8,192 Stock games with the original, unmodified v133fast binary. Their requests and responses matched all 7,904,134 recorded decisions. [Rebuild the study](REPLAY.md) or inspect [the biggest changes](examples/examples.json).

## The J that fit but couldn't land

One result sent me back to the recordings. Count lost 242 games with a piece locked above the ceiling, twice Stock's 121. Did it miss a move?

I replayed every one of the **568 games** that ended this way across all three players. I enumerated the final piece and the one before it, including Hold, and compared each reachable landing with a second search over a plain grid. A landing here means a distinct combination of the four occupied cells and whether the player swapped. A shorter or different input sequence that reaches the same cells counts once. The question is survival in the recording, so the check uses the actual future rise and draw.

| Player | Endings | Final landings considered | Could lock in view | Could save both turns by changing the earlier move |
|---|---:|---:|---:|---:|
| Stock | 121 | 4,088 | 0 | 9 |
| Count | 242 | 8,232 | 0 | 9 |
| Flat | 205 | 7,238 | 0 | 12 |

All **19,558** final placements put at least one cell above the line. Removing the last rise wouldn't help. A hidden lock ends the game before the rise can happen. Going back one piece gave 30 of those runs a way through both turns. Some histories repeat across players. The 30 counts runs, including repeats.

Of Count's 242 such games, Stock ended earlier on 123 and later on 89. The other 30 tied in length. A player that dodges an immediate overflow can still end up trapped. Counting just one cause of death can't tell you who survives longer.

**Try [2904010 before 337](hidden/cases/count-4-2904010.zspin).** T is up. Z is in reserve. Six rows rise on 337. There are only two ways to leave space for the J. Both clear a single. On the original board the J enters, but all 51 placements of J or Z lock too high. Try turning the T counterclockwise before sliding right. Now one landing works on the next piece.

On [Stock 2904172](hidden/cases/stock-5-2904172.zspin) try changing move 1,144. Four placements leave room for Z after six new rows. Only one gives you a way through 1,145. Other cases need a longer rewind, including [Stock 2904015](hidden/cases/stock-3-2904015.zspin), [Count on a different preview length](hidden/cases/count-5-2904015.zspin) and [Flat 2904009](hidden/cases/flat-4-2904009.zspin).

This follow-up used the completed games. It cannot change the original selection. [Questions](hidden/PLAN.md) · [Every measured ending](hidden/decisions.jsonl) · [Summary and selected cases](hidden/diagnosis.json).
