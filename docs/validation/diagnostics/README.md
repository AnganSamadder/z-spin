# Can I reproduce the move I just saw?

**Yes for all 85 positions in the [offline test](positions-chromium.jsonl).** I checked 30 initial hints, 27 alternatives and 28 partly played moves. That covers 17 modes and 15 styles, with one opening per combination tested. Sprint only appears in 40 lines.

With a hint on screen, open **Move analysis → Copy position**. When the browser blocks access to the clipboard the game downloads a JSON file. From `tetris`, run `node bench/inspect.cjs path/to/position.json`. The report gives the cells, inputs and cleared rows. A false `preferred` is normal when you selected an alternative or continued to move the piece. Check `matches` for the commands of the selected move. A fresh search without a time limit can prefer another move.

I initially left the temporary Sprint profile off the list that the inspector accepts. The game worked, but the file failed with `Invalid position or search settings` in both the site and offline tests. The [repair](copy.patch) keeps Sprint exclusive to its mode. The regression exercises the normal export with clipboard access disabled and checks the file. It passed in headless Chromium, Firefox and WebKit, on the site and offline. A separate test reproduces a failed worker request. The [wider offline test](positions.cjs) ran in Chromium. The test uses fresh browser storage and never writes to the system clipboard.

## Why did the next piece go left?

The command-line branch finder tries different first landings, then lets Survival continue. It asked for a five-piece preview but didn't pass that count when choosing its search settings. It missed settings available only for a complete preview. On [The last drop](../../../tetris/public/runs/last.zspin) it moved left and turned twice on piece 56. The same board played by the full player called for hold, a wall shift right and a drop.

Across four saved alternatives, [eight of 29 follow-ups](branches-red.txt) disagreed with Strong on the same public position. [All 29 matched](branches-green.txt) after the change. The fifth case, Climb 246004, produced no alternative that outlasted the original within this particular search. That still leaves other lines open. The in-game rescue search has its own settings.

To repeat on the [tested build](v86tools.sha256), run these commands from the built `tetris` directory.

```sh
study=../docs/validation/diagnostics
node "$study/positions.cjs" file
node "$study/branches.cjs"
node --test bench/branch.test.cjs bench/inspect.test.cjs
node --test --test-name-pattern='Copy position downloads' test/play-browser.cjs
```

The patch applies to v86pre. The two builds differ only in the two command-line tools and their tests. `branches.cjs` also needs [the Climb recording](../rescue/climb-246004.zspin) next to the game sources. Results for later builds can differ when the player changes.
