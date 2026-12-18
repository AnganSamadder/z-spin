# Will the live worker stay in the game?

Written on 15 December before the first attempt. The [first million](../../endurance/million/README.md) was a fixed-work experiment. Its inputs were assigned evenly spaced times. This test asks what the worker, game loop and on-screen board can sustain in real time on the same deal.

## Conditions

Use the single-file release `tetris/dist/Z-Spin.html` from v136tools. Its SHA-256 is `00e29d3dc74bdc1d4df3d473d7f5ac3d73db5808a7ef6c80ade330d879841096`. Use a fresh desktop Chromium session, offline, 1320 by 830 CSS pixels, reduced motion and the real browser clock. Use the normal UI. Set Survival, Strong, five previews, the maximum pace of 30 pieces per second, gravity off and practice off. Leave the real search deadlines enabled.

Start with **Flood, seed 2210001**. Stop after the millionth placement or an actual loss. On a legal loss, spend the remaining placements on Surge and then Pulse, always using that seed and reporting every outcome. The combined ceiling is a million placements. This is a test of one session on a known deal. The result cannot estimate the chance of surviving one million arbitrary deals. A single high score or a timing result on this computer cannot guarantee the same performance on a phone.

Use different seeds for short equipment checks. Retain attempts that fail. If the observer or host fails, report an interruption separately and fix the cause before restarting the same deal. Do not splice games or treat the last observation as a verified game. Do not select the most favorable recording.

## Measurement

* Listen for the game's completed-decision events and changes to the displayed piece count. Store at most a small block in the observer before writing it to disk. Save the board totals and heap reading at each boundary. Include the time to deliver and execute the moves. Exclude the one-time setup and final export from placement rate.
* Pause at the cap and use the ordinary replay download. Compare the decision counts to **Move analysis**. Distinguish late plans, provisional moves, interrupted searches and legal alternate landings.
* Verify the full recording with the shipping reader and a separate cell-based checker. Reconstruct the public bag, warning, rising rows and score. Re-solve the observed positions without a deadline. Check commands separately from landings. Compare Flood to the original recording up to the first different command, ignoring the earlier artificial timestamps.
* Keep the run alone. Use the local [resource limits](../resources/README.md) with everything on disk. Request an early stop below 8,192 MiB available for two consecutive samples, below 7,168 MiB once, above 1,536 MiB for the batch twice in a row or if the batch starts using swap. A memory stop is an interruption. Preserve completed observations and download the current recording when safe.
