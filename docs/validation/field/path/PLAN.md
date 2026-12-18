# Does it pay to price the route?

Frozen before starting confirmation on 13 December 2026 at 21:49 UTC.

I selected the average at generation 33 and divided the cumulative transition prices by 12. Training and the small development set helped choose those values. Ninety-six more deals per mode (1281001 through 1281096, cap 4,000) suggested large improvements on Torrent and Blind, with no clear answer for ordinary Survival.

Compare v80p to v81pace (the selection in [this patch](selected.patch)). Use the same 512 unseen seeds, 1284001 through 1284512, on each side in each mode. Run the real host with Survival, Strong, five previews and a limit of 5,000 placements. Leave the deterministic search budget fixed and do not impose a wall-clock limit.

Decide separately for Torrent, Blind and Survival (internal mode `burst`). Each must improve the mean number of pieces placed up to the cap, with a two-sided 95% paired bootstrap interval excluding zero. Also require a nondecreasing average over each build's shortest quarter of runs. Use 20,000 resamples of the seed pairs per mode. Report the number reaching 5,000 on both sides and examples of regressions. The intervals describe individual modes, with no adjustment across them.

Reject a run with an illegal or substituted move, an interrupted search, an unverified placement or an incorrect seed. Keep the current policy in any mode that fails the decision rule. Leave the other qualities, preview counts and styles alone pending separate evidence. This says nothing about uncapped life or playing against opponents.
