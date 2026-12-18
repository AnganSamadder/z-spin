# Another chance at Climb

13 December 2026, 22:16 UTC. The 16 missed games from the [four-mode trial](../retry/README.md) are development examples now. Fifteen were Climb. The question is how many more we can recover using a different search **after** a player asks for a wider review and the existing wide search fails.

I set aside seeds 1580001 through 1581024 for a new Climb trial. The initial player and control are v83line with five visible previews, Survival, Strong, 800-piece maximum, reuse enabled, no timer. Save the control first. I will freeze the challenger using only earlier recordings. Compare the results only after the freeze.

The first review and every successful existing retry must stay identical, including the fork, replay fingerprint and commands. Any new save must differ on or after the last 144 turns, finish alive eight pieces past the loss, reload and play back through hand inputs and the independent rules checks. A game with no save counts as a miss. Report every miss to avoid implying impossibility. Check runtime separately. Even an unsuccessful scan must still be cancellable. No new work during live play.

## Selection at 22:34 UTC

I froze the [candidate](additional.patch) before reading any fresh game results. The existing retry gets first refusal. On a miss in Climb with five previews it next tries 46 fields with four-lock local search and an increasing price on remaining gray rows over the final five waves. A final search across survival modes tracks 88 fields with a two-lock lookahead. No pass sees an extra preview. The three attempts all have the same end condition and look back at most 144 turns. Progress and cancellation stay available throughout.

I selected these settings on the 16 earlier misses. The Climb pass saved six, and the last pass saved another four. I also tested keeping more lines only near the end and switching to the live Climb player partway through a scan. Neither earned a place here. The new checkpoint code is part of the candidate.
