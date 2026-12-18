# From an article to a playable board

Open **Notes.html** beside **Z-Spin.html** in the extracted game kit. Press **/** to search. Try `2851101`. Choose **Replays**, open the 106-piece Blind game and try the last piece. The game starts in review with 105 pieces already played. Choose **Play from here**. Eleven landings get through this turn, even though only two of them clear a line.

Each recording has a short page with the board before the last move. Start at the beginning, try the last piece, or jump to a turn of your choice. **On the same seed** lists other recordings of the same mode and seed in the notes. Each is a separate game. The articles explain which settings and opponents differed. If you need the inputs, **Save the recording** gives you the original `.zspin` file.

The journal is in working order. Its early numbers describe the code at that point. Look at the linked experiment for the final decision. **Index** also lists the setup notes and plans. A link to a source file opens a small dialog with the path inside the source archive. References to other people's work open their sites and need an internet connection. The game, article search, board previews and recordings are local.

## Check the same finish line

Open **Move the finish line** in the notebook. The [underlying study](../targets/README.md) pairs the earliest measured Survival search with the release on four sets of 192 deals. Select a mode and either tap the plot or drag the slider. The minus and plus buttons or the arrow keys step one piece at a time. The menu below lists every deal where only one of the two players met that target. **Watch both** opens the side-by-side view in **Time-Machine.html** just before the first ending. Return to the notes to change the target or the seed.

## How it opens a recording

[build.cjs](build.cjs) reads the game guide, strategy manual, Markdown files under docs, and the original bytes of the linked recordings. It plays each recording through the game's own replay verifier, counts its turns and reconstructs the board just before the last one. Two-player examples have a separate board for each seat. The replay loader treats a simultaneous duel as one turn on two fields.

Both copies of a featured recording are compressed. One is in the notes for download. The other sits in an inert data element in the kit edition of the game. The first 24 hex digits of the SHA-256 digest name that element. The builder refuses duplicate names. A link carries just the identifier and an optional turn number or `last`. It can select only an included recording. If the app cannot find it, the regular starting screen remains in place. A bad turn or a failed replay check leaves the Replays menu open.

The two million-piece games have their own pages in **replays**. Opening one from the notes starts the game at the featured move. It checks all the inputs first, which can take a few seconds. You can save a copy from **Replays**. These pages keep both large games out of the main app and avoid opening a long line of raw data as text.

The address is read on a fresh load. Editing it during a run won't interrupt play. Starting another action during verification invalidates the earlier result. Opening a study uses the same checks as a file import. Play starts in review, and taking over counts as practice. No one needs to grant access to a folder or send a personal recording anywhere.

The regular app in `tetris/dist` works on its own with only the built-in lessons. Use the matching copy of **Z-Spin.html** alongside the reader for its recording links. To use a different copy of the game, save the recording and import it from Replays.

## Rebuild and test locally

Extract the source and evidence archives together. The builder reads both million-piece recordings from `dist/replays`. Start with the [game built](../../../../README.md) and its dependencies installed. The reader has a separate small dependency lock. Run from this folder in Bash. Point `OUT` at a new folder on disk. The builder writes the reader, the game and the two separate replay pages there. Place the other files of the game kit next to them for the film, Time Machine, [Away games](../../otto/learning/viewer/README.md), standalone research pages and the two million-piece downloads. Each full replay stays in the replays folder.

```bash
set -euo pipefail
here="$PWD"
root=$(realpath ../../../..)
mkdir -p "$OUT"
npm ci --ignore-scripts --no-audit --no-fund
node build.cjs "$root" "$OUT/Notes.html"
cd "$root/tetris"
for b in chromium firefox webkit; do
  ZSPIN_BROWSER="$b" node "$here/check.cjs" "$OUT/Notes.html" "$OUT/screens" "$root"
  ZSPIN_BROWSER="$b" node "$here/catalog.cjs" "$OUT" "$OUT/library"
  ZSPIN_BROWSER="$b" node "$here/check-targets.cjs" "$OUT/Notes.html" "$OUT/targets"
done
```

[check.cjs](check.cjs) checks article anchors, paths, sizes and the replay bytes in both pages. It follows the keyboard skip link, searches, navigates back, opens the journal, inspects sources and saves the first example from the Time Machine article. In a narrow phone layout and on desktop it follows all three ways to start that recording. It checks every article and recording page for horizontal overflow in Chromium at two widths.

[catalog.cjs](catalog.cjs) opens a fresh page for each bundled game and checks the jump to the final turn, input position, piece count, saved history and handoff to manual control. The game’s own [study tests](../../../../tetris/test/play/studies.cjs) exercise a made-up identifier, a corrupt recording, a missing turn, a fragment change after taking over and a delayed read that finishes after starting another game.

[check-targets.cjs](check-targets.cjs) needs **Time-Machine.html** alongside **Notes.html**. It checks the displayed counts and the list of qualifying seeds at all 3,204 settings, including the four starting positions at zero. It opens eight games, checks the two players, seed and piece, then plays the next move. The [counting script](../targets/audit.py) and [boundary tests](../targets/test_goals.py) reproduce the reference from the original study.

