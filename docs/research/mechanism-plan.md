# Why can a player win while sending fewer rows?

The match-trained policy won its first comparison against ordinary Tempo while sending less garbage per piece. That result leaves open the cause. Run a complete three-factor experiment on new seeds with the same local [referee](versus-plan.md). Compare the two frozen endpoints and all six mixtures of their coefficients.

| Bit | Group | Terms switched together |
|---|---|---|
| 1 | Event | Cost per line, using a T without a spin, quad bonus, discount per lock |
| 2 | Board safety | Holes, height steps, excess over eight, squared excess over thirteen, garbage remaining, cover over its next gap |
| 4 | Future attack | Ready well, T slot, back-to-back state, combo streak |

Width 12, depth 5, both sides, 350 rounds, 72,001–72,256. The candidate always faces default Tempo. The zero-bit control must produce identical trajectories on both same-seat runs and a 50% point share after swapping. The all-bit candidate uses the already selected weights. Verify all 4,096 games with no invalid result. Give each seed equal weight.

For each factor, average its effect over the four combinations of the other factors **within each seed**. Then estimate the mean and a 95% paired bootstrap interval across seeds. Report all three main effects. The primary hypothesis is that pricing board safety explains much of the gain. Also compute pairwise differences of differences, the three-way interaction and the all-versus-none difference. No further fitting on these games. Record actual average stack height, holes and garbage removed along with attacks sent and spins. These outcomes can help explain play but do not prove mediation.

Secondary check at width 48 and depth 6 on seeds 72,001–72,128. Test the board-only and all-bit changes against Tempo, again using paired seats. Estimate the all-bit versus board-only difference on these shared seeds. These comparisons describe a particular rival and referee.
