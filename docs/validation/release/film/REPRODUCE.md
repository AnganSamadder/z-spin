# Rebuild One More Piece

Use the [source archive and game build](../build.md), the game kit and the evidence ZIP. The film maker reads the working tree. It never writes to the game or contacts an opponent. This run used Node 24.19.0, Python 3.13, uv, Bash, Chromium, FFmpeg 9.1 with libx264 and ffprobe on Linux. The browser scripts use the same Playwright installation as the game tests. The final MP4 depends on the renderer, codec, font library, recorded browser frames and speech synthesis. The exact checksums describe this build.

## Inputs

Extract the source and evidence so the two `Z-Spin` directories refer to the same project root. Extract the play kit separately. Place its `Time-Machine.html` in the project's top-level `dist` directory. The evidence archive already contains the four recordings in `dist/replays` and eight under `dist/evidence/piece-55`. The game itself builds in `tetris/dist`. The last scene uses the [live browser run](../clocked/README.md). The evidence archive supplies its replay. The source archive includes the verified continuation and the timing samples needed for the edit.

For the original timing use the optional `One-More-Piece-takes.zip` archive. It contains 155 synthesized lines, one shorter pickup, timing metadata and 13 captures of the game. It has no voice model. The archive's SHA-256 is `2b0e076575e61551130f1f09c6b18682f79ba6cd6b5a09ea2e4783772ecc18fd`. I made it with [archive_takes.py](archive_takes.py). Both setup and rendering check all 325 entries before use.

You can also record a new version. The two hosts use [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), with the local [ONNX weights and voice bank](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1). The model files are separate downloads. [prepare.sh](prepare.sh) accepts `--fetch` to download the two files and checks them against [model.sha256](model.sha256). To supply your own verified copies, place them in the film work folder and omit `--fetch`. Installing dependencies requires access to npm and Python packages or populated caches. All rendering runs locally.

The US narrator blends af_heart and af_bella. The British player blends bm_george and bm_fable. [voice.py](voice.py) sets the tempo and pronunciation, including a separate take for “Fits.” We isolated the first word of “Fits perfectly.” to get a clean, single syllable. [timing.py](timing.py) places the clips on a 60 fps timeline. Captions come from the corresponding lines of the script. No voice samples from the owner are needed.

## Build

Run one stage at a time on disk. Keep several GiB free. A full render writes over 290 GB of uncompressed pixels into a pipe. Saving every frame as a separate file would be expensive. [picture.py](picture.py) streams them directly into FFmpeg.

```sh
set -eu
export REPO="$PWD"
work=$(mktemp -d "$HOME/z-spin-film.XXXXXXXX")
cp -R docs/validation/release/film/. "$work/"
cd "$work"
export TMPDIR="$work/temp"
mkdir -p "$TMPDIR"
python3 -m zipfile -e "$REPO/dist/One-More-Piece-takes.zip" .
bash prepare.sh
bash make-film.sh
```

The example expects the optional takes archive under the project's `dist` directory. For a new reading, skip the extraction of the takes and use `bash prepare.sh --fetch` in a fresh directory. That path also photographs the game again. A fresh reading of the original ten chapters on the same desktop produced the same transcript and 215 cues but lasted 35,279 frames, one frame shorter. Fifteen clips changed length by up to 512 samples at 24 kHz. The browser snapshots can also differ as the game shows timing information.

[make-film.sh](make-film.sh) also accepts one or more stage names. Run them in this order.

| Stage | Work |
|---|---|
| `prepare` | Play recordings through the built host, check poses and rebuild the charts. Read the verified takes or capture the game and synthesize the voices from the verified model. |
| `titles` | Inspect the lettering on every frame and check the font coverage. Review any flags visually. |
| `picture` | Render the eleven chapters in order. Chapters with matching inputs and output hashes can be reused. |
| `sound` | Mix dialogue, [score](score.py) and [effects](foley.py) at 48 kHz. To keep the three stems, run `.venv/bin/python mix.py --stems --force`. |
| `assemble` | Join the coded pictures, add chapter marks, encode the stereo mix once, add English subtitles and check the result. |
| `companion` | Make the poster, the offline player and the illustrated edition from the same script and scene code. |

A partial run can restart from a completed stage. If you change the model or voice settings, use a fresh work folder. The [checks for the pictured cut](verify_cut.py) include specific events in the release. Revisit those checks and the [scene list](companion/scenes.cjs) if you change the timing. Keep the game kit’s font licenses with the offline pages.

## Verify

Compare the following from the work folder using the original takes. Skip the VTT comparison for a fresh reading. The picture check compares H.264 picture payloads independently of the rewritten colour metadata. The sound check compares two seconds near each end and the middle of each chapter against the lossless mix, one channel at a time. It also checks the decoded level and the silence during the simulated power cut.

```sh
cmp motion/index.json checks/index.json
cmp edit/One-More-Piece.vtt checks/One-More-Piece.vtt
cmp edit/One-More-Piece.txt checks/One-More-Piece.txt
.venv/bin/python verify_cut.py
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node play-ending.cjs
done
```

The ending test opens a fresh copy of the offline game for both branches. The first move uses **S X W** on the default keys. The other uses **C A W**. Both downloaded recordings must match the expected inputs and final digest.

## Kit layout

The full kit keeps `export/Watch.html`, the poster, transcript, VTT and MP4 together beside the game and [field notes](../reader/README.md). The smaller edition renames `export/Scenes.html` to `Watch.html`. Its illustrations are embedded. The [bundler](../bundle.py) includes both editions in separate ZIPs.

The player tests run with the network disabled. On Linux, the WebKit test browser needs an audio sink and GStreamer support for MP4, H.264 and AAC. This desktop lacked those optional components, so I supplied the relevant plugins from gst-plugins-good and gst-libav 1.28.9-3 in a private test directory. I checked their hashes against the package index and used a separate plugin registry. The page also has an illustrated fallback if the browser reports that it cannot decode this movie.

### Check the player and links

Build the game first. Extract the full and illustrated [kits](../kit.md) to different locations. Use the repository root as the working directory. Set `FULL` and `SHORT` to the extracted directories that contain **Watch.html**. Set `OUT` to a new directory for measurements and screenshots.

```sh
set -eu
export REPO="$PWD"
check="$REPO/docs/validation/release/film/companion/check.cjs"
mkdir -p "$OUT/without-film"
cp "$FULL/Watch.html" "$FULL/One-More-Piece.txt" "$FULL/One-More-Piece.webp" "$OUT/without-film/"
for browser in chromium firefox webkit
do
  export ZSPIN_BROWSER="$browser"
  node "$check" "$FULL/Watch.html" "$OUT" movie all
  node "$check" "$SHORT/Watch.html" "$OUT" read all
  node "$check" "$OUT/without-film/Watch.html" "$OUT" missing none
done
```

The test enables captions before starting, waits for an active cue and toggles the native text track. It visits each chapter out of sequence, checks the three optional pauses, opens the game on piece 55 and checks the recording links at the indicated moves. The two longest links open standalone game pages. The test checks the turn before piece 614,696 or 1,000,000, jumps to the end and uses the game's own download button. Each file must match its original SHA-256 digest. For the short challenge the test plays the last three moves with the keyboard and checks the score of 2,002.

The illustrated edition must have 43 pictures and all the dialogue. The test closes one picture and opens another in the same turn. A late close event used to erase the second picture.

A test with no decoder can use `unsupported none` on the full copy in place of `movie all`. That only checks the illustrated fallback. It says nothing about video playback. The separate `missing` test covers a browser with a decoder opening the page without the MP4.

