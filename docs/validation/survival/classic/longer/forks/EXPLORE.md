# Move the wave

[Open The next wave](the-next-wave.html) in a browser. No server or network is needed. Select **Try +5 on #196** on the first board. Watch A and B through the rise, then click **Switch draws** and play it again. Same board. Same warning-free decision. Same five rows on piece 196. The side that lives changes.

## How to read it

The left board takes the earlier engine's move. The right takes the new one. From there both use the same Strong player with five previews and a fresh cache. Play, pause, step or drag the timeline to see which rows clear before the floor rises. The two searches can use Hold differently.

Each square in the grid sets the size and arrival of the first wave. We try every pair consistent with how long the field has been quiet, including every size from one to seven. The symbol tells you which sides last through 40 placements. The selected square has a border. Tap it or move around the grid with the arrow keys. **Reset** returns to the timing and size that occurred on the actual deal and selects **Recorded**.

**Recorded** keeps the original hidden pieces, garbage gaps, and later intervals and sizes. Moving the first wave moves all later waves by the same amount. Changing its size consumes a different number of gaps. The same gap stream can then produce a different second wave. The rest of the branches need not match the original two [5,000-piece games](../README.md) because both players start a fresh search after the first move.

**Redrawn** keeps everything the player could see and changes the unseen future. The same redraw applies to both sides and every square on that grid. The choices came from the eight extra draws in the [first-move experiment](README.md). I chose them after seeing the outcomes. These four examples illustrate what can happen and have no weight in the estimate reported there.

| Seed | Draw | First wave in that sample, moves from the decision including this one | Rows |
|---:|---:|---:|---:|
| 2301236 | 7 | 11 | 5 |
| 2301107 | 4 | 5 | 2 |
| 2301144 | 1 | 5 | 5 |
| 2301180 | 6 | 3 | 5 |

**Mix** separates three things you couldn't see at the start. Check just the pieces and the holes. B locks too high on piece 225, its very last move. Check **Later waves** as well and it survives. Select **Watch this combination** to try that mix on any square. Each box uses the same second draw every time you check it. A combination without any boxes checked gives the original. Checking all three gives the full redraw. [What happened to the 69 possible first moves?](hole/README.md)

All three controls preserve the selected wave. For the recorded and redrawn sources, the corresponding sample must reproduce both original outcomes, including command counts and digests. Each of the six other combinations must match its [separate replay](hole/swap.json) at the chosen example. The [generator](explore.cjs) checks those squares and reconstructs every board from the final occupied cells, cleared rows and new gaps. The [browser test](test-wave.cjs) hashes each sequence reconstructed by the viewer and compares it with the generator's sequence from the actual game. The boards are recorded. Changing a choice loads the corresponding continuation. It never runs a hidden solver on your machine.

## Rebuild

Set `GAME` to the absolute path of a built v121sprint `tetris` folder with its test dependencies, browser binaries and fonts. Start here and choose a new absolute output path. The first command that invokes Node repeats all 2,464 pairs and can take a few minutes.

```sh
set -eu
p=$PWD
mkdir -p "$OUT"
cd "$GAME"
node "$p/explore.cjs" "$p/forks.jsonl.gz" > "$OUT/positions.json"
gzip -dc "$p/positions.json.gz" | cmp - "$OUT/positions.json"
node "$p/build.cjs" "$OUT/the-next-wave.html"
cmp "$p/the-next-wave.html" "$OUT/the-next-wave.html"
for b in chromium firefox webkit; do
  ZSPIN_BROWSER=$b node "$p/test-wave.cjs" "$OUT/the-next-wave.html" "$OUT" > "$OUT/$b.json"
done
```

We repeated the 20,306 pairs in the parent experiment before the final build. The summaries matched. The viewer packs the games with gzip and opens them locally with the browser’s DecompressionStream. It passed offline in [Chromium 158](checks/chromium.json), [Firefox 162](checks/firefox.json) and [WebKit 27.2](checks/webkit.json). Each browser reconstructed the same 176,501 placements across 2,464 pairs. We exercised the controls and checked layouts from 320 to 1,440 pixels wide in headless browsers with touch enabled. No physical phone was involved.

On the first board with five rows on 196, the recorded holes run through columns 8, 10, 1, 9 and 5, counting from the left. A has five rows free after the rise. B has four. The difference lasts through another three waves. B overflows at 220. On the chosen redraw, the gaps are in columns 8, 7, 1, 4 and 8. Both have four rows free after 196. At 222, A overflows and B survives with one row free. Choosing the first move can change which side survives even though the first wave itself kills neither side.
