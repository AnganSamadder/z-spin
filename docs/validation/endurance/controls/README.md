# What counts as a tap?

An 81 ms tap could slide a piece all the way to the wall with a 90 ms repeat delay. If the key went down 15 ms after a frame, the old clock could charge 96 ms. I ran the [new tests](controls.patch) against [the ghost lesson build](../../survival/cup/README.md) before applying the changes. Two unit tests and fifteen browser cases failed.

The checks use a release build served on localhost and the same offline HTML file you can play. They exercise both keyboard and touch input.

| Reproduction | Change |
|---|---|
| Press a direction or soft drop between frames | Start that input’s delay at the press. Give a fresh piece its full lock time. |
| Wait for an answer on an impossible Last chance turn | Reject the losing provisional move before the next frame can spend it. |
| Close Settings with the keyboard, move, then press Space | Keyboard play moves focus back to the field. Tab navigation and deliberate button presses still work. |
| Pick a mode with extra options on a short screen | Keep the other choices reachable. |
| Start a game or mute sound in an older tab | Write only the affected settings. Keep unsaved changes for retry. |
| Leave a grounded piece to practice a ghost race, then return | Restore the original lock clock. |
| Change the keys for Retry, Hint and Step | Show the chosen keys on the buttons. |

The combined fixes passed 403 Node tests and 168 Chromium checks. Twenty focused cases also passed on Firefox and WebKit. The [puzzle checker](rescue-oracle.cjs) used the independent movement model. Of 211 starting positions for the last turn, it found 12 winners. It also checked 2,077 trials after inputs, including some that can reach the same position. All 122 winning trials still received a move. None of the other 1,955 received a losing hint.

## One more way to lose a setting

Open Settings in two tabs. In the first, move the queue slider to three. In the second, rebind Hard drop to F and save. Now save the first tab. I watched Hard drop revert to ↑. The [follow-up change](preferences.patch) only sends the difference from the opened draft. **Restore defaults** deliberately sends every field. If storage throws on read, keep the edit for another attempt. The remapping and reset test passed on all three browsers.

Each tab keeps the controls already in use until it reloads. The binding map is a single setting because assignments must be unique. Two tabs that both rebind keys can still overwrite each other. Storage reads and writes are separate operations. The tests cover successive saves. Physical touch devices were not tested.

## Check the fixes

Use [rebuild.sh](rebuild.sh) from a directory containing v80p. It creates v81h and v82r without changing the engine. With a compiled game and its dependencies, run the checks from that build’s project root.

```sh
cases="$PWD/docs/validation/endurance/controls"
cd tetris
PLAY66_RESCUE_POSES=1 node --require ./test/register.cjs --test "$cases/rescue-oracle.cjs"
npm test
npm run build
npm run test:browser
```

For a historical rebuild, set `cases` to this directory in the source checkout. Set `ZSPIN_BROWSER=firefox` or `ZSPIN_BROWSER=webkit` for the other two Playwright engines.
