# The four-level one-lock forecast advanced

The [selection rule](../scripts/select.cjs) uses the smaller of two improvements, over unchanged play and over a constant prior under the same rule. Within one percentage point of the best value it prefers the smaller tree, then lower cost. The four-level one-lock policy qualified. Its minimum gain was 1.37 pp, within 0.78 pp of the 2.15 pp maximum. This second development round alone determined the choice.

| Forecast and rule | Points | Change vs base | Change vs prior | Change vs base on ordinary Tempo | CPU vs base |
|---|---:|---:|---:|---:|---:|
| Six levels, one lock | 65.17% | +1.56 pp | +2.08 pp | +1.82 pp | 1.018 |
| Four levels, one lock | 64.97% | +1.37 pp | +1.89 pp | +3.26 pp | 1.012 |
| Six levels, three locks | 65.95% | +2.34 pp | +2.15 pp | +3.13 pp | 1.058 |
| Four levels, three locks | 62.57% | −1.04 pp | −1.24 pp | +0.52 pp | 1.057 |
| Six levels, own danger | 66.80% | +3.19 pp | +1.89 pp | +2.60 pp | 1.015 |
| Four levels, own danger | 65.69% | +2.08 pp | +0.78 pp | +2.60 pp | 1.013 |

The mixture included 192 seeds against ordinary Tempo and 64 each against width 32, no continuations and Spin. Every seed used both seats for all ten arms. Selected versus base was +1.37 pp [−1.63, +4.43] with 412 wins, 174 draws and 182 losses. Selected versus the prior was +1.89 pp [−1.89, +5.66]. Against Spin, it fell 3.52 pp from a 97.66% baseline. Neither pooled interval supports a strength claim on its own.

There were no route failures or fallbacks in 2,981,058 verified locks and 10,131,499 commands over 7,680 games. See [all results by opponent](selection.json), [per-game records](selection.jsonl.gz) and [the frozen test](../plans/freeze.md).
