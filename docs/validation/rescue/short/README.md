# What can you guarantee without a preview?

**Pressure review now works with the next queue hidden.** Import a pressure game, set the number of previews to zero in the settings and open **Pressure**. Find the first move with a small margin and try to improve it. With no preview, the review can promise one move. It can look two moves ahead with one preview. It never uses a piece from beyond the selected window to recommend a move.

The number is the guaranteed rise the recorded position can take under the review's test, up to seven rows. It checks a visible lock, the resulting surface and a legal spawn. If the next piece is unknown, every piece left in the public bag must fit. Crossing a bag boundary can put all seven back in contention. A drill can show one example from the limiting spawns. That example is a test case, not a prediction.

**A regression from Burst 19** illustrates why advice and grading use different information. Drop seven times. On piece eight, hold, tap right and drop. The eighth placement was an L that the player had only just seen. The old calculation allowed that L to appear again immediately. The seventh row looked unsafe. The corrected grade is seven. Advice for the initial position still has no access to the replacement. The [host tests](../../../../tetris/test/pressure-review.test.cjs) keep both sides of that distinction.

The [patch](pressure.patch) runs a separate replay check. Live rescue still needs enough publicly visible pieces to prove its whole route. The engine combines spawn masks for the top rows to avoid replaying the same test separately seven times. The original strict comparison is preserved.

| Independent check | Positions | Outcomes checked | Route steps checked |
|---|---:|---:|---:|
| [Replay, variable previews](solver-guard.json) | 8,745 | 10,155,106 | 19,971 |
| [Strict live contract](solver-strict.json) | 8,767 | 18,304,930 | 25,709 |

The tests use a separate grid traversal. The [layout log](viewports.jsonl) covers 60 browser, size and preview combinations. Each inspected the opening, a late turn and the end of the same recording. The [price check](price.cjs) tests a corpus of 600 requests per queue length against an earlier WASM build. Zero-length timings and machines under load make the [samples](price.jsonl) unsuitable for estimating a user's waiting time.

## Reproduce

From a built `tetris` directory, run each command separately. The project test instructions cover browser installation.

```sh
study=../docs/validation/rescue/short
node test/oracle/review.cjs 10000 guard
node test/oracle/review.cjs 10000 strict
node --require ./test/register.cjs --test test/pressure-review.test.cjs
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node "$study/check.cjs"
done
node bench/inspect.cjs --pressure --previews 0 ../docs/validation/rescue/climb-246004.zspin
```

For the historical check, apply the patch to v93ghost and rebuild both the engine and the game. [Version history](../../history/README.md) explains how to reconstruct the snapshots.
