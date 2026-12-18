# How we tested Z-Spin

**Four players lost on piece 55. Only one could still be saved on that move.** Try it first in **Replays → Play against a ghost → Blind · The last drop → Outlast the ghost → Play piece 55**. Then see the [179 landings we checked](survival/cup/README.md).

The [original investigation](../research/README.md) covers the old game. This directory covers the rebuild. The [journal](../engineering-journal.md) follows the work in order, including failed experiments and restarts. For play, start with the [controls](../../README.md) and [styles](../../tetris/STRATEGIES.md).

For the final build, see [the browser tests, downloads and live timings](release/README.md). The [roadmap review](release/progress.md) points to the changes and [reproduction notes](release/agreement/README.md) for the stored players.

## Thirteen positions worth replaying

[Jump straight to a recording](guide/moments/README.md) in a new game window.

| Question | Where to play | What we checked |
|---|---|---|
| Can a J fit at the top and still lose? | Replays → Two ways to play → Blind · No way down | [Try both boards after six rows rise](guide/spawn/entry/README.md). |
| Does a full-height stack mean game over? | Replays → Two ways to play → Torrent · Four doors | [Choose each possible piece on 72](guide/spawn/README.md) and move the ceiling. |
| Can the same queue have two different answers? | Modes → Last chance → Puzzles 13–16 | [A single surviving move on each board](rescue/only/README.md). The first two come from the same wave. |
| Can the score change if the landing stays the same? | Replays → Two ways to play → Board lab · Same four cells | [An extra 100 points](arena/retained/cells/README.md) |
| Can you save piece 55 without clearing a line? | Replays → Two ways to play → Blind · Two ways out | [Both answers](survival/cup/exits/README.md) leave one row to spare. [Try a six-row wave](survival/cup/waves/README.md) or [follow the losing move through the search](guide/decision/README.md). |
| Can a single swap change an ending? | Replays → Two ways to play → Survival · Hold on 42 | [The two players share 41 moves](survival/README.md). One lives 22 pieces longer. |
| Does staying inside the field guarantee a move? | Replays → Try a highlight → Blind · One in 70 | After six rows arrive, [24 landings fit but block the next piece](field/path/aftermath/README.md). |
| Is the lower stack safer? | Replays → Two ways to play → Blind · Turn on 94 | [Both T pieces clear one line](field/path/README.md). One route leaves a double available eight moves later. |
| Spend the T now? | Replays → Two ways to play → 40 lines · Save the T? | [Every hidden order](styles/specialists/sprint/lesson/README.md) after the same 92 pieces, followed by a finish you can try. |
| Can the L fit under that ledge? | Dig 16 → Seed 42 → Hint → Move analysis → Piece 5 | [Replay the commands](guide/README.md) and inspect the field after the clear. |
| What makes it a Z-spin? | Modes → Spin lab → Z-spin triple | [The final rotation, four blocked directions and actual cleared rows](styles/twist/README.md) matter. |
| What can go wrong 614,696 pieces in? | [One-drop drill](endurance/million/drills/flood-614696-from-614696.zspin) → Open replay file → Play from here | [21 of 51 choices lose to the next wave](endurance/million/README.md). There are seven more drills and a full recording. |
| What happened after a million? | [Play eight more pieces](release/clocked/after.zspin) → Play from here | [The browser run](release/clocked/README.md) lasted nine hours. The next wave takes seconds. |

## Read the results

A **lock** is a piece placed on the board. A preview is one upcoming piece, beyond the one in play. The player also knows hold, previous draws, its own field and any warnings the mode displays. In a live game, an early answer can reach the board before a more expensive search has finished.

For solo comparisons we give both players the same seeds. A piece limit stops the test even if a run is still alive. A capped average depends on that limit. A game can die on the final piece and still contribute the maximum length. The shortest-quarter average describes the unlucky runs for each player separately. Differences and their confidence intervals use matched deals.

For a duel, a win is one point and a draw is half a point unless a study says otherwise. Swapping seats can change both the timing and who gets which garbage. Count a pair as a unit when estimating uncertainty. An invalid move, a crash and a legal top-out answer different questions.

### Survival and search

