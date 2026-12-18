# Can match outcomes improve attack decisions?

This experiment follows the 48-wide replication and the exploratory 96-wide match against original Cold Clear. The referee and every non-weight decision are those of [Tempo](versus-plan.md). Both players see the same kinds of information. Neither sees pending rows.

1. Fit fourteen coefficients of the event and position evaluator with a small cross-entropy search. At width 12 and depth 5, play against the unchanged Tempo, swapping sides on every seed. Rank candidates by wins plus half of draws. The first training round starts at seed 55,001. Run eight rounds, sixteen candidates per round, twenty new seeds shared within each round. Include the baseline and the incumbent or mean. Keep four elites. Record each trial and random seed.
2. On 56,001–56,064, evaluate the control, each round's best and the final smoothed mean. Freeze the highest scoring candidate, breaking ties in favor of earlier candidates. Check that the identical control gets an exact half score with sides exchanged. An invalid game during optimization fails the trial.
3. On 57,001–57,256, play both sides against Tempo at width 12, depth 5. The primary estimate is paired point share. Check transfer at width 48, depth 6 on the first 128 seeds. Use 95% paired bootstrap intervals. An apparent improvement in attack per piece alone will not count as success.
4. At width 48, depth 6, compare both the champion and the unmodified control with original Cold Clear at the 8 ms request delay and reuse, on 57,001–57,128. Hold other command semantics fixed. This is an external check for overfitting to one opponent. If time allows, report other engines and settings separately. Do not pool different rules or thinking budgets.

Keep the evaluator, fixed training ranges, fitted weights and scores. The fit can exploit a particular opponent, cap, cancellation rule or attack table. Any future change to that environment needs fresh tests.
