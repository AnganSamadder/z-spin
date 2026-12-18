# Replication of the wider policy

This follow-up was planned after observing the primary 12-wide matches and the 48-wide exploratory runs. Keep **Tempo, 48 states, six visible placements** unchanged. Shorten to five when hold is empty. Check room for every possible next spawn when all previews are consumed. No access to incoming rows. Keep the referee and adjudication from the [first protocol](versus-plan.md). Add per-decision latency counters only.

- On new seeds **16,001–16,256**, swapped, use each original Cold Clear executable with reuse between rises and an 8 ms request delay. The principal question is whether the 95% paired interval excludes an even score against original Cold Clear. Measure Cold Clear 2 separately. Show inconclusive results as such.
- Test sensitivity to a 25 ms delay for original Cold Clear on 16,001–16,128. Repeat against Clys at 25 ms with reuse and Lemon Tea 2 at 50 ms without reuse, each on 16,001–16,064. They have different command semantics. These are secondary challenges, not interchangeable points on a rating scale.
- Report the percentage of local searches with route generation above 8 ms and 16 ms. These are elapsed times observed on the host under background load. A request delay is neither a CPU quota nor a promise that the caller can spend the same time in its event loop.
