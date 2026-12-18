#!/bin/bash
# Requires an independently installed, caller-supplied Cold Clear or Cold Clear 2 console bot.
# First argument must refer to a new directory. Run from the Z-Spin root or set ZSPIN_ROOT.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dest=$1
start=${2:-101}
count=${3:-256}
ms=${4:-8}
mode=${5:-cold}
bot=CC2
if [[ -n "${ZSPIN_CC1:-}" ]]; then bot=CC1; fi
mkdir "$dest"
for spec in dig10:150 dig16:150 storm:200 pulse:350 clean:500; do
    sc=${spec%:*}
    limit=${spec#*:}
    echo "Running $mode $sc x $count at $ms ms" >&2
    node "$here/cc2.cjs" "$sc" "$start" "$count" "$limit" "$ms" "$mode" > "$dest/$sc-$bot.tmp"
    test "$(wc -l < "$dest/$sc-$bot.tmp")" -eq "$count"
    mv "$dest/$sc-$bot.tmp" "$dest/$sc-$bot.jsonl"
done
