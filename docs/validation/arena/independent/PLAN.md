# Does the combined build clear the independent referee?

Frozen 13 December 2026 at 23:03 UTC. Use the [independent rules adapter](independent.patch) in v87away against the unmodified intetrigence referee at 9facacb487e9837e8020e9c5175b10c78b1ffd03. Verify every arena replay, re-submit the entire public conversation to the Z-Spin executable and independently enumerate the suggested landings and spin labels. The player should never forfeit and every accepted lock must match the recorded play.

The [schedule](scripts/matches.py) pairs both seats. Use 64 fresh seeds with a 600-turn cap, search opponent at depth 8 and width 96. Separately stress 21 starting rows for 16 paired seeds and 12 starting rows with repeated pressure for another 16 pairs. These are compatibility checks. The two programs have different search limits and neither machine time nor queue reset costs are equalized. Leave the standard player unchanged.
