# Nine generations, the same deals

**On 192 new Blind deals, the current player reached 1,600 pieces 145 times. The earliest one reached it 97 times.** At the other end of the table the new player still lost one game on piece 40. You can play either side of every deal.

Open **Time-Machine.html** from the offline kit. There are four short examples under **How it works**. The white marker in the chart picks a deal. Cyan bars point up where A does better. Pink bars point down where B does better. Download a recording beside either name, open it in Z-Spin and take over. The [reproduction guide](REPLAY.md) explains how to restore all 8,448.

## Two endings worth playing

Our [plan](PLAN.md) specified the first Blind deal where the newer player reached the limit and the old one lost, then the first with the roles reversed. Both ended on a surprise rise of **six rows**.

1. **Deal 2830002, piece 561.** On move one [v2](examples/blind-2830002-v2.zspin) nudges L left. [v124story](examples/blind-2830002-v124story.zspin) holds for J and goes to the left wall. Hundreds of pieces later both see Z followed by T, I, L, S and J. Neither gets a warning. A moves Z left and has three free rows. B turns it left and has ten. Every one of A's 26 landings loses. All 34 on B survive. To try a rescue on A, rewind further.
2. **Deal 2830005, piece 857.** This time [v2](examples/blind-2830005-v2.zspin) holds for L on the opening move, and [v124story](examples/blind-2830005-v124story.zspin) plays Z. On 857 both have S with O next. A turns at the right wall, clears two lines and has ten rows free. B drops straight down and has exactly six. The stack stays inside, but the S now occupies **both entry cells of the O** in columns 5 and 6. B had 13 ways out in 51 landings. Eight use Hold and none clears a line. Open B and press **J**, enter **857**, then choose **Compare landings**.

The [two fields](examples/examples.json) include the visible queue, held piece and row masks at each loss. We checked each position with [the game's landing tool and an independent grid search](endings.cjs). [Change the wave by one row](endings.json) and the newer player's second board goes from 31 exits at five rows to 13 at six and none at seven. The first disagreement shows how soon the players' histories separate. It takes [another experiment](../../survival/classic/longer/forks/README.md) to estimate what a particular decision was worth.

## How far did it get?

Each row uses **192 deals per mode**, the same five previews, original Strong settings and no search deadline. Defensive and Cheese are two controls from the repaired Classic player. The [builds](../README.md) are research snapshots. Each plays by the same v124story rules. I ran those 2,304 games for the final generation and both Classic controls again with [v129lesson](agreement.json) and the [release build](shipped.json). Both reproduced all 629,215 placements and 2,040,319 commands.

| Player | Blind pieces | At 1,600 | Torrent pieces | At 1,200 | Climb pieces | Dig 16 pieces ↓ |
|---|---:|---:|---:|---:|---:|---:|
| v2 | 1,175.40 | 97 | 237.10 | 0 | 192.13 | 30.18 |
| v11 | 1,255.31 | 109 | 237.10 | 0 | 192.13 | 30.18 |
| v20 | 1,302.69 | 118 | 718.23 | 29 | 201.98 | 29.15 |
| v33 | 1,302.69 | 118 | 718.23 | 29 | 201.98 | 28.01 |
| v42s | 1,302.69 | 118 | 719.04 | 29 | 201.98 | 28.01 |
| v57g | 1,299.12 | 121 | 868.20 | 76 | 204.08 | 28.01 |
| v77c | 1,300.88 | 122 | 1,014.99 | 124 | 207.88 | 26.95 |
| v97check | 1,365.27 | 139 | 1,071.11 | 132 | 207.88 | 26.95 |
| v124story | **1,387.03** | **145** | **1,071.11** | **132** | **207.88** | **26.95** |
| Defensive | 69.56 | 0 | 45.33 | 0 | 95.08 | 87.61 |
| Cheese | 71.19 | 0 | 44.37 | 0 | 96.14 | 97.85 |

Pieces are means through the cap or the last placement, whichever comes first. A death on the limit still counts as a loss. Climb stops at 272. No player got that far. The goal of Dig 16 is to finish in *fewer* pieces. A failure costs 128. All nine Survival players cleared all 192. Defensive cleared 166 and Cheese 129. On Dig deal 2833104, Defensive stops on piece 17 with no room to spawn. Survival takes 28 and wins.

## What the averages can hide

The main result was the change in Blind lifetime from v2 to v124story. On the same deals the newer player lasted **211.63 pieces longer on average**. The 95% paired interval was +141.08 to +285.28 using 20,000 resamples of the deals. The alternative ways of counting invalids and backups give the same answer. Neither endpoint build needed them in Blind. Of the 192 pairs, 76 got longer, 16 got shorter and 100 tied. Deal 2830057 fell from 1,475 to 108. The shortest quarter of games averaged 397 pieces before and 748 after. The selected 48 worst games needn't be the same seeds.

Most of the decline in Blind deaths came from **overflow**, down from 75 to 28. Blocked spawns stayed at 18. Hidden locks dropped from two to one. With regular five-row rises in Torrent, the new player lasted longer on 191 deals. It lost ten placements on 2831129. The easiest way to find that case is to choose **Torrent → A longer** with v2 on A and v124story on B.

Several releases leave parts of the table unchanged. For instance, v97check and v124story played the same commands on every Torrent, Climb and Dig 16 game here. On Blind only 11 of 192 command histories matched, with 30 longer runs and 19 shorter. For the effects of particular changes see [sideways landings](../../interior/README.md), [path costs](../../field/path/README.md), [the first drop after a wave](../../field/path/aftermath/README.md) and [Dig](../../dig/forecast/README.md). One snapshot can bundle several changes.

## The four rejected games

The common referee received 4,032,517 requests and verified **4,032,513 placements** from 13,069,223 commands. It rejected the first choice ten times. On Blind 2830009, twice, and 2830068, once, both v20 and v33 had a legal second choice. On Torrent 2831053 and 2831146 both had only one proposed landing, so the games stopped after 1,171 and 497 valid pieces respectively.

[Check those routes](misses.cjs). All ten old choices used a J rotated clockwise from state 2 to state 3. The [independent movement graph](misses.json) and the game's input finder both reach the cells with the old kicks. Neither reaches them with the corrected rules. The recording ends *before* the rejected input. These are real failures under the comparison rules. The original programs had different rules.

## What this measures

We held the game and deals constant and varied the search. Older builds can receive a current warning in a mode their own app didn't offer. They spend different amounts of CPU. For example, v2 and v124story averaged 620 and 462 microseconds of planner CPU per request in Blind, and 857 and 971 in Torrent. The timing includes all the planner's work in that call, excludes execution and comes from a shared desktop. Thirteen short Classic games registered zero sampled planner microseconds. We [preserved them](precision/check.json) and kept CPU comparisons at the group level.

The [full results](tables/summary.json) also contain milestone counts, causes of loss and changes by deal. A cap tells us who was alive at that point. It says nothing about who would last longer after that. For games against independent players, see the [retained arena](../../arena/retained/README.md).
