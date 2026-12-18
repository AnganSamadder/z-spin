# More time for the visitors

I set this plan at 23:13 UTC on 13 December, after reading the primary counts and timings. The primary comparison missed its CPU window on both matchups. Z-Spin took about 3.61 ms of process time per suggestion. Cold Clear took 2.83 ms and Cold Clear 2 took 3.22 ms. Host thread time alone would give a different answer. Keep the original process measure.

Run two separate follow-ups on the unchanged v79w player, binaries, settings and CPU in [the original plan](PLAN.md). Do not replace the primary series, change the final repeat, recalibrate on new results, or combine the scores.

* **Balance** gives Cold Clear 3,340 µs and Cold Clear 2 3,230 µs. I added 640 and 340 µs to the original delays, leaving a little room for variations in wall time. Use seeds 1294001 through 1295024 in 64 groups of 16. Test the original CPU and wall windows again.
* **Head start** gives each visitor 9,000 µs. Use seeds 1296001 through 1296256 in 32 groups of eight. This deliberately unequal clock tests how much the results depend on a short reply time. Z-Spin still targets 4 ms.

Play both sides for each opponent on each seed. Use alternating group order, both kinds of replay checks, whole-seed intervals and the same treatment of invalid games. Keep the five previews and hidden pending meter. These remain home games. Holding the next decision for a fixed delay does not make the engines run the same amount of search or expose equivalent internal information.
