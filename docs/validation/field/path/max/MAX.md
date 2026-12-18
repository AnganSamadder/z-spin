# Does the wider search help?

On the old Blind replay 1276136, I started the new player on 55 using the same public observation as the player that lost the game. With a full five-piece preview, Quick and Strong survived. Max repeated the loss. From the very first piece, both Quick and Strong lasted through 800. Max still lost on 55. The same fixed-work comparison on v77c showed the same pattern. This is a puzzle, not an estimate of which player is better.

Z-Spin at v109race uses two different field evaluators in this mode. Strong with five previews uses the younger fit and charges a twelfth of earlier field costs on the path to the selected field. Max uses the wider pre-existing search and the earlier evaluator. The difference has never been needed for a rules check. The first test is whether the newer evaluation also helps Max.

## Before the first fresh deals

At 08:40 UTC on 14 December I reserved 2560001–2560384 for Blind, 2,400 pieces per game. Play three configurations on the same v109race release WASM. Use five previews, Survival, full fixed work, ordinary adaptive search and fresh planner cache at each game. Run the stock Max and the stock Strong profiles. For the third, use Strong with width set to 80. Check the latter equals the Max configuration with the single fitted-cost option enabled.

The primary comparison is the width-80 player with and without fitted costs. Also report both against default Strong. Use 10,000 bootstrap samples of complete seeds. Accept a change to Max only if the mean gain's 95% lower bound exceeds zero, the early-loss quarter does not deteriorate, the game verifies every placement and uncached work per lock does not grow more than ten percent. Keep the 1276136 recording out of the selection. Report whether Max actually beats Strong across these seeds. For an accepted change check the browser worker against fixed work, shorter queues, Quick and unrelated settings. Any follow-up on Torrent gets its own separate test and decision.