| Study | What changed or failed |
|---|---|
| [Move the finish line](release/targets/README.md) | Compare the same 192 games at any target. Find the six Climb deals that only the early player survived through piece 200. |
| [Time Machine](history/generations/README.md) | Play any two of nine generations and two Classic styles on the same deals. How did 97 finishes become 145? Where did the first search still win? |
| [The original five players](survival/classic/README.md) | Compare nine schedules on 11,520 games, including missed digs and the one loss to Cheese in Blind. |
| [The first disagreement](survival/classic/longer/forks/README.md) | [Move the next wave](survival/classic/longer/forks/the-next-wave.html). Can you find a pair of moves that trade places if you change only what the player can't see? |
| [Four pieces at the door](rescue/wave/bag/README.md) and [the playable lesson](guide/spawn/README.md) | Every follow-up to a single loses. Can you fit four possible spawns with zero rows free? |
| [Three pieces until the rise](rescue/wave/README.md) | Quick lost on 168. Find the three moves that leave one row to spare. |
| [How far to look](survival/horizon/README.md) | Keep five previews, the cost function and the width fixed. Play out one to six moves and repeat the comparison with and without a wave warning. |
| [Gaps](field/README.md) and [covered holes](field/access/README.md) | Estimate the work to expose the next garbage gaps. A sideways opening can make a cavity cheap to reach. |
| [Legal tucks](interior/README.md) and [faster movement masks](interior/masks/README.md) | Generate sideways landings on future pieces. Check them against the full movement graph. |
| [Risk on the way to a good board](field/path/README.md) | Charge a fraction of the earlier boards' cost. Keep both the gains and a 5,000-to-102 regression. |
| [Longer games with visible waves](field/path/visible/README.md) | More runs reached 4,200 in Torrent. One fell to 229. See why neither preset changed. |
| [When will the stack rise?](short/quick/clock/README.md) | In 568 games the next piece fit but could never land in view. [Turn back a piece](short/quick/clock/hidden/cases/count-4-2904010.zspin). Timing helped, below the target for changing Quick. |
| [The twelfth board](short/quick/eleven/README.md) | Three previews. Keeping eleven boards between layers paid for another draw. [Only one of 26 moves saves the S](short/quick/eleven/examples/blind-3-2871321-stock.zspin). |
| [Two previews or four?](short/quick/middle/README.md) | Burst 2862421. Two players lose on 76. Their other runs make it to 750. [Try the T-spin](short/quick/middle/examples-2/burst-2-2862421-prices.zspin) with four rows coming. |
| [Quick with five previews](short/quick/full/README.md) | In Flood, 37 runs reached 1,000 pieces before the change and 406 afterward, out of 512 paired deals. [Find the 11 outs on 106](short/quick/full/examples/blind-5-2851101-all.zspin). |
| [Quick with a short queue](short/quick/README.md) | With the entire preview hidden, mean survival rose from 77 to 121 placements across four schedules. [Play a winning change](short/quick/examples/blind-0-2820263-draw.zspin) and [a losing one](short/quick/examples/blind-2-2822245-draw.zspin). |
| [No previews](short/README.md) and [the next held piece](short/reserve/README.md) | Use publicly known bag contents to compare hypothetical draws. |
| [A seventh piece by elimination](short/known/README.md) and the [independent repeat](short/known/modern/README.md) | A higher average hid a loss in Blind with one preview. See why the search stayed the same. |
| [Time since the last rise](field/path/timing/README.md) and [three or four previews](field/path/width/README.md) | Spend the remaining search budget on the visible queue where tests support it. |
| [Strong](field/path/aftermath/README.md) and [Max](field/path/max/README.md) in Blind | After a rise, a player can survive the next spawn and still be in trouble. Compare the shortest quarter as well as the average. |
| [Beyond the queue](frontier/README.md), [continuations](continuations/README.md), [the network trial](continuations/learned/README.md), [Max](max/README.md) and [how many samples](max/samples/README.md) | More work sometimes helps. Repeating the same change on new deals also overturned early gains. |
| [Dig](dig/README.md) and [the last gray row](dig/forecast/README.md) | Stop the search when the goal is reached. Measure pieces to finish and count failures. |
| [First warning](rescue/README.md), [another try](rescue/retry/README.md) and [short previews](rescue/short/README.md) | Check room for the next spawn and look back for an escape. A bounded search can miss a save. |

### Playing differently

[Compare any two styles](styles/lab/README.md) on a seed of your own, then take over either board. Run it offline with **Replays → Two ways to play → Compare styles**.

* [Style under pressure](styles/README.md) checks well use and recovery. [Spin](styles/spin/README.md) and [Twist](styles/twist/README.md) check different landings. [Finesse](styles/finesse.md) counts actual commands.
* [All clear](clear/README.md), [Combo and Sprint](styles/specialists/README.md) and [the last 13 pieces](styles/specialists/sprint/late/README.md) measure empty boards, streaks and finish length. The [Sprint speed study](styles/specialists/sprint/performance/README.md) times the same moves and repeats them under a browser clock.
* [An I seals a four-cell pocket](styles/specialists/sprint/entry/README.md). The old estimate counted 27 winning orders. The player could finish in 100 on none of them. Try the last eight moves of both games.
* [Versus](versus/README.md), [public and hidden meters](versus/later/README.md) and [real-time attacks](duel/README.md) separate attack output from winning. The [public Duel study](duel/public/README.md) tests whether a forecast of the other side’s next attack actually wins games.
* [Rewind to any piece in Survival](survival/cup/landings/README.md) and check every reachable landing against the actual wave. The live planner cannot use this hindsight.
* [Two games each against Cold Clear and Cold Clear 2](arena/retained/examples/README.md) let you switch between a game and its return leg, then play out the position against a local opponent.
* [Turn off the combo bonus](arena/retained/bonus/README.md) for both players. A single change reversed the results against both versions of Cold Clear. [Teach Z-Spin the new rule](arena/retained/response/README.md) and watch it recover on fresh deals.
* [Away games](otto/learning/README.md) lets you switch between two Z-Spin visitors on Otto’s field. See the same opening win and lose, then inspect the [learned estimates](otto/learning/HOW.md) behind 21 more wins and 42 more losses.
* [Clock calibration](arena/README.md), [an independent referee](arena/independent/README.md), [the high-stack rematch](arena/independent/high/README.md), [Otto](otto/README.md) and [the return match](otto/strata/README.md) test what transfers across programs. Different spawn, attack and time rules limit comparisons.

### Can somebody actually play it?

* [Reproduce one decision](diagnostics/README.md) from a copied position. [Worker timing](latency/README.md), [faster scoring](latency/packed/README.md), [Max delivery](max/delivery/README.md) and [30 pieces per second](field/path/width/live/README.md) distinguish engine time from what reaches the display.
* [Tap and repeat](endurance/controls/README.md), [race your recording](ghosts/README.md), [race the last seven pieces](ghosts/split/README.md) and [long sessions](endurance/README.md) cover interruptions, retries, controls and storage. [A million pieces](endurance/million/README.md) tests one regular schedule and the replay format. [The live run](release/clocked/README.md) checks the same deal at 30 pieces per second.
* The [historical versions](history/README.md) preserve the exact players for earlier studies. A version name in one report describes that experiment. For current commands, start with the [build instructions](../../README.md#build-from-source).
