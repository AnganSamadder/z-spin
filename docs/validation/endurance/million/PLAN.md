# What survives a million pieces?

I fixed the order and the stopping rule at 23:25 UTC on 13 December before the first long run.

Start with Flood on seed 2210001. Use the actual game and WebAssembly player from v90price on Survival, Strong, five previews, reuse on and deterministic search. Cap the run at one million placements. If the first game dies, retain the complete loss and play Surge on the same seed. If Surge also loses, try Pulse on that seed. End on the first million or after all three. Test the recorder separately, irrespective of the game result. Report every attempt. No changing the seed to get a longer run.

Flood delivers four rows every eight placements, Surge four every ten, Pulse two every ten. Test runner time is separate from the playback clock of 30 pieces per second. Use the same clock as the normal offline replay writer. Check each move with the grid oracle, match it against unassisted control execution in a second copy of the game and preserve the lock checksum. Save the controls and a rolling SHA-256 in blocks of 2,048 pieces. If interrupted, replay the original commands through the last complete block and continue.

This run tests endurance on one deal. The larger matched trials measure survival across different deals.
