# The game that ships

I set the following checks before choosing the last policies, 14 December at 10:19 UTC. The candidate studies each have their own acceptance rules. These final checks look for interactions and timing differences when people use the built game. No policy gets selected on these runs.

## Shipping build

Start from a disposable source copy without dependencies, generated WebAssembly or a browser bundle. Use the documented Node and Rust commands. Run native tests in debug and optimized mode, the ignored exhaustive case, both lints, the WebAssembly suite, TypeScript and the release build. Run the browser cases in Chromium, Firefox and WebKit, serially. Compare the standalone game with the one built in the working checkout. Keep any failures and describe fixes and repeats.

## Browser runs

Run [the live check](../../../tetris/bench/live.cjs) serially on desktop Chromium. Record two passes of the fast schedule in opposite order on separate seeds. Include the everyday four-pieces-per-second setting and a smaller sample with the browser's CPU slowed down. Try every style, the 40-line specialist and all six preview counts for Survival across the schedule. Every run includes startup and a real download. The checker looks for a valid replay and compares decisions against the same position without a timer. Count different but legal decisions separately from invalid commands. A shorter legal game still counts. Report failures separately if a run produces too few placements for timing statistics.

Use 2610001 and 2610002 for fast play. The everyday and slowdown checks use the first seed again. Speed samples end at the chosen limit, a win or a loss. Report startup, elapsed search, first and chosen answers, fallback use, interruption counts, input agreement and the slow tail of visible lock spacing where available. Keep the raw downloads. The clocks in an active browser include operating-system scheduling. Differences of a few milliseconds are descriptive. These checks cannot substitute for physical mobile testing.

