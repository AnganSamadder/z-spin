# Is the held piece worth half as much?

**Keep the current rule with five previews.** Halving the price of a held piece helped against an unusually harsh sequence of surprise rises. The change did not transfer to ordinary Blind survival.

The first [native trial](screen1.json) compared 20 alternatives with the same 48 seeds per case, including the original. Delaying the value of a hold, estimating how scarce the held shape is and changing the mix of hypothetical draws all competed. Halving the value won on the harder blind schedule with an extra 79 pieces before the cap. On four rows every seven moves, the original won and the same alternative lost 24 pieces.

I tried the one change on [256 fresh deals](check2.json) per schedule. Each row uses identical deals for both options. Intervals resample the pairs 5,000 times and are descriptive 95% intervals for each row.

| Schedule | Capped mean, original → half | Change | Longer / tied / shorter |
|---|---:|---:|---:|
| Harder surprise rises, 1,250 limit | 402.51 → 437.66 | +35.15 [+2.34, +66.75] | 117 / 53 / 86 |
| Ordinary Blind, 2,800 limit | 2,251.08 → 2,229.29 | −21.79 [−129.93, +84.71] | 52 / 143 / 61 |

The harder schedule sends two to seven rows. Its first wave arrives after five to fifteen placements and later waves arrive every five to twelve. Blind sends one to seven rows every five to fifteen placements. Neither shows a warning. These are simulated games, with an initial [parity check](parity.log) on six earlier games. This exploratory work does not change the [short-preview results](../../../short/reserve/README.md).

## Recheck

Unpack [the screen](screen1.tar.gz) and [the follow-up](check2.tar.gz) into a scratch directory with [study.py](study.py). From there run the following and compare with the two [screen](screen1-summary.json) and [follow-up](check2-summary.json) summaries.

```sh
python3 -c "import study; study.analyze('screen1'); study.analyze('check2')"
```

To regenerate games, start with a fresh copy of [v92live](../../../history/README.md) and use the scripts and plans in this directory. Run from its root. Set `TRIAL` to the absolute path to this folder, and keep both output directories empty at the start.

```sh
git apply "$TRIAL/native.patch"
cp "$TRIAL"/{study.py,screen1.json,check2.json} .
bash "$TRIAL/build.sh" screen
python3 study.py screen1 2
python3 study.py check2 2
```

The runner checks the binary hash before reusing an earlier batch. Timing varies. This test uses the native Rust harness and never interacts with the browser.
