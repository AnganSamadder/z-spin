# What do five previews buy?

I set this comparison on 14 December 2026 at 16:33 UTC. Both versions of the five-preview update have passed their final tests. This study explains the engine that reached the game. It will not be used to choose a new player.

Use v121sprint. Take deals 2640001 through 2640256 in **Flood**, **Survival** (the `burst` code) and **Blind**. All three start empty with the same pieces. In the latter two modes the wave schedule is identical for a given deal. Only Survival shows the next wave. Flood receives four rows every eight pieces. A legal loss counts when it happens. Stop if still playing at 500 placements.

1. Run Classic Cheese from the original group of players. It reads up to five previews and searches one placement, including Hold.
2. Run modern Survival from one to six layers, with the exact first move, width 24, no widening, no search beyond the visible queue, and no continuation samples. Keep all five previews in the input at every depth. The first move can know the next piece even at depth one. Hold can consume a preview, and an early forced loss can shorten the search.
3. With six layers, add the ordinary forecast. Then allow deeper continuations as well. Keep widening off in both. This also keeps Blind on the same base evaluator as the visible mode.
4. Run the complete Strong player, including any widening and the five-preview Blind costs. Unlike step 3 this is a bundle of features. Interpret the change accordingly.

The primary comparison is the mean capped gain for six visible layers against one in each mode. Report 95% intervals from 20,000 resamples of paired deals, per comparison. Retain every shorter game. Also count how often the action changes between depths at the opening, the first time two games diverge, the shortest quarter and the fraction reaching the cap. Report all rows together. Other differences are descriptive. Swapping the evaluator and movement graph, as in the comparison with Cheese, changes more than the horizon.

Use the regular command verifier and a second grid implementation at every lock. Require a matching score, occupied cells, clears and spin credit. Check the actual rise schedules across Blind and Survival for the shared prefix of each deal. Record interruptions and stop on a command verification failure. Alternate condition order. Record planner work and elapsed cost. These are fixed-work comparisons without a wall clock limit. Additional plies use more time. Do not infer an equal-time win.

Show the full player on the same deals as Classic Cheese and include the earliest example where the deeper search loses ground, if one occurs. The [longer comparison](../classic/PLAN.md) on v97check uses another seed series. Keep it separate.
