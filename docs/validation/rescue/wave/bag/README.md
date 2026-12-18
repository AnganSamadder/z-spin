# Four pieces at the door

It's piece 71. Five rows are coming up. The Z on the right clears a line and leaves exactly five rows free. Should you take it?

[Play the position](desktop/2772083-before.zspin) or [watch the escape](desktop/2772083-after.zspin). Set **Survival → Quick → one preview**. In **Replays** open the first recording, stop after piece 70 and take over. You have a Z, an S in Hold and one visible T. The next piece could be I, O, J or L.

The tempting single leaves **51** ways to play piece 72. They all lose. Try this instead.

1. Hold. Slide the S to the right wall, turn right and drop. You have just **three** spare rows.
2. Soft drop the T, slide it to the right wall, turn left, turn 180° and drop. The spin clears two lines. Five rows rise. You have **zero** spare rows, but every remaining shape can enter.

**Hint → Move analysis** shows the two moves. On this deal the rescue buys just two more placements. On [2782013](desktop/2782013-before.zspin), [a related save](desktop/2782013-after.zspin) buys nine. Try Quick with two previews after piece 60. For a trickier one, use Strong and two previews after piece 177 of [2786140](desktop/2786140-before.zspin). Both sides clear three lines on the way to the rise. The [order matters](desktop/2786140-after.zspin). Only an I is left and one board blocks it.

## What changed

[The first rescue](../README.md) could recover a move the search discarded when the next spawn was visible. That misses a common boundary. We know every piece we can play before a rise, but only the contents of the bag after it.

[This change](repair.patch) lets Survival examine that boundary when it has run out of continuations before a warning two or three pieces away. An empty Hold still needs one extra visible piece. We keep the original first move if **any** legal continuation saves **any** possible draw. We replace a losing first move only when a single alternative sequence works for **every** possible draw. The test checks the actual spawn cells on the raised board. It requires no knowledge of the next gap, seed or bag order. After a new piece appears, live play can make a different plan.

## What we saw

The [first 1,536 games](pilot/pilot.json) exposed seven doomed regular choices. Four preliminary answers were especially important. They looked wrong under an all-draws test, but each left at least one chance. All four moves stayed. I fixed the [decision rule](TRIAL.md) before starting the next games.

In [2,496 fresh games](trial/fresh.json) six Quick choices and one Strong choice changed. Each game lasted longer. No other game changed length. The total rose from **353,225 to 353,243 placements**. The same 76 games reached the cap of 232. This fixes an avoidable loss on specific boards. It barely moves the overall average.

The worker's early answers are a separate test. We queried them on the old positions, then played the regular decision. There were 34 changed early answers. In another ten cases across both kinds of request, the planner could keep the move and show a longer way out. Fourteen answers with some chance survived the new test unchanged. [Full fields and landing coordinates](desktop/positions.json) cover the 14 regular changes across both samples.

* **Time.** The new condition applied on 4,089 of 395,456 requests in the fresh comparison. Their 99th percentile was 3.981 ms of planner CPU, with a maximum of 6.987 ms. Across all requests the mean rose by 3.41 microseconds. An unrelated call took 36.851 ms. The live deadline still applies.
* **Controls.** On 28 boards an [independent grid search](trial/sweep.json) checked every nonempty set of shapes for each of 35 requests. Some of these 4,445 hypothetical bags are impossible in the original run. There were 3,215 guaranteed replacements and 520 with partial chances. All five-preview controls agreed. Twist, Finesse, All clear and Combo can already switch to Survival in danger. Each inherited seven repairs on those 28 boards with short queues.
* **Game comparison.** A strict comparison first stopped at Climb 2620001, turn 151. Extra checks counted as work. [The second comparison](masked-counts.cjs) allowed only increased work and rejection counts on independently checked failures at this boundary. Across [258 settings](masked-counts.json), all 15,289 choices and 47,112 commands matched. Six searches did extra work. The independent checker found no possible rescue from their first moves.
* **Real controls.** [Chromium](desktop/chromium.json), [Firefox](desktop/firefox.json) and [WebKit](desktop/webkit.json) each opened all 14 positions from disk. All practice inputs matched the hints. At 30 pieces per second, each browser saved the same actions as normal replanning over the 41 placements. A fourth pass on Chromium at 4× CPU slowdown matched too. No provisional answers were needed in these runs. We used headless desktop browsers.

[Check the records or repeat the games](REPLAY.md) · [Decision before the pilot](PLAN.md) · [Back to the experiments](../../../README.md)
