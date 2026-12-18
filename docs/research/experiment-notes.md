# Additional experiment notes

These are the local working notes used for the follow-up tests, kept to distinguish earlier choices from later interpretation. They are not independent preregistrations. The [methods](methods.md) specify the actual sample sizes, commands and limitations.

## Early matches

Exploratory comparison. Seeds 12001..12064 and sides swapped. 350 locks. Rules fixed before running. Both sides get the same public queue, one lock per round, no gravity, 180 allowed for the local adapter. T-spin recognition retained on a stationary lock. Local display labels drive synthetic line sends [0,0,1,2,4] plus a bonus of 1 for back-to-back difficult clears (qualify a quad or a displayed spin). Displayed T-spins use [0,2,4,6] instead. A perfect clear has its own display, adding 6 to regular clear attack. A consecutive-clear bonus begins at clear three, adding floor((streak-1)/2) up to 4. Cancel incoming first, block rises when clearing, otherwise at most six rows rise before next spawn. Fresh attacks cross after both act. Any unresolved move, no solution, mismatch or broken hold makes the game invalid for judging versus strength. Report those separately. Timings and search budgets differ. Reference TBP engines cold-start per lock at 8 ms request delay. Extra sensitivity for a retained graph (reset after rise) only on the final Spin matchup. Logs contain decision timings and emitted/canceled quantities. No fixed instance, setting or matchup establishes strongest-bot status.

## Survival tuning

Adversarial secondary study after 4/10, 1,000 locks failed all original 256. Develop on disjoint 70001+ matched batches at 500 locks. Baseline observed 240 locks median on 6001..6256, not used to select coefficients. No post-selection tuning on 90001..90256. Weight experiment score is 0.75× mean capped locks plus 0.25× mean over the shortest quarter. Validate each round's best, the smoothed mean and control on 80001..80096, 1,000 cap. Freeze one vector before evaluating seeds 90001..90256. Primary comparison is paired mean duration and completion on 4/10 and 1,000 cap. Compare same three-lock, six-wide settings to a deeper four-lock / twelve-wide baseline on the same seeds. Report out-of-objective behavior on irregular 1–7 row arrivals, aligned 4/10 and 4/12. All experiments exclude cancellation.

## Width and depth

Use the same extra test seeds 90001..90256 for matched exploratory decomposition of width (6, 12, 24) by depth (3, 4, 5) on surge and irregular. 1,000 locks. Baseline and 12-wide controls for depth 4 and 5 have already been observed. Also measure transfer of the pre-selected D3 weights to the deeper two 12-wide searches. Selecting the best entry of the grid here would require further confirmation. No other parameters or evaluation terms change.

## Sixth lock

Exploratory work on 62,001–62,064 compared using the last known piece and requiring every possible next spawn to fit versus stopping a lock earlier. Tested an additional charge for remaining garbage and high peaks on every ply, with no future arrival data. Retain the unshaped operating point for a new 110,001–110,256 comparison of depth 5 width 12 to depth 6 width 12 on irregular (primary) and surge, with width 24 depth 6 as a secondary option. Depth 6 becomes 5 when hold is empty. No hidden piece draws. Compare paired duration and completion.

## One more draw

Unknown-piece experiment. Freeze separate seeds 41,001–41,256 on irregular 1,000. Width twelve, use all public pieces. Compare the usual best known leaf against one extra lock evaluating the best response to each possible next type. Use public reveal history to reconstruct an unordered bag, compare to a uniform all-seven forecast and a 75% mean 25% worst case over the bag. No selection from these results. Primary outcome for bag vs no prediction is paired mean capped duration. Distinguish probability-weighted action quality, extra compute and actual survival.

## Combined forecast and weights

Does learning interact with horizon? Fix a fresh 2-by-2 factorial on 51,001–51,256, irregular 1,000. Survival width 24 at depth 6. Cross default versus already frozen surge weights with no forecast vs public-bag one-piece lookahead. Use matching weights at the hypothetical extra placement. Score unreachable outcomes as 10,000 baseline or 1,000,000 fitted to accommodate the different units. Use the compact generator, match the old default first. Primary outcome is mean capped duration, paired. Secondary outcome is cap completion. Report interaction, without assuming gains add.
As separate exploratory challenges, try the combined approach at width 48 then 96 using the same games. Compare search work separately. Select no further weights on this set. A convincing answer should work on a new set of long, irregular and fixed-pressure games.

## Wider match search

The compact move generator matched all 343,947 ordered landings in the source comparison and reduced the pilot 95th percentile on high boards. Use extra time saved to try doubling width (96×6) and check latency. Same seed prefixes as replication to pair both sides. The ordinary 48×6 test remains the primary follow-up. The new trials are exploratory. Do not combine strengths or reference budgets. No assertion of equal CPU.

## Root selection

On new seeds 46,001–46,128 with sides exchanged, 350 lock cap, identical spin referee, test a single change to Tempo. Vote selects the first move with the most surviving descendants across all retained layers, ties favoring lower final cost. Blend subtracts 60 times total descendant count divided by width from final cost. First move identity includes the hold bit, occupied cells, kind, and spin flag. Unlike pure visit counts, both alternatives must reach the last completed layer. Compare each against unchanged Tempo at 12 x 5, 48 x 6 and 96 x 6. Paired score with complete pairs and draw credit, report failures. Primary settings 48 x 6, others exploratory. No selection of winners on these seeds.

## Older builds

Inspect historical NineZero engines under one pinned TypeScript host. Reuse 1,001–1,256 only for matching earlier confirmation seeds, after reading the results. This is an attribution exercise, not further independent evidence. Measure clean, ten-row and two-row-pulse games on four historical Rust trees. Compare ordered trajectory digests as well as the cap outcomes and the share of cleared lines from quads. Keep UI and random streams fixed across all five builds. Do not claim that this reproduces past full releases.
