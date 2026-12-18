# Why start at decision 88

The first development set had 117 v86pre misses. In every one, the six remaining placements were already unsolvable when decision 95 arrived. In 90 of those games, no legal move at 94 could have handled the piece revealed after that lock. With v86pre still choosing the reply at 94, a different move at 93 could improve coverage in 52 games and cover all 30 draw pairs in 17. Optimizing both moves raised the latter count to 18. Getting more boards into good shape before 93 offered the larger opportunity.

The public queue holds the active piece and five previews. With a filled reserve, the next six moves can use only these pieces and the reserve. At decision 88 the old bag has four unknown pieces. There are 24 orders for those pieces. For each order there are 7 × 6 × 5 possible draws from a fresh bag. Projecting to lock 93 therefore leaves at most 5,040 equally likely orders to score. Moving one decision earlier multiplies the old-bag work by five.

The planner keeps future replies separate until they are allowed to differ. For example, at 93 it can plan a different reply at 94 for each of six first reveals. That reply must work without knowing the following draw. It can count how many of the five possibilities it handles. Choosing the best reply separately for each of those five would overstate the chance of clearing.

## Development comparisons

These runs reuse openings. The 5,120 deals comprise 2,048 first-batch and 3,072 second-batch deals. The 30-pair column deliberately holds the decision-94 policy fixed at v86pre, so it measures the position selected by 93. The main result is the separate frozen comparison.

| Trial in the archive | 100 locks, first batch | 100 locks, second batch | 30-pair coverage | Mean commands |
|---|---:|---:|---:|---:|
| v86pre | 1,931 | 2,900 | 94.806% | 239.829 |
| `hard` · earlier setup, grouped replies and route cost | 2,006 | 2,992 | 97.400% | 239.449 |
| `low` · try contiguous gaps first | 2,015 | 2,999 | 97.691% | 239.399 |
| `agenda` · bounded movement checks and cleanup | 2,017 | 3,002 | 97.827% | 239.398 |
| `signal` · verify likely perfect setups and widen 94 | 2,018 | 3,006 | 97.878% | 239.382 |

The integrated trial gained 259 and lost 66 perfect finishes. The other 96 games took 101 locks in 94 cases and 102 in two. It saved 0.447 commands per deal. The last two columns answer different questions. The final policy can improve the actual choice at 94 even if the starting position is unchanged.

## Decisions and counterexamples

- **Seven-row well.** On development deal 2080603, the six-row entrance guard excluded a position with a held I. A legal clear can lower the stack before the forecast. The new regression exercises a position where coverage rose from 0 to 30 of 30. Forecast strips still have at most six rows.
- **False perfect score.** On 2080214 the earlier `agenda` variant believed all 30 pairs fit. The movement graph ruled them all out. Testing one reveal before stopping recovered a first move with 30 reachable pairs. On the first 2,048 positions, checking all six reveals cost about 2.28 ms extra per game and lost one more perfect finish overall. The chosen spot check cost about 0.42 ms. It can still miss other blocked continuations.
- **Final draw.** Comparing 64 possible first moves and allowing 96 solver nodes on promising last-draw checks added 25 reachable outcomes across 25,600 final draws on fixed `agenda` openings. Four actual games improved and none regressed in this isolated trial. Raising the draw bonus alone did nothing. The final patch retains the original bonus at 94.
- **CPU limits.** Exhaustive movement in the last two projected placements at 93 took about 71 ms at p99 on that decision. Earlier setup at 87 sometimes helped the first batch, used more commands and lost one game in the second batch relative to `hard`. A larger charge for commands saved 0.445 more per game at the expense of 27 perfect finishes in 2,048. Those changes are excluded.
- **Shapes.** Of 148,738 two-piece gap masks admitting a geometric pair in the reverse enumeration, 96,039 admitted no reachable pair. The implementation derives rotation masks from the game's shapes and checks the full normalized mask after lookup. Local caches store only geometric fits. On 2,304 fixed positions, 128, 256 and 512 KiB of cache averaged 4,333, 4,064 and 3,966 µs respectively. Work counts and decision digests matched. The patch uses up to 256 KiB for those two tables.
- **An actual loss.** On 2086004 the new policy needed 101 locks under both the untimed and 30 pps development runs. It covered 21 of 30 pairs at 93. A different first move could have covered 23. At 94 the selected move already covered four of five draws, the maximum. None of 68 distinct legal replies could save the eventual draw. No worker deadline was missed.

[Development archive](results/development.tar.gz) contains 105 trial rows and 217,088 per-deal records, including repeated positions. The source diffs are included to reproduce individual experiments. Only [sprint.patch](sprint.patch) is intended for application. See [reproduction instructions](REPRODUCE.md) for the command sequence.
