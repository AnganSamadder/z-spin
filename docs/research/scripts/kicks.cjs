/** Diagnostic only. Load the external kick lists supplied with the S2 snapshot.
 * The physical landing, local spawn, geometry and orientation stay unchanged.
 * This program is never loaded by the match driver. */
'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { route, footprint } = require('./cc2.cjs');
const { fromGame, write, TETROMINOES } = require('./replay.cjs');
const { GameState } = fromGame('./src/modules/state/GameState.ts');
const { KICK_DATA_I, KICK_DATA_JLSTZ } = fromGame('./src/constants.ts');
const raw = JSON.parse(
  readFileSync(resolve(process.env.ZSPIN_S2_SOURCE, 'bot/cold-clear-2-s2/src/f14_compat/tables.json'), 'utf8')
);
const poses = readFileSync(process.argv[2] || resolve(__dirname, '../evidence/routes.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse);

function checkCells(kind) {
  const { shapes, pivot } = TETROMINOES[kind];
  const names = ['spawn', 'right', 'reverse', 'left'];
  const offset = kind === 'I' ? [1, 2] : [1, 1];
  for (const [i, name] of names.entries()) {
    const local = [];
    shapes[i].forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) local.push([c - pivot.c + offset[0], pivot.r - r + offset[1]].join(','));
      })
    );
    assert.deepEqual(local.sort(), raw.tetrominoCells[kind][name].map((p) => p.join(',')).sort());
  }
}
// Extract the actual rotation offsets from the pinned external Rust checkout.
// Native quarter-turn generation and the public reach table need not coincide.
function nativeQuarterOffsets() {
  const text = readFileSync(
    resolve(process.env.ZSPIN_S2_SOURCE, 'bot/cold-clear-2-s2/src/movegen.rs'),
    'utf8'
  );
  const section = text.slice(text.indexOf('const fn offsets('), text.indexOf('const fn kicks('));
  return ['Piece::I => match rotation {', '_ => match rotation {'].map((header) => {
    const start = section.indexOf(header);
    assert(start >= 0);
    const part = section.slice(start).split('},')[0];
    return ['North', 'East', 'South', 'West'].map((name) => {
      const raw = part.split('Rotation::' + name + ' => [')[1].split(']')[0];
      let tuples = Array.from(raw.matchAll(/\((-?\d+), (-?\d+)\)/g), (m) => [Number(m[1]), Number(m[2])]);
      if (raw.includes('; 5')) tuples = Array(5).fill(tuples[0]);
      assert.equal(tuples.length, 5);
      return tuples;
    });
  });
}
const offsets = nativeQuarterOffsets();
function alternate(state, move, changeQuarters, changeHalves, lift = 0) {
  const isI = move.location.type === 'I';
  const dst = isI ? KICK_DATA_I : KICK_DATA_JLSTZ;
  const src = isI ? raw.srs.i_kicks : raw.srs.kicks;
  const old = { ...dst };
  try {
    for (const name of Object.keys(dst)) {
      const [a, b] = name.split('->');
      if (Math.abs(a - b) === 2 ? !changeHalves : !changeQuarters) continue;
      // The public reach oracle first rotates in place. For a failed test it
      // adds dx and subtracts dy on its y-up board. Z-Spin uses y-up kicks.
      if (changeQuarters === 'native' && Math.abs(a - b) !== 2) {
        const table = offsets[isI ? 0 : 1];
        const raw = table[a].map(([x, y], i) => [x - table[b][i][0], y - table[b][i][1]]);
        // The first test turns about the native pivot. Express each subsequent
        // test relative to that first attempt in local, shape-grid coordinates.
        dst[name] = raw.map(([x, y]) => [x - raw[0][0], y - raw[0][1]]);
        continue;
      }
      const tests = src[a + b] || raw.srs.kicks[a + b] || [];
      dst[name] = [[0, 0], ...tests.map(([x, y]) => [x, -y])];
    }
    const result = route(state, move, true, lift);
    return result.seq || result.fault;
  } finally {
    Object.assign(dst, old);
  }
}
// Contrast a bounded proposal generator with first-legal rotation in the
// full physical board. This is diagnostic only. JLSTZ use three-by-three boxes with
// the same pivot before and after the coordinate conversion.
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
function testCeiling(state, move, limit) {
  const kind = move.location.type;
  if (!'JLSTZ'.includes(kind)) return undefined;
  const check = Physics.prototype.checkCollision;
  try {
    Physics.prototype.checkCollision = function (x, y, ...args) {
      return y < limit || check.call(this, x, y, ...args);
    };
    // Start a post-hold piece at the same normal origin for both comparisons.
    // Applying the bound to the local y=19 held spawn would block the hold itself.
    const sim = Object.create(state);
    sim.currentTetromino = { typeKey: kind, x: 4, y: 20, rotation: 0, shape: TETROMINOES[kind].shapes[0] };
    const path = alternate(sim, { ...move, hold: false }, 'native', true);
    return move.hold && path !== 'unreachable' ? 'hold,' + path : path;
  } finally {
    Physics.prototype.checkCollision = check;
  }
}
for (const { seed, swapped, selections, pose, move, board, height } of poses) {
  const state = Object.assign(new GameState(), pose);
  state.board = Array.from({ length: 20 }, () => Array(10).fill(null)).concat(
    board.map((row) => [...row].map((c) => (c === '.' ? null : c === 'g' ? 0x808080 : 1)))
  );
  checkCells(move.location.type);
  const cells = footprint(move.location).split('.').map(Number);
  const taken = (i) => i >= 400 || state.board[Math.floor(i / 10)][i % 10] !== null;
  assert.equal(cells.length, 4);
  assert(cells.every((i) => i >= 200 && !taken(i)) && cells.some((i) => taken(i + 10)));
  assert.equal(alternate(state, move, false, false), 'unreachable');
  write({
    seed,
    swapped,
    selections,
    height,
    kind: move.location.type,
    spin: move.spin,
    hold: move.hold,
    cells,
    quarters: alternate(state, move, true, false),
    halves: alternate(state, move, false, true),
    both: alternate(state, move, true, true),
    nativeQuarters: alternate(state, move, 'native', false),
    nativeAndHalves: alternate(state, move, 'native', true),
    raised: alternate(state, move, 'native', true, 3),
    freeAnchor: testCeiling(state, move, 0),
    boundedAnchor: testCeiling(state, move, 20),
  });
}
