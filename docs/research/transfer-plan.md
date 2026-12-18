# Can one policy handle several garbage rules?

The trained weights outperform the original Tempo policy on the local match rules. That gain may depend on delaying garbage with a clear or on the difficulty of digging unrelated holes. Freeze both policies and use a fresh 256 seeds, 125,001–125,256. Use the same pieces, initial seat assignments, width 12, depth 5, two seat orders, 350-round limit, corrected stationary hard drop and [spin scoring](versus-plan.md). Keep both planners unaware of pending rows. Change only how the referee raises garbage.

| Rule | If the player clears | Hole placement |
|---|---|---|
| `spin` | Wait | Independent draw per row |
| `spin-no-block` | Rise after canceling | Independent draw per row |
| `spin-column` | Wait | Same hole for every row in a rise |
| `spin-column-no-block` | Rise after canceling | Same hole for every row in a rise |

Each seat still consumes one hole draw per risen row. On a shared-column rise the first draw determines all holes and the other draws are discarded. The rise cap stays at six. Waiting and cancellation are separate. Every case cancels with that player's attack first.

Test the change in point share when **both** rules change, relative to the first row, on seeds with four valid games. Also report the two single changes against the first row, W–L–D totals, invalids, the fraction still alive at the cap and the average rows sent per piece. Pair by seed and use the same 95% bootstrap intervals as in [methods](methods.md). The key practical question is whether the trained policy stays above half on every individual challenge, and whether there are so many draws that the score has become uninformative. Each interval is descriptive. The four tests share seeds, and the rival is still the training opponent.
