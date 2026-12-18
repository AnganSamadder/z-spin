# Race your best finish

Finish a solo run in 40 lines, Dig 10, Dig 16 or any of the seven survival modes. Open **Replays → Play against a ghost**. Your fastest saved time or longest finished survival game for that mode stays in the list after it leaves Recent runs. Choose **Beat my time** or **Beat my run**. You can also save a copy.

In survival the two boards share the same deal and waves. The ghost plays one turn when you place one piece. You win by surviving the turn on which it lost. A failed hold counts as a final turn even though nothing locked. Timed challenges use the timestamp of the winning input. Time spent reading the result does not count. Ghost contests are practice, so a win cannot replace your unassisted record.

You can also [race just the finish](split/README.md). Try the last seven pieces of the 40-line ghost at quarter speed.

## Local storage

The feature keeps one manual finish per eligible mode, up to 40,000 characters apiece. Longer recordings try the compact format. Very long runs can still appear in Recent runs or be saved to a file without becoming a personal ghost. A longer unfinished game can improve a survival score but cannot provide an ending to race. Older saved scores have no associated ghost until you complete another game.

There is no upload or account. Another tab's better finish wins on refresh. If adding a finish would exhaust storage, Z-Spin retries the original recent runs, scores and older ghosts. A temporary ghost stays available to save from this tab. Writes from two tabs at the exact same instant can still race. Browsers can restrict or isolate storage for local files.

The picker checks the replay and its identity before launching or saving. A stale target, a missing ending or an engine-assisted recording cannot start a manual ghost. The file contents are local and editable. Use these checks for practice. A public leaderboard would need a trusted referee.

## Verification

The [change](personal.patch) applies over v92live. I ran the [game and storage tests](../../../tetris/test/personal.test.cjs) and [browser exercises](../../../tetris/test/play/timing.cjs) on the [combined build](v93ghost.sha256). The browser tests play an actual Dig 10 finish, displace it from the last three games, download the same inputs, beat its time, and return to the original board. A second test beats the player's Survival finish, reloads with a conflicting target and checks that a bundled ghost still works. Both flows passed on the site and in the standalone file in Chromium, Firefox and WebKit.

I caught a clipped Blind label in the first mobile layout. The shorter name and full goal above the picker fit a 320-pixel screen. [Layout readings](viewports.jsonl) cover 30 cases in three browsers. These are headless desktop engines with simulated smaller screens. From the built `tetris` directory run these checks with each browser available.

```sh
node -r ./test/register.cjs --test test/personal.test.cjs test/records.test.cjs
node --test --test-name-pattern='your own timed|your own survival|Every bundled ghost' test/play-browser.cjs
node -r ./test/register.cjs ../docs/validation/ghosts/check.cjs
```
