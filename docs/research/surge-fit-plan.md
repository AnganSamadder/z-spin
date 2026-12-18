# Does training on irregular pressure improve long survival?

The current ten-cost fit used three turns at width six against four rows every ten locks. It transferred well to a six-turn search with a public-bag forecast. The question is whether training a deeper search on **bursts** helps more than continuing to use that first fit.

Keep the evaluator, generator, information and legal moves identical. Use the compact implementation and the public-bag forecast in every arm. Give competing vectors the same piece and garbage streams. Use no outcomes from validation for updating the distribution, and no test results for choosing a vector.

1. Fit at width 12 and depth 6 on irregular arrivals. Start from the [previous winner](evidence/chosen.json), retain the hole cost of 1,088 and vary the nine other multipliers in log space. Use eight rounds of 16 vectors, including the prior fit, the last winner (initially the original defaults at matching scale), and seven mirrored pairs around the current mean. Use 24 fresh seeds per round beginning at 130,001, cap 900. Score a vector by 75% mean locks and 25% mean of the shortest quarter, as in the first training. Blend the top four into the mean and spread. Select on this training target alone.
2. Validate the eight winners, final mean and incumbent first fit, without duplicate vectors, on 140,001–140,096 at width 12 and cap 1,500. Keep the best by the same score. In a tie, prefer the earlier entry, starting with the first fit.
3. **Primary comparison** on 150,001–150,128. Change width to 24. Compare mean restricted lifetime over 5,000 locks on irregular pressure against the first fit. Include paired 95% bootstrap intervals and survival at 500, 1,000, 2,000 and 5,000 locks. Both searches get the same inputs and cost scaling. Do not reuse these seeds for model selection.
4. Secondary tests at the same seeds. Compare irregular pressure with the training width 12 and four garbage rows every eight turns at width 24. Use a 1,000-lock cap. Report completion, duration, work per turn and any missing or different targets. No changes to the policy after checking the results.

A failed transfer is useful. It would show how much confidence to put in the validation winner before spending more time fitting the same features. Fitting and validation runs are training data, excluded from the study's game total.
