# Public panels forecast attack timing

The six-level tree cut the error on next-lock sends by 54% against a constant prior. It also predicted upcoming bursts on held-out games. The longer forecast overestimated risk against two styles. These are forecast results. Match points determine whether to use them.

The training set contained 442,102 observations on both sides of 1,200 games. The held-out set contained 219,376 observations on both sides of 600 different seeds. A burst means at least three net rows leaving the rival field on one lock. Lower Brier loss is better. The meter is the rival's ready rows. Cadence and geometry each include the meter. The four-level model skips the generic drop enumeration.

| Forecast | Constant | Meter | Cadence | Geometry | Four levels | Six levels |
|---|---:|---:|---:|---:|---:|---:|
| Any gross attack next lock | .2430 | .2357 | .1515 | .1835 | .1402 | .1175 |
| Any net send next lock | .1997 | .1819 | .1188 | .1395 | .1074 | .0918 |
| Burst next lock | .0960 | .0916 | .0628 | .0686 | .0484 | .0389 |
| Burst within two locks | .1491 | .1435 | .1092 | .1114 | .0934 | .0805 |
| Burst within three locks | .1881 | .1817 | .1454 | .1474 | .1291 | .1183 |

The per-game average reduction in loss on any next send was .1064 with a 95% bootstrap interval of [.1047, .1080]. For a burst next lock it was .0582 [.0567, .0597]. Every seed has equal weight in these intervals. The table weights every observation equally.

| Six-level forecast | Predicted | Observed | Mean absolute bin gap |
|---|---:|---:|---:|
| Any next send | 27.47% | 27.58% | 0.22 pp |
| Burst next lock | 10.79% | 10.76% | 0.14 pp |
| Burst within two | 18.37% | 18.22% | 0.29 pp |
| Burst within three | 25.48% | 25.12% | 0.43 pp |

Averaging hides errors. For example, 12,306 cases with predicted next-burst probability .905 had observed rate .906, while a much smaller bin of 139 predicted at .320 had observed rate .460. The model also predicted a burst within three locks 16.57% of the time against Spin and 17.81% against Combo. Actual rates were 5.35% and 6.86%. Against previously unseen Tempo Max the corresponding values were 27.57% and 28.31%.

Predicting the number of rows got harder over time. With row counts clipped to six, mean squared error at the next, second and third locks was 0.625, 1.210 and 1.368. The constant model was near 1.52 at every horizon. See [all bins, per-style losses, sample counts and intervals](calibration.json), [fitted trees](models.json) and [methods](../methods.md).
