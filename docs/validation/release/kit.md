# What to open

**For one game, open Z-Spin.html.** For the story behind the game, open Watch.html. Extract the ZIP first and keep the files together. No account, web server or internet connection is needed to play.

## Choose a download

| File | What you get |
|---|---|
| Z-Spin.zip | Game, film, illustrated transcript, journal, recordings and comparison tools. |
| Z-Spin-Play.zip | The same game and tools, with the illustrated version of the film. |
| One-More-Piece.mp4 | The film on its own. English captions and chapter marks are inside the movie. |
| Z-Spin-source.zip | Source and [build instructions](build.md), [release tests](verify.md), research, experiment scripts and [film source](film/REPRODUCE.md). |
| Z-Spin-evidence.zip | Additional recordings and data for reproducing the studies. Extract this at the same level as the source archive. Both unpack into a folder called Z-Spin. |
| Z-Spin-clock.zip | The browser’s million-piece download, per-move timings and [verification report](clocked/README.md). |
| One-More-Piece-takes.zip | Original audio takes and browser captures to [rebuild the edit](film/REPRODUCE.md). Extract these in a separate copy of the film folder. |

The game kits unpack into the same folder name. Choose one or give them separate directories to avoid mixing editions. Keep your own downloaded recordings outside the kit.

## Five things to try

1. **Try to outlast the engine.** Open the game, press **Replays** and pick **Play against a ghost**. Choose **Blind · The last drop**. Play one move with the same board and pieces the engine had.
2. **Make it explain itself.** Choose **Dig 16**, seed **42**. Press **Hint**. Open **Move analysis** and look ahead to the fifth piece. [Follow the buttons](../guide/README.md) under the ledge.
3. **Play the film.** In **Watch.html**, turn on **Pause on puzzles**. A button below the picture opens the position. In the illustrated edition, look under **Play along** in each chapter. Jump to **Nine hours later** to [try the last three moves](clocked/two-cells.md).
4. **Race two styles.** In **Replays → Two ways to play**, choose **Compare styles** and the default deal. [Start on piece 25](../styles/lab/README.md) to catch the first note of Combo’s run.
5. **Find a loss.** In **Time-Machine.html**, pick a deal in Blind where an older player won. Switch the two players and follow the same move on both boards. [Try deal 2830005](../history/generations/README.md) to see why six free rows can still lose.

## Look up a result

In **Notes.html**, press **/** and search by seed, style or experiment. Following a recording opens its own page. Choose a turn, open it in the game, then use **Play from here**. For a separate data file, the reader gives you a path in the source or evidence archive.

The two million-piece games have a separate shortcut each. Open **replays/one-million-flood.html** to try piece 614,696 or **replays/live-million-flood.html** to see the last piece on a real clock. Let the game finish checking the recording. Press **End** on its timeline, then **Play from here** to continue. On slower devices you can [start at the same board](clocked/two-cells.md) with a short recording. To load a raw `.zspin` file, choose **Replays** in the game.

To revisit a result, open [Move the finish line](targets/README.md) in the notes. Choose a piece and a deal, then press **Watch both**. The viewer starts one move before a player loses or finishes the dig.

**Away.html** follows games judged on a different field. You can inspect the moves in that viewer. The external engines and referee are separate projects. During practice in Z-Spin, a local player takes the opponent’s seat.

To check a downloaded kit on Linux, open its extracted folder and run `sha256sum --check --quiet SHA256SUMS`. This checks the files against the manifest inside the kit.

## Make both editions

For the standalone game, the [regular build](../../../README.md#build-from-source) is enough. For the kits, start with the source and evidence ZIPs extracted together and build the game. The steps below only repackage the film and the comparison tools.

* Set `FULL` and `SHORT` to the two extracted kit directories containing **Watch.html**. To use [your own film build](film/REPRODUCE.md), put its `export` directory in `FULL` and use its `Scenes.html` as the source of the short version.
* Set `PAGES` to the folder with **Time-Machine.html** and **Away.html**. The full kit contains both. To rebuild either one, see [Time Machine](../history/generations/REPLAY.md#rebuild-time-machine) and [Away](../otto/learning/viewer/README.md#rebuild-the-page).

From the project root, use Bash with Python 3.11 or later and Node 24. The [reader](reader/README.md) uses a separate npm lockfile. The following builds both editions in a new directory on disk.

```sh
set -eu
kit=$(mktemp -d "$HOME/z-spin-kit.XXXXXXXX")
d="$PWD/docs/validation/release"
mkdir "$kit/replays"
cp dist/replays/{one-million-flood,live-million-flood,combo-42,twist-42}.zspin "$kit/replays/"
cp "$PAGES"/{Time-Machine,Away}.html "$kit/"
cp "$FULL"/One-More-Piece.{mp4,webp,vtt,txt} "$FULL/Watch.html" "$kit/"
cp "$SHORT/Watch.html" "$kit/Scenes.html"
(cd "$d/reader" && npm ci --ignore-scripts --no-audit --no-fund)
node "$d/reader/build.cjs" "$PWD" "$kit/Notes.html"
python3 -B "$d/bundle.py" "$PWD" --dist "$kit" --only both
```

The [bundler](bundle.py) keeps the original research graphics inside pages with titles and mobile sizing. It checks every entry again after writing. Use the [player checks](film/REPRODUCE.md#check-the-player-and-links) on the extracted ZIPs to test the connection between chapters, notes and the game.

