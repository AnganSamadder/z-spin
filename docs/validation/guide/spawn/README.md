# Four doors

**Five rows are coming. How many empty rows do you need?**

Open **Replays → Two ways to play → Torrent · Four doors → Watch both**, or open `Z-Spin.html#four-doors`. Step one piece at a time.

1. Z goes right for a single on A. B holds Z and puts S at the wall. A has five empty rows and B has three. Pick a winner before going on.
2. Step to piece 72. A goes out. Even with Hold there were [51 distinct landings](../../rescue/wave/bag/README.md) and every one loses. B turns T under the lip, clears two lines and survives the rise with **no** free rows.
3. Open **Test the next piece**. Try I, O, J and L. Each has the space it needs in the middle of the top row. A piece can enter with blocks up to the ceiling elsewhere. Add one row. Now the stack overflows before the next piece can even appear. Reset and try a smaller wave.
4. Close the test and try **Beat A from piece 71**. Can you get further than B? The saved run only lasts to piece 74.

## Try your own board

During a Survival game, ask for **Hint → Move analysis**. Open **Test the next piece**. If there is a plan, pick a landing. This little board starts after that piece is placed and any lines have disappeared. Select a shape and change the rise between zero and seven. The diagram follows only the top of the field.

- A cyan line marks the ceiling. Crosses show exactly where an incoming piece hits the stack. A piece may extend above the visible field as it enters.
- A red line shows the cutoff on the board *before* an overflow. Any tile above that line would go over the ceiling.
- The initial number is the announced rise at this step. In Blind the exercise starts at zero with no intervening waves. Try your own guess. Raising this control never sends garbage or reveals the hidden schedule.
- If the next piece is visible or forced, the test uses only that piece. Otherwise it tries each piece the public bag still allows. A tick means the shape can enter. Pick it to check whether it can [land in view](entry/README.md) without a swap.

The first swap into an empty Hold consumes one more draw. Later swaps have no extra cost in previews. In the recording you see a Z and a T with S already held at the split. After B places S and T, four shapes are left. The exercise replays the recorded lock on a private copy. It shows all four possible pieces and leaves the actual draw unmarked. [Try a recording of your own](recorded/README.md) to see the actual draw, explore smaller waves and compare ways out.

For a live hint on this deal choose **Survival**, **Quick** and **one** preview. Open the pair at piece 70, choose **Open replay A** and take over. The second step of the plan tests the same four shapes. [Try two other rescues](../../rescue/wave/bag/README.md).

## How to check this lesson

[The change](lesson.patch) applies to [v127read](../../history/README.md). The browser and host checks use the real controls and recorded matches. From `tetris` in the final checkout, with its dependencies and WebAssembly installed, run the following.

```sh
node --require ./test/register.cjs --test test/spawn.test.cjs
for b in chromium firefox webkit
do
  ZSPIN_BROWSER="$b" node --require ./test/register.cjs --test \
    --test-concurrency=1 --test-name-pattern='Four doors|Move analysis uses|Plan preview|Check a spawn' \
    test/play/moments.cjs test/play/plan.cjs
  ZSPIN_BROWSER="$b" node ../docs/validation/guide/spawn/review.cjs "$HOME/spawn-review"
done
```

The [grid check](../../../../tetris/test/spawn.test.cjs) compares 57,344 cases with the independent rules. That's seven shapes, 1,024 top-row masks and eight rise settings. A separate case puts a tile well outside the spawn columns and pushes it over the ceiling. We also check every nonempty bag mask and the two real endings. All five tests passed.

The ten targeted site and file cases passed in each browser on Linux, including the one-move hint with no previews. On the original site the exercise was missing. The first build passed the small portrait tests, but on a phone turned sideways the extra row of controls could cover **Open replay B**. We reproduced this at 844 × 390 before changing the layout. The [additional checks](review.cjs) open the offline pair, try the four pieces and a losing wave, rewind the controls and take over the replay at 72. Each passed at six window sizes per browser. The records include [Chromium](chromium.json), [Firefox](firefox.json) and [WebKit](webkit.json). Small screens use browser emulation. A physical phone could differ.

All 504 Node checks passed in v129lesson. The new lesson plays two saved recordings from the [public bag experiment](../../rescue/wave/bag/README.md). It doesn't run a private engine to fill in missing answers. The diagram and the hint use the same public bag calculation.
