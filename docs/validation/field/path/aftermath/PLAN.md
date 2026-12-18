# After the wave

The previous Blind trial estimated the chance of losing *on* the next rise. In Strong with five previews, the interval for that change crossed zero. Its earlier measurements stay in [the route study](../README.md). This time I want to count a different cost. A stack may survive the rise yet leave only one row of headroom. How often does the player actually recover?

This plan was written on 14 December at 08:32 UTC. All measurements use Z-Spin's own Blind schedule. The earlier deal 1276136 is an illustration and never enters training, selection or confirmation. Keep the reference player, host, budget and search work at Strong with five previews, full fixed work, default width and a fresh cache per game. Limit the change to those settings. The player cannot see wave size, date, future gaps, seed or unavailable draws. No search branch gets information from the actual future. The analyst is allowed to measure what happened afterwards.

## Fit

Play games 2550001–2550192 through 3,000 locks on v109race. After each rise on which the next piece can spawn, observe how much vertical space is left. For each amount of space estimate how often the run ends within five and 30 more locks. Exclude all waves within the corresponding horizon of the fixed cap, even if the game ended before it. Set the estimated rates to be non-increasing with more room using weighted pooling of adjacent violating bins. Above eight free rows I will use a constant background rate. No private state enters the estimator at decision time.

For each landing in the first six placements of search, enumerate the seven possible rise sizes by summing a prefix table. Charge for outright overflow or a known blocked spawn separately. For the remaining sizes add the estimated excess failure rates at that new height. Weight by the conditional probability of the first arrival at this step from the elapsed number of quiet locks. Approximate later opportunities with the ordinary board cost. Compare against charging for immediate losses only. The two labels describe play under the current policy. They cannot establish which action causes a loss.

## Selection and test

Use 2551001–2551096 for development, through 2,400 locks. Record variant weights and fixed tables before launching games. Prefer high capped lifetime with equal weight on the mean of the shortest quarter. Require a positive change in both measures for selection. If no new table qualifies, keep v109 and record the result. Otherwise freeze one contender before testing the untouched deals.

Confirm on 2552001–2552512, with a cap of 4,000. Run real release WASM on the TypeScript host. Bootstrap entire matched seeds 10,000 times. I require the lower end of a two-sided 95% interval above zero on mean lifetime, no more than 1% loss in the shortest quarter, no replay faults, no concealed inputs and under 10% extra CPU per decision. Compare the number reaching the cap and describe costly setbacks. Check short clocks separately. If it passes, repeat once on 2553001–2553512 and require a positive mean change. No retuning on these deals.

I used [Scherrer et al.](https://jmlr.org/papers/v16/scherrer15a.html) as a reference for estimating future value from play under a policy. [ConstrainedZero](https://ijcai.org/proceedings/2024/746) separates failure estimation from ordinary value in planning under uncertainty. The experiment here uses only a short table and the existing beam. Neither paper establishes that this specific choice will help Z-Spin.

## Implementation note before training

At 09:37 UTC, before any of these seeds had been played, I ruled out a perverse scoring incentive. A projected fatal rise must cost at least as much as a rise that leaves zero free rows and a legal spawn. I set that floor before rounding the summed price by the number of remaining arrival times. A floor parameter of zero requests the smallest cost consistent with that rule. The two horizons each use four (minimum loss cost, excess rate multiplier) settings, (600, 600), (200, 1,800), (600, 3,200) and (0, 2,400). Identical integer tables count once. I will also run the earlier immediate-risk charge and the untouched release on those same deals. Neither control is eligible for selection here.

