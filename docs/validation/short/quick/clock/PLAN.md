# Does it help to count quiet pieces?

Written at 04:51 UTC on 15 December 2026. In Blind survival the player gets no warning of the next rise. It can count how long the stack has stayed still. A rise can come 5 to 15 placements after the previous one. The number of unseen gaps, their location and the upcoming rise are private. On the fifth turn there is one chance in eleven of a rise. By the fifteenth, it is certain.

## One change, one control

Take the finished Quick Survival settings for two through five visible previews. Use the same version for all players. Keep root checks, beam width, depth, adaptive search, forecast of the next piece, charge for access to covered holes, queue and prices for reserve fixed for each preview count. No change to other profiles, other modes or the earlier two short-queue cases.

* **Stock** ignores the time since the last rise.
* **Count** adds the existing short-queue Strong penalty. Count the possible wave sizes from one through seven that overflow a projected field or block the next known spawn. Multiply by 600 and divide by the number of remaining equally likely arrival dates, rounding down. A projected step before the first or after the last possible date has zero cost. Stop at depth six. Earlier waves have no known holes to simulate. Use only the observed quiet count, the hypothetical placements and the visible pieces.
* **Flat** ignores the quiet count but puts a cost on the same high fields. Average the first arrival time over all possible ages in a long game. The residual chance of the first rise falling at step 1, 2, 3, 4 or 5 is 1/10 for each step. At step 6 it is 1/11. This gives a stationary reference, even though the age distribution of a short game can differ. Keep the same rounding. Only Count can ship.

## Fresh games

Use four short smoke deals on 2900001–4 at 96 pieces. Repair the harness if necessary. Freeze the code before the main block. Then use **2904001 through 2906048**, 2,048 deals. Play every preview count on every deal, cap 1,600 placements including the terminal piece. Rotate player order across deals. Start a new cache each game. Keep the seed away from the search. The independent pressure simulator may compare observations, but the clock handed to the search must come from observed events. Save the complete sequence hash, totals, end status and CPU time for each game. Require no invalid action, no interrupted search, no alternate execution and no disagreement with the independent grid. Run a single bounded test batch on the SSD, up to three workers at a time.

Primary comparison is Count against Stock, with secondary Count against Flat to test whether timing itself helps. Each seed contributes the mean length over the four preview counts. Use 24,000 paired resamples of whole deals with replacement, random seed 68265. Keep central 97.5% intervals for both comparisons. Include the shortest quarter of games, computed per player per preview count, capped finishes, worst individual changes and planner CPU per move. Describe individual preview differences without testing them separately.

## Decision

Apply the same decision to all four counts. Require a primary gain of at least 5%, a lower bound above zero against both Stock and Flat, a higher shortest-quarter mean than Stock, no count down by more than 2% and mean planner CPU per move within 110% of Stock. In any other outcome leave Quick alone. This experiment cannot unlock a second try for Flat or a preferred subset. Changes in the clocks on reproduction cannot override the original decision.

Before landing Count, check the shipping settings and planner responses against all Count games. Validate the offline files in Chromium with all four settings across eight further deals 2907001–8, 120 pieces each. Run at 30 pieces per second normally and with CPU time slowed fourfold. Require valid replays in both players, at least 29 median pieces per second overall in each condition and at most a one-point decline in the percentage of full decisions. Preserve failures, timings and reruns. Make no rating claim from the live sample.
