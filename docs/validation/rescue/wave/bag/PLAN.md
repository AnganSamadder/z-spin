# What if the piece that spawns is still in the bag?

At 22:28 UTC on December 14, I set this test after checking the [three-placement rescue](../README.md). The repair in v123escape requires a known spawn after the wave. The replay inspector can already test the harder case where only the set of remaining pieces is public. In live play, is the extra calculation worth doing?

## Question

Play Climb and Torrent as shipped in v124story with Survival, one and two previews. For each setting use 256 Quick and 128 Strong games. Keep all 1,536 starts. Stop at loss or 232 placements, with the original quality settings and no clock. At each eligible opportunity also check the first answer the worker can send. Do not play that answer. Count it separately. Controls use the same schedules, eight starts earlier, four per condition.

Inspect a wave due in two or three placements, requiring exactly enough visible pieces to lock through the wave even after using an empty hold. A preview beyond that would allow the existing repair. The ordinary search must have stopped short of the warning with at least one completed layer. Ask whether a single fully playable line could leave room for **every possible next spawn** in the visible bag. Check the current move first. Check every alternative if the current move cannot supply such a line.

An alternative that works for every draw can still cost the player a game if the original move would have survived the actual draw. For an apparent miss, independently enumerate all continuations after the current first move, checking which spawns ever fit. Separate zero chance, some chance and successful adaptation after the next reveal. Keep the first move if any continuation from it can work. This is intentionally conservative.

## Decision

A direct change to live play only merits a trial if we can confirm at least five cases where the completed choice had no chance *and* some other placement saved every remaining piece. Require a new line from the old first move if it is viable without another reveal. A changed first move must let all remaining pieces spawn and must replace an inevitable loss. If a narrower rule is necessary, specify it before the confirmation. Keep clues about the actual draw out of the decision. If the pilot misses the threshold, retain the data. Do not tune on it to manufacture a pass.

For confirmation reserve Climb and Torrent seeds 2779001, 2780001, 2781001, 2782001 for Quick with one, two, one, two previews in mode order. Use 384 per cell. Repeat with Strong on four cells beginning at 2783001, 2784001, 2785001 and 2786001 with 192 each. Use Max on Climb from 2787001 and 2788001, 96 each. Cap games at the same 232 placements. Keep the same comparisons as the earlier rescue and require no shorter games, some longer games, no changed answer without a guaranteed rescue and no changes to other policies or longer queues. The 99th percentile among reopened calls must stay under 25 ms and mean added time under 0.15 ms per request. Record real clock results on actual examples before adopting a change.
