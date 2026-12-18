# One J, 69 landings, five ways through

**The same left turn saved all five games.** Start at piece 186 on deal 2301236. Try [The next wave](../the-next-wave.html), choose **+5 on #196** and press **Play**. The A board survives through 225. B runs out of room on 220.

That first packet has its holes in columns 8, 10, 1, 9 and 5 from the left, top to bottom. We moved each hole to every other column, leaving all other holes, timing and hidden pieces intact. Including the unchanged game, that's 46 arrangements. We tried every first landing of the L in play and the J in reserve. After each we asked the same Strong player to take over, with five previews, no warning and an empty search cache.

| Which hole moved? | Where can it go while keeping A alive? | Other first moves that lasted 40 pieces |
|---|---|---:|
| First three, one at a time | Nowhere | 0 |
| Fourth, from column 9 | 1 | 0 |
| Fifth, from column 5 | 3, 7 or 9 | 0 |
| None | Original five columns | 0 |

This answers a narrow question. If the new player keeps making all the remaining decisions, can a single change at 186 save this particular future? It can, in five cases. **We did not search every sequence of 40 moves.** The other 41 arrangements may still be survivable.

## Try the third move

A and B both take the J out of reserve. C keeps the L in play, drops to the surface, turns left and locks. You can see all three [sets of controls](chosen.json). C lasted the longest among the alternatives to A and B across those 46 arrangements. It got through the first rise every time. No other alternative, C included, got through all 40 pieces even once.

I saved C before dealing new pieces, holes and later waves. In one test the five rows still arrived on 196. In the second the first wave could come at any of eleven times with any of seven sizes. Each of the three players saw the same field, active piece, reserve and five previews.

| First rise | Trials | Move | Through first rise | Alive after 40 | Mean pieces placed |
|---|---:|---|---:|---:|---:|
| Five on 196 | 512 | A · J left | 512 | 493 | 39.48 |
| | | B · J right | 512 | 484 | 39.17 |
| | | C · L left | 497 | 415 | 36.27 |
| All sizes and times | 1,232 | A · J left | 1,137 | 1,008 | 34.88 |
| | | B · J right | 1,124 | 1,013 | 34.87 |
| | | C · L left | 912 | 741 | 27.95 |

Across all sizes and times, B lost 1.06 percentage points of survival on the first rise compared with A (95% interval −1.87 to −0.24). At 40 the gap was +0.41 points (−0.81 to +1.62). C was down 21.67 points at 40 (−23.54 to −19.81). An apparent advantage from the one recorded sequence can give a very poor estimate of a move's chances on an unknown future.

These intervals resample entire A/B/C triplets 20,000 times, keeping the number of cases for every time and size fixed. They describe the simulation on this one selected board. The [broader test](../README.md) covers 251 different positions. That test and the shipping policy were set before this one.

## Can one hole flip the result later?

After the [planned test](PLAN.md), I moved every hole in the next three waves in turn. Six rows arrive on 203, seven on 213 and seven on 220. That's 180 more single changes, played with A and B. [The checker](later.cjs) verifies that the full game history through the lock stays identical on each side until the changed rise, and that the only two cells changed after it are the old and new gaps.

A alone survived in 137 cases and both lost in the other 43. B never won. In particular, the final packet on 220 could not rescue B. The stack was already too high for seven rising rows. Changing where those seven holes landed did nothing for it.

## What actually flipped it?

The viewer's **Redrawn** example changes three things at once. We played all eight combinations of the original and redrawn streams. Each row still starts with five garbage rows on 196. A number below is the turn where play ended.

| Redraw future pieces | Redraw holes | Redraw later waves | A | B |
|---|---|---|---|---|
| | | | Alive | 220 |
| | | Yes | Alive | 214 |
| | Yes | | 220 | 213 |
| | Yes | Yes | 224 | 214 |
| Yes | | | Alive | 220 |
| Yes | | Yes | Alive | 214 |
| Yes | Yes | | 220 | 225 |
| Yes | Yes | Yes | 222 | Alive |

With just the hidden pieces and the holes changed, B makes 40 placements, but the last one locks too high. Change the later waves as well and it gets through the final rise with one row to spare. In these examples it takes all three changes together for B alone to survive. A different redraw could give a different answer.

## Checks and files

The [first test](hole.cjs) independently enumerated footprints, checked commands in the game and compared every placement against a reference grid. It ran **3,174 branches, 72,973 locks and 245,560 inputs**. [Fresh draws](draws.jsonl.gz) added 5,232 branches, 179,213 locks and 600,734 inputs. [Results and intervals](findings.json) come from the [analysis](report.py). The [later-hole trials](later.json) added 13,290 locks. The [stream swaps](swap.json) include the same check for all four selected boards. The original and fully redrawn outcomes had to match the viewer. Both follow-ups were exploratory.

Start here with `GAME` set to the absolute built v121sprint `tetris` directory and `OUT` set to a new output directory on disk. Use Node 24 and Python with NumPy. The final number is the number of local processes. The reference set used three inside a single memory-limited batch.

```sh
set -eu
p=$PWD
mkdir "$OUT"
cd "$GAME"
node "$p/hole.cjs" select > "$OUT/chosen.json"
cmp "$p/chosen.json" "$OUT/chosen.json"
python3 -B "$p/report.py" "$OUT" 1 > "$OUT/findings.json"
cmp "$p/findings.json" "$OUT/findings.json"
gzip -dc "$p/draws.jsonl.gz" > "$OUT/reference.jsonl"
gzip -dc "$OUT/draws.jsonl.gz" | cmp - "$OUT/reference.jsonl"
node "$p/later.cjs" | cmp - "$p/later.json"
node "$p/swap.cjs" | cmp - "$p/swap.json"
```

