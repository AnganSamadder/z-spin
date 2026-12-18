# Watch the away games

Open **Away.html** from either offline kit. On the first deal, choose **Late → Biggest send**. Inspect the orange L on turn 242. It clears a single line and sends 18 rows.

**First link** takes you back to turn 186. Watch **Chain** beside the field or step a few moves. A spin that clears, a four-line clear or an all clear adds a link. Late builds 19 links in 56 turns. A placement that clears nothing leaves the links alone. An ordinary single breaks the chain and releases the stored attack. On turn 242, the chain pays all 18 rows. The other side still gets a turn.

## Controls

This recording uses two boards. The left board is always the visiting Z-Spin player. The right board is Otto. The game uses [Otto's rules](../../README.md) for both players.

Choose a visitor and press **Play**. Change visitors to compare two moves on the same turn. The miniature boards show how both games ended. Switch back to return to the longer match if you go past the end of the shorter one. **First difference** takes you to the earliest turn where the visitors used a different piece or Hold, occupied different cells or earned a different spin. Two sets of inputs that reach the same result can count as one choice.

Select a deal, the hand-tuned or neural opponent, and whether the visitor moves first. A turn has one move by each player unless the first move ends the match. Pieces can lock every 15 frames for each seat. A game still going at 350 turns earns each side half a point. The player on the left may have to respond to a move on the right during the very same turn.

**At lock** lets you see the four occupied cells before a row disappears. The numbers show the result once the referee finishes that turn. Turn the option off to see what each player faced next, including rising garbage. Choose **Biggest send** to jump to the largest packet Z-Spin sent after cancellation. Tap a move below either board for the full sequence and a comparison of the two positions. All the keys come from the actual games. No engine runs in this page.

* Left and Right move by one turn. Hold Shift to step by ten. Home and End go to the start and finish.
* Space plays and pauses while the board has focus. Use the arrow keys normally inside a drop-down.
* To revisit a position, keep the end of the address, starting with `#`. Append it to another copy of this edition of **Away.html**.

The [two shortcuts](PLAN.md) choose examples in both directions. See [the whole sample](../README.md) for how often each visitor won. A different outcome after a split tells you where to start looking. The players may have made hundreds of further decisions after that move.

## From commands to colored cells

1. The [Rust reader](reader.rs) starts both players from the deal in the original simulator. It sends the original commands to that referee, checks each placement and emits the new occupancy, garbage markers, pending counts, both chain counters and the result for every turn.
2. The [packer](pack.py) checks the event hash, independently fills the four named cells, removes full lines and adds incoming rows from their actual gaps. It compares the resulting boards, queues and totals to the referee. It keeps only what is needed to reconstruct the game, including shape, offset, keys, spin and reward. The source game and all displayed turns get separate SHA-256 digests.
3. The [page decoder](tape.mjs) builds its own colored board. The [offline check](verify.mjs) reads the data from the HTML, re-creates all the intermediate rows and checks those digests and the totals. The [browser checks](browser.cjs) open the file offline and exercise navigation, both visitors, timing and small screens.

## Rebuild the page

Start with an extracted copy of the records and a build of the independent referee as described in [Reproduce the matches](../REPLAY.md). The verifier reads the original game records. It does not need either opponent, its weights or the learned patch. Use the pinned Rust workspace, Python 3.11 or later and Node 24. Run from the project root after building Z-Spin. Use an empty directory on disk for output.

```sh
view="$PWD/docs/validation/otto/learning/viewer"
dest=$(mktemp -d "$HOME/z-spin-away.XXXXXXXX")
bash "$view/build-reader.sh" "$work/source" "$dest/deps"
python3 -B "$view/pack.py" "$folder/results/main.jsonl.xz" "$dest/deps/reader" "$dest/main.json"
cd tetris
AWAY_SAMPLE="$dest/main.json" node --test "$view/tape.test.mjs" "$view/surge.test.mjs"
node "$view/build.cjs" "$dest/main.json" "$dest/Away.html"
node "$view/verify.mjs" "$dest/main.json" "$dest/Away.html"
for b in chromium firefox webkit; do
  ZSPIN_BROWSER="$b" node "$view/browser.cjs" "$dest/Away.html" "$dest/main.json" "$dest/checks"
  ZSPIN_BROWSER="$b" node "$view/steady.cjs" "$dest/Away.html" "$dest/checks/$b-steady.json"
done
```

The last step uses the same [browser installations](../../../../../README.md) as the game tests. Keep the pinned referee source separate. This folder contains our reader and the result of the match check. The standalone page contains the recorded games, UI, fonts and their notices.
