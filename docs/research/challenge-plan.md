# Does match training travel?

Tuned scored well against Tempo in the first 12-wide test. Hold its [fourteen coefficients](evidence/tactics.json) fixed. Compare both Tuned and Tempo on a stronger set of opponents. The test begins after seeing the 12-wide result and before trying these seeds. It cannot pick a new winner for the next fit.

- Use the compact generator at width 48 and depth 6 with five previews and the [spin referee](versus-plan.md). Keep the requested moves, adaptations and exclusions from the [earlier comparison](replication-plan.md) and the [Sold Slear test](sold-plan.md).
- On 59,001–59,128, play each policy against original Cold Clear with an explicit 25 ms delay and reuse until a rise. This is the main comparison. The question is whether match training raises point share against that same opponent. Also show each absolute estimate and its distance from 50%.
- On 59,001–59,064, repeat against Lemon Tea 2 with a 50 ms request delay and restart, then against Sold Slear 1.4 with 2,048 selections. Keep one pair per seed per policy. Alternate the policy that goes first in each block of 16 seeds. Use separate opponent processes per block. Runs for different opponents may overlap.
- Report the paired point gains with 95% bootstrap intervals, restricted to seeds with four valid results. Retain the raw counts of all games. Include the invalid-outcome sensitivity analysis. Never combine opponents or claim equal spending. Earlier results use different seeds.
