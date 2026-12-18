/** Compare both WASM engines, including the order used for breaking ties. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const base = path.resolve(process.argv[2]);
const pkg = (k) => path.join(base, k, 'wasm');
process.env.ZSPIN_WASM = pkg('beam');
const { random, write } = require('./replay.cjs');
const { skyline } = require('./ceiling.cjs');
const a = require(path.join(pkg('beam'), 'z_spin_engine.js'));
const b = require(path.join(pkg('rapid'), 'z_spin_engine.js'));
b.initSync({ module: fs.readFileSync(path.join(pkg('rapid'), 'z_spin_engine_bg.wasm')) });
const seen = createHash('sha256');
const summaries = {};
function compare(group, board, id, x, y, r) {
  const old = a.reachable(board, id, x, y, r);
  const now = b.reachable(board, id, x, y, r);
  assert.deepEqual(now, old, JSON.stringify([group, [...board], id, x, y, r]));
  const stat = (summaries[group] ??= { cases: 0, nonempty: 0, landings: 0 });
  stat.cases++;
  stat.nonempty += Number(now.length !== 0);
  stat.landings += now.length / 3;
  seen.update(JSON.stringify([Array.from(board), id, x, y, r, Array.from(now)]));
}
const board = new Uint32Array(40);
for (let id = 0; id < 7; id++)
  for (let r = 0; r < 4; r++)
    for (let x = -2; x <= 11; x++)
      for (const y of [-2, -1, 0, 1, 17, 19, 20, 35, 37, 38, 39, 40]) compare('edges', board, id, x, y, r);
for (const f of skyline()) {
  board.fill(0);
  f.heights.forEach((height, x) => {
    for (let i = 0; i < height; i++) board[39 - i] |= 1 << x;
  });
  for (let id = 0; id < 7; id++) compare('skyline', board, id, 4, id === 1 ? 19 : 20, 0);
}
const draw = random(0xc0de123),
  take = (n) => Math.floor(draw() * n);
for (let i = 0; i < 4096; i++) {
  board.fill(0);
  const height = take(22);
  for (let j = 0; j < height; j++) board[39 - j] = take(1023);
  compare('random', board, take(7), take(12) - 1, 17 + take(10), take(4));
}
write({ summaries, digest: seen.digest('hex') });
