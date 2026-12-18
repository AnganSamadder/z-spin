# From a short search to a replayable escape

The [pilot](PLAN.md) found 40 answers worth testing. Quick missed a possible escape nine times. The first reply that the live worker sends missed 31. We tested that reply separately on the same Quick boards. A live game may replace it with the full answer in time. These counts can overlap. I recorded the following criteria before building the change.

## The change under test

Only Survival may try a repair. The existing search must have run out of boards *before* the rise, and time must remain. Require a wave exactly two or three locks away, at least one completed layer and enough public pieces for the spawn after the rise, even if Hold takes an extra piece. No rise beyond the chosen one matters to this question. Do not pass risk scores, predicted holes or hidden pieces into the rescue.

Keep the search's first choice if any continuation saves it. Reopen earlier choices if necessary. Return a witnessed line, including the exact spawn after the wave. At a budget interruption, keep the completed search result. A costly last attempt can hurt the browser, so measure the failed attempts as well as the successes.

## Development

Replay the original deals and the short searches. Require a line for every solvable case at unlimited time. The last lock must survive and the next shape must reach its spawn through the real host. If the first move changes, enumerate all legal continuations of the earlier move using the separate grid and show that none survives. Test Quick's complete answers and the provisional answers separately. Check the full records, not just the 40 examples. Retain the original choice on every other board and retain the original complete answer when the rescue cannot run. Accept additional work counters on the branches that were reopened. Keep the timing work separate from comparisons of game length.

## Confirmation

Use 512 unseen Climb deals beginning at 2754001, 384 Torrent deals at 2755001 and 256 Survival deals at 2756001. Use Quick, then Strong on another 256, 192 and 128 at 2757001, 2758001 and 2759001. Check Max on 64 Climb games at 2760001. For a shorter queue try Quick in Climb and Torrent on 256 games per setting at 2761001 and 2762001, with three previews. Then use two previews on 128 Climb starts at 2763001. Use five previews otherwise. Limit games to 280 placements. No clock deadline. Keep failed starts.

Run the same board checks as in development and play both versions to the end. Any new placement has to follow a provable loss with the original choice. A change on an uninterrupted, adequately previewed search without a verified save counts against the repair. On these deals the new games must never be shorter than the old ones. Require some improvement on fresh starts. Publish gains and failures by setting. This is a test of specific avoidable losses. It has little power to measure differences in a whole-game average.

## Time and verification

Measure the ordinary cost on matched public positions in WebAssembly. Also look at the much smaller set of searches that finish short of the warning. Keep the 99th percentile on that set below 25 ms and mean added CPU below 0.15 ms per placement. Run desktop Chromium on actual examples. Check a complete hint, path, clocked worker reply, saved game and branch. Real deadlines can interrupt search, including the rescue. Keep the adapter on Otto’s different rules separate. Recheck the full project after integration.
