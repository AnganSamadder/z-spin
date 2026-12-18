# Can the next piece survive a sudden rise?

On long runs, [some losses were avoidable with hindsight](rescue-plan.md). Test whether a simple safety check can make use of that result during ordinary play. Freeze the experiment before inspecting these new games. Keep the underlying search, costs, information, routes, seeds, garbage and cap fixed.

Use the compact 24-wide survival search with the first fitted costs, six public pieces and one possible extra draw averaged over the inferred remainder. Use 256 new streams, 170,001–170,256, irregular arrivals, up to 2,000 locks. Compare the following cases on the same seeds.

- **Control.** Use the standard choice.
- **Seven.** Once five locks have elapsed since the previous packet, including this lock, require an answer that could survive seven more rows on this turn if available. Start counting from zero at game start.
- **Five.** As above, but reserve five rows.
- **Late seven.** Reserve seven rows only from the twelfth lock after a packet.

Guard only after the held slot has been filled. All choices then consume the same number of pieces. Use observed rises through the previous turn and the public bounds on timing and size. Supply no seed, future amount, arrival date, hidden piece or actual hole. Estimate survival by checking for overflow and a legal spawn **after** the hypothetical lift. Never add rows to the planner's actual board. If the standard choice already survives, keep it. Otherwise rerun the same search with that first-step requirement. If no move under the restriction exists, play the original action. Keep the remaining search unchanged.

The primary comparison is the paired difference in capped locks for Seven versus Control, with a paired 95% bootstrap interval. Five and Late seven are exploratory. Also count completions, changed moves, work, failure types and execution discrepancies. Make no change to the earlier experiments. This is a supplementary test with its own game counts. Check control digests against recorded full-length games before using the new streams.
