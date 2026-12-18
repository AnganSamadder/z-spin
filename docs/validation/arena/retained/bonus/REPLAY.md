# The combo test on another machine

Use the original [arena setup](../REPLAY.md) with Node 24.19.0 and Python 3.13. Set `V` to an absolute path containing [the extracted builds](../../../history/README.md) and install the dependencies in `v121sprint/tetris`. Set `RAW` to the absolute path of the release's `dist/evidence/retained` folder. Choose a new directory on disk for `OUT`. Allow space for both the compressed and unpacked files. Leave the reference build untouched.

## Check without either opponent

The first part runs in this folder with just Python and the local files. Each compressed row represents a game in one seating. The opponent codes are CC1 for the original Cold Clear and CC2 for Cold Clear 2. The labels `usual` and `flat` mean normal and reduced attack respectively.

```sh
set -eu
study="$PWD"
mkdir "$OUT"
sha256sum --check --quiet SHA256SUMS
python3 -B analyze.py | cmp - compare.json
python3 -B ../describe.py usual flat | cmp - details.json
```

Next, build a second copy of the host on disk. The [edit script](flat.py) checks the reference signatures, changes just two files in the copy and checks every other signed file in it. The copy shares npm dependencies via a symlink. The [controls](controls.cjs) exercise the scoring function, play real games up to their first change in attack and compare the two referees.

```sh
app="$V/v121sprint/tetris"
alternate="$OUT/flat"
python3 -B flat.py "$app" "$alternate"
python3 -B flat.py "$app" "$alternate" --check
node controls.cjs "$app" "$alternate" | cmp - controls.json
(cd "$RAW" && sha256sum --check --quiet "$study/raw.sha256")
cd ..
bash recheck.sh "$RAW/bonus.tar.zst" "$app" "$OUT/replay" bonus "$alternate"
for name in usual flat; do
  host="$app"
  if [ "$name" = flat ]; then host="$alternate"; fi
  node disputes.cjs "$host" "$OUT/replay" "$name" | cmp - "bonus/$name-disputes.jsonl"
  (cd "$host" && node "$study/../account.cjs" "$study" "$name") | cmp - "bonus/$name-points.json"
done
```

This verifies the archive, rebuilds the compact results, inspects disputes and checks actual attack, cancellation and pressure. The altered games require the altered host. Do not import them into the ordinary game. Even if the same pieces happen to land, the next rise may be different.

## Play a new series

Use the Linux setup and the exact [native builds and clock](../PLAN.md) from the preceding series. Set `NATIVE_CC1` and `NATIVE_CC2` to both executables. Pick the CPU the same way as the [previous trial](../REPLAY.md). We used logical CPU 17 throughout. Starting from the parent directory of this study, use the variables above.

```sh
export NATIVE_CC1 NATIVE_CC2 RAYON_NUM_THREADS=1
python3 -Bu series.py bonus "$app" "$OUT/new" "$OUT/tables" --flat "$alternate"
python3 -Bu series.py bonus "$app" "$OUT/new" "$OUT/tables" --flat "$alternate" --check
```

The second command verifies the games from the first one. A fresh timed series can change even with the same seeds. Only the stored histories can reproduce the recorded comparison exactly. The driver and checker require the original hashes and clock settings. If you change them for a different question, keep those results separate.
