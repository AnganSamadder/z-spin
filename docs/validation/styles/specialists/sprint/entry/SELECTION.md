# Decision before confirmation

14 December 2026, 15:55 UTC. I chose **step**, the 112-board forecast. The new player adds the legal sideways and rotation entries when estimating possible replies on 94. It checks paths to covered cells for the projected finish. The release keeps the existing beam sizes and reward for each covered continuation.

The highest development count was 11,800 of 12,000, registered by a larger 192-board version that also raised the reward. Step was within ten wins of it, a difference of 0.083 percentage points. Step made the minimum in 11,790 games and covered another 893 of the 360,000 possible draw pairs. The simpler entry-only version gave up 15 wins to the leader, outside the 0.10-point range. With a 112-board comparison, multiplying the reward by ten gave the same decisions in these trials. There is no reason to change it here.

I measured the selected approach on every start of the smaller cohort, including the five net regressions. Fixed-input timings came in at 4.78 ms on decision 93 at the 99th percentile. In full races, the cost ratio was 0.9965 and the 99th percentile was 4.83 ms. The measured full-game results were 1,958 and 1,963, as predicted. The alternative first move from 2500360 is the S.

The [plan](PLAN.md), [earlier draws](ADDITIONAL.md), [source](v109step.patch), deployment binaries, timing sample and results are fixed for the comparison on 2530001 through 2540000. Every race uses a real game from empty. The two-sided exact test and other adoption conditions apply to this one build.
