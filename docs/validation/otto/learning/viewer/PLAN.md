# Away games

The 1,536 fresh games on Otto's field are running. I haven't opened their results. Whatever happens, I want to make the choices inspectable. The [comparison protocol](../PLAN.md) fixes how to decide whether the challenger is worth keeping.

Build a reader for the entire paired sample, including the draws and any invalid endings. A viewer should be able to pick any deal, opponent and seat, stop just before lines are removed, see the actual inputs, switch visitors on the same clock and find the first different placement. Keep these matches separate from local Z-Spin replays. The referee and the rules are different.

Start at the first different placement in the earliest deal where changing visitor turns a loss into a win. Offer the reverse as well. Break ties in source order by deal, hand before neural, seat one before two. Where a pair has different outcomes only because of an error, exclude it from these two shortcuts but keep it in the reader. If there is no win or loss reversal, fall back to the first divergent pair. Record these examples as illustrations, separate from estimates.

The test is whether we can recover every board and digest. Start from the submitted controls, run the independent simulator again and write the rows after each lock. Reconstruct the same boards in a second implementation using only placements, the new gaps and packet counts. Check all occupied and garbage rows after every placement. Then decode the compact representation in JavaScript and require the same poses, rows and totals. Test keyboard use, slower and faster playback, changes of match during play, navigation by link, small screens and a read from the filesystem with the network disabled.
