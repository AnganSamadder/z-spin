# One seed, two games

On seed 42, Twist made 46 twists in 200 pieces. Combo made one. Switch the measure to **Best combo** and the result flips. Combo cleared a line with 14 pieces in a row. Twist got two.

## Try the same deal

1. Open **Replays → Two ways to play → Compare styles**. The shortcut is `Z-Spin.html#compare-styles`.
2. Leave **Free play**, **Twist**, **Combo**, **42** and **200** selected. Press **Run comparison**.
3. Switch between **Twists**, **Z-spins** and **Best combo**. Of the 46 twists, 24 used a Z. Each twist requires a real rotation into a slot that prevents movement up, down or to either side, followed by a line clear. The game awards normal line points for these non-T twists.
4. Choose **Split** to find the first different input. Use the slider to move by piece. If one run ends first, its board stays put. Open either replay to practice from that position. Download it to keep a copy.
5. **New pair** keeps your settings. Change the seed to try a different deal. Or select **40 lines** and see if either player can finish on piece 100.

## Where to pause

| Piece | Watch for |
|---|---|
| 6 | [Twist](../../../../dist/replays/twist-42.zspin) makes its first clear with a Z. |
| 24 | [Combo](../../../../dist/replays/combo-42.zspin) hasn't cleared a line. Open replay B here. How many pieces can you clear with in a row? |
| 25 through 38 | Combo clears with every piece. These 14 turns give it the longest streak of the game. |
| 131 | Twist rotates an S into a triple. Practice at piece 130 to see how it fits. |

These [two recordings](seed42.jsonl) preserve this example if the engine changes. This is one deal. The [Twist study](../twist/README.md) looks at what happens over many of them.

## How it works

Both players start with the same piece stream. Hold can change which piece lands on a given turn. Both face the same wave schedule. They can dig through it at different rates. Only the local game knows the hidden queue and wave gaps. It sends each player a board and its normal public information, including five previews.

Each player gets its own worker at Strong, one at a time. That prevents one style from reusing search results from the other. The game checks every proposed move, plays the inputs, then reads the entire run back as a replay. The replay clock runs at four pieces a second. It tells you when the pieces land during playback. Device speed determines how long the comparison takes to prepare. Neither run can set a personal best.

## Checks

I ran [12 pairings](verify.cjs) on the standalone v111styles game in [Chromium](styles-all-chromium.jsonl), [Firefox](styles-all-firefox.jsonl) and [WebKit](styles-all-webkit.jsonl) on Linux. They cover all 11 solo modes in the selector, all 15 styles, all three limits, seed zero and the largest seed. Each browser reproduced the same 24 downloads, totaling 5,849 placements and 18,978 commands. The standalone game and the command-line benchmark agreed on every recording, with no alternate moves or network requests. The test checked all 14 readouts against the final boards and totals. The browser and benchmark use the same rules, so this checks that the UI plays what the benchmark measured.

[Layout checks](layouts.cjs) cover 16 viewport sizes at five points in the workflow, including a 320 pixel phone width and a 310 pixel landscape height. All 240 views passed across the [three engines](views/). Touch was emulated. These checks did not use a physical phone.

Run from a built `tetris/` directory with the project browser dependencies installed. For the exact archived results use v111styles. The [patch](trial.patch) starts from v110exits. Timing fields will vary.

```sh
lab=../docs/validation/styles/lab
node "$lab/seed42.cjs"
for browser in chromium firefox webkit
do
  export ZSPIN_BROWSER="$browser"
  node --test --test-concurrency=1 test/play/styles.cjs
  node "$lab/verify.cjs"
  node "$lab/layouts.cjs"
done
```

