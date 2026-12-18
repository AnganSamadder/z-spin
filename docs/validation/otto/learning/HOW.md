# A better prediction can pick a worse move

In the opening round, three versions of the guest got a better estimate of the future and lost badly. The model looking six pieces ahead is a good example. It cut the prediction error from 388.11 to 347.22. In 64 games it earned 9½ points. The player it was trying to improve earned 25.

## An unfinished attack

Say you're in the middle of a streak. You can send a few lines now, build something bigger, or spend the next piece digging out a hole. Forty points per line sent gives the first option a price. What should the player charge for leaving the hole or pay for a streak it might never cash in?

I saved [Strata's](../strata/README.md) public board and the commands it actually played on 48 deals against Otto, each against both evaluators in both seats. For the first 36 deals I asked how much the original estimate missed by. I kept twelve deals back to see whether the correction could predict a continuation it had never seen. Every version used the same recorded games.

The [feature list](terms.py) has 35 numbers from the position and seven for Hold. It covers the surface, height, open space, covered cells, the two stages of incoming garbage, the current clear streak and the attack stored in an unbroken chain. The visiting player gets five previews. The fitted terms have no access to the next bag, future gaps, the opponent's identity or the seed.

## How we made a target

For the 18-turn model, start with the old player's estimate of its board 18 placements later. Work backwards, multiplying by 0.96 at each turn, adding 40 per row generated and subtracting 16 per row used for cancellation. Subtract the mean reward per turn on the training games. A game that ends before we can see that board gets 320 for a win or −420 for a loss. Ignore the last 18 starting positions of a capped draw. Subtract the estimate at our starting position. The remainder is the error we would like to predict.

The shorter model stops after six moves and uses 0.94. The third stops after 14, uses 0.95, deducts 24 per canceled row and adds six for each of the first twelve rows of a packet beyond seven sent. The targets have different spreads. Compare errors within a row of this table.

| Prediction target | Original error | Half correction | Full correction |
|---|---:|---:|---:|
| Six moves | 388.11 | 348.04 | 347.22 |
| Eighteen moves | 429.44 | 384.41 | 386.99 |
| Send a large packet | 420.62 | 374.21 | 373.37 |

These are root mean squared errors in internal evaluation points on the twelve held-back deals. Each prediction gets an offset estimated on the training deals. The error includes the effect of converting the correction to integers and limiting the board term to ±240. [The fitting code](learn.py) uses ridge regression. The [training record](data/fit.json) gives the means, time windows, sample counts and weights. The [actual corrections](data/models.json) use integer coefficients. In the 18-turn fit, 33,077 positions went into training and 11,456 into checking. Several positions come from each game, with overlapping views of the future. Treating them as independent games would give a misleading estimate of uncertainty.

For an example of a correction, look at [Late](data/late50.patch). The field weights are in 128ths. It adds the weighted fields, divides once, rounds toward zero and limits the total. A separate term prices the piece left in Hold. I checked all six compiled changes against [the expected corrections](data/checked-prices.json) on each of the 45,703 public positions, including the ones too close to a draw to label. The player performs a small number of integer operations during search. It needs no model server or weight download.

## Play the moves

[The plan](PLAN.md) gave everybody the same first 16 deals, both seats and both opponents. The three eligible leaders then got 32 more deals with a fresh control run. Wins earn one point. Draws earn half. The third column is the number of first placements that changed on a separate [set of 300 identical inputs](fixed.cjs). The CPU column covers the same games as the points shown, using both rounds for the finalists.

| Visitor | Fraction of fit | Moves changed | Points / 64 | Points / 128 | CPU per decision relative to Strata |
|---|---:|---:|---:|---:|---:|
| Strata | 0% | 0 | 25 | 47 | 1.000 |
| Six | 100% | 85 | 9.5 | — | 1.158 |
| Six | 50% | 53 | 21.5 | 51.5 | 1.124 |
| Late | 100% | 79 | 8 | — | 1.088 |
| Late | 50% | 51 | 28 | 57.5 | 1.072 |
| Send | 100% | 81 | 5 | — | 1.153 |
| Send | 50% | 51 | 26.5 | 49.5 | 1.083 |

The full Send correction was the better of the two Send predictions. It also changed 81 of 300 first decisions and scored just five points. These predictions answer what usually followed when **Strata** played the rest of the game. After a change, the challenger can steer itself into unfamiliar positions, pursue a chain the teacher would have dropped, or face a different counterattack. The prediction exercise cannot say which of those caused a particular loss.

Only half-strength Late and Send passed all the second-round checks. Late earned 85½ of 192 points across both rounds to Send's 76. Strata earned 72. We [froze Late and Strata](data/lock.json) before playing on the new deals. Those games alone determine the [recommendation](README.md).

[First round](data/screen-choice.json) · [Second round](data/select-choice.json) · [First choices](data/first.json) · [Reproduce the study](REPLAY.md)
