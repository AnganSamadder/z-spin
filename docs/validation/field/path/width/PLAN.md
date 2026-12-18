# Spend the missing previews on width

Plan set on 13 December 2026 at 23:19 UTC, before testing on the new 512 starts.

The Strong player usually keeps 24 boards. With five visible previews and danger nearby, it keeps at least 64. With only three or four previews, its search ends sooner, yet it keeps just 24 even at the top of the field. Try the same temporary width of 64 when the stack reaches ten rows or the garbage reaches five. Count the announced wave if it falls in the next six moves. Leave the price of boards, samples, hold, movement, number of previews and accuracy of the announced wave alone.

On 128 development starts in Torrent with four previews, the wider player averaged 879 pieces through a limit of 1,750, up from 537. Native expansions per turn rose from about 17,245 to 31,723. A narrower search that grouped future draws by first move also improved this sample. At two previews I previously saw a gain from grouping all but vanish on new deals. Prefer the one-parameter change and leave two previews alone.

Use the unchanged [schedule](width91.json) on the two signed WASM builds. Check each combination of hazard and visible queue independently. Use 32,000 whole-seed paired bootstrap resamples and 98.75% percentile intervals to account for the four comparisons. Require the following before enabling a combination.

* The lower endpoint for additional pieces up to the cap is positive and the average length of the shortest quarter does not decline.
* There are no invalid, substituted, unverified or interrupted decisions. Show the worst paired regressions alongside averages.
* Mean expanded placements per move stay within twice the earlier volume. The temporary width stays at most 64 on this preset. Keep Quick and Max, other profiles and rescue searches unchanged.

The test uses the offline host with no clock deadlines. Separately measure real worker and browser delivery. If delivery regresses badly, keep the offline result in the report and investigate before enabling the change.
