# Try the last seven pieces

The Sprint recording uses 100 pieces for 40 lines. After piece 93 it has 36 lines. You have seven pieces to clear four more. Can you leave the board empty too?

1. Open **Replays → Play against a ghost**, select **40 lines · 25 seconds** and choose **Race the ghost**.
2. Choose **Back to replay**. Press **J**, or tap the piece count. Enter **94** and choose **Before**.
3. Set the speed to **¼×**, then choose **Race**. You have 1 minute 40 seconds for the full race, or seven seconds for the last seven pieces.
4. Choose **From piece 94** to start immediately. **R** sets up another try at the same piece. **Start from 1** switches back to the full race. Pause and choose **Back to replay** to inspect the original solution.

Any finished timed recording from 40 lines, Dig 10 or Dig 16 works. You can stop at the first piece where you hesitated and try a different plan. The score, line count, hold and queue belong to the position. The time and speed readouts count only your attempt. Practice never replaces a solo record.

## Which instant counts?

The previous piece's lock is the boundary, even if the replay is paused halfway through moving the next one. The first frame shows both players at that boundary. Pieces with identical timestamps then fall together as soon as the ghost clock advances. The target is the time from the boundary through the winning input, divided by the chosen playback rate and rounded up to the next whole millisecond. Time after the finish is ignored. If there is no time left, only the full race is available. The recorded input timeline stays intact.

The [change against v101wide](finish.patch) includes tests for all five rates, invalid starts, coincident timestamps, switching, retry, pause, a human finish and returning to the exact replay position. [The layout check](splits.cjs) opens a real standalone game and races the shipped Sprint example. It measures 17 windows from 320 × 568 through 1440 × 900, including a 550 × 310 landscape phone, at both starting lines. [Results](viewports.jsonl) cover Chromium, Firefox and WebKit in a desktop test harness. A physical phone may have different touch or browser chrome behavior.

From `tetris/` with the browsers and standalone build installed, run

```sh
node --require ./test/register.cjs --test test/race.test.cjs
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node ../docs/validation/ghosts/split/splits.cjs
  ZSPIN_BROWSER="$browser" node --test --test-name-pattern='timed split' test/play-browser.cjs
done
```

The layout check measures the visible bounds and tests each button at its center. A font can draw a few pixels outside its line box. The check allows visible vertical overhang on text when the box does not clip it. It still rejects overlapping boxes, clipped controls and buttons outside the field.

## One millisecond

The start of piece 17 in the Dig example gives you exactly one second to finish at normal speed. Lose by one millisecond in v104save and you hear a rising victory tune while the screen says **Ghost wins**. That happened because the game counted clearing the field as a victory for sound. The display compared your time with the ghost.

The [fix](audio.patch) has the game judge each race once by the same rules. Finish in 999 milliseconds to hear the victory tune. Take exactly 1,000 to hear the three-note tie. At 1,001 the notes fall. In an endurance race, the same check uses pieces survived. A top-out before a timed goal never counts as a win.

The test records the notes scheduled in Web Audio. It failed against the previous sound code on both the site and standalone game. After the fix, 24 focused tests passed across Chromium, Firefox and WebKit. This measures the audio commands. It cannot tell you how the tune sounds on a particular phone.

```sh
cd tetris
node --require ./test/register.cjs --test test/race.test.cjs
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node --test --test-name-pattern='Race sounds|Race a timed split|Outlast a Survival|Race a verified' test/play-browser.cjs
done
```
