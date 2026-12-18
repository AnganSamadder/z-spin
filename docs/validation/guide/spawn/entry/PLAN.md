# Can it get down?

December 15, 05:38 UTC. Follow-up to the Blind clock comparison. In 24,576 games we found 568 losses where the active piece locked above the ceiling, including 242 with Count against 121 with Stock. These numbers count the last cause of death and leave the open question of whether a player still had a move.

## Investigate first

Rerun those 568 games in their original builds, accept only an identical transcript, and enumerate the final and preceding pieces. Independently compare the replay tool's complete set of footprint and hold pairs with the grid referee. Separate four cases. Can any placement reach the visible field? Can any also leave room for the next spawn on a quiet turn? Can any survive the real rise? Was there a choice a turn earlier that would have made a two-turn escape possible? Report hindsight as such. Inspect any disagreement before using it. Keep isolated examples from a fixed ordering by seed and preview count.

## Make the answer useful

If the next piece fits at entry but cannot reach the visible field, the player should be able to see that in Move analysis. Stay within the current piece and the current kick rules. No guarantee about the turn after that. Keep active placement separate from Hold. Only use the field above the possible new gaps. Never ask for an unknown draw, wave or gap. Preserve the live board, replay, score, and original entry verdict even when a piece has no safe landing.

Run a failing regression before writing the change. Check every top row, all pieces and rises, then challenge the result with irregular ceilings against an independent geometric search. Reproduce real losses and test replays on desktop and small screens. Seek, compare, adjust the wave, change the piece, return and branch. Keep the proof tool out of the live planner's hot path. No change to scores, RNG, competitive records or earlier matches.
