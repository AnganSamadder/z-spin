'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { testRise, recordedSpawn } = require('../src/modules/wasm/Spawn.ts');
const { entryPath } = require('../src/modules/wasm/Route.ts');
const grid = require('./oracle/reference.cjs');

function load(name) {
  return Replay.read(
    readFileSync(require.resolve('../public/runs/ceiling-' + name + '.zspin'), 'utf8'),
  );
}

test('the same J can enter both boards, but only one has a legal visible lock', () => {
  const a = load('slide'),
    b = load('turn');
  assert.equal(a.firstDifferentPiece(b), 337);
  assert.deepEqual([a.turnCount, b.turnCount], [338, 340]);
  for (const [i, recording] of [a, b].entries()) {
    const d = recording.seek(recording.length).fingerprint();
    const scene = recordedSpawn(recording, 337);
    const rows = scene.rows.slice();
    assert.equal(scene.actual, 'J');
    assert.equal(scene.rise, 6);
    assert.ok(testRise(rows, 'J', 6).fits);
    const proof = entryPath(scene.rows, 'J', 6);
    const route = proof?.commands ?? null;
    assert.deepEqual(proof?.landing, i ? [203, 204, 205, 215] : undefined);
    assert.deepEqual(route, i ? ['rotate_180', 'hard_drop'] : null);
    assert.deepEqual(scene.rows, rows);
    const real = recording.seek(recording.locks[336]).rounds[0];
    assert.equal(real.headroom, 0);
    assert.equal(real.last.lock.clearedRows.length, 1);
    const next = recording.seek(recording.locks[337]).rounds[0];
    assert.equal(next.status, i ? 'playing' : 'hidden');
    if (route) {
      for (const cmd of route) assert.ok(real.apply(cmd));
      assert.deepEqual(real.state.board, next.state.board);
    }
    assert.equal(recording.seek(recording.length).fingerprint(), d);
  }
});

test('overflow, collision, a trapped square and a visible lock on the ceiling are different', () => {
  const a = new Uint16Array(40);
  for (const kind of grid.kinds) {
    assert.deepEqual(entryPath(a, kind, 0)?.commands, ['hard_drop']);
    assert.deepEqual(entryPath(a, kind, 7), { commands: ['hard_drop'], landing: null });
  }
  a[20] = 1023 ^ (1 << 4) ^ (1 << 5);
  a[21] = 1022;
  assert.ok(!testRise(a, 'O', 0).blocked.length);
  assert.equal(entryPath(a, 'O', 0), null);
  assert.equal(entryPath(a, 'I', 0), null);
  a[20] = 1023 ^ (15 << 3);
  assert.deepEqual(entryPath(a, 'I', 0), {
    commands: ['hard_drop'],
    landing: [203, 204, 205, 206],
  });
  assert.equal(entryPath(a, 'I', 1), null);
});

// Compare the new shortcut to a full grid traversal down to the floor.
// The bottom rows have real holes that the entry probe does not know.
test('entry witnesses agree with independent movement and never need a new garbage gap', () => {
  let state = 70223;
  const rnd = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
  let visited = 0,
    trapped = 0,
    shifted = 0;
  for (let i = 0; i < 192; i++) {
    const rise = rnd() >>> 29;
    const rows = new Uint16Array(40);
    for (let y = 20 + rise; y < 40; y++) rows[y] = (rnd() >>> 16) % 1023;
    const after = new Uint16Array(40);
    after.set(rows.slice(20 + rise), 20);
    for (let y = 40 - rise; y < 40; y++) after[y] = 1023 ^ (1 << rnd() % 10);
    for (let k = 0; k < 7; k++) {
      const type = grid.kinds[k],
        spawn = grid.spawn(type);
      const proof = entryPath(rows, type, rise);
      const route = proof?.commands;
      const fits = grid.fits(after, spawn);
      let locks = [];
      if (fits) {
        const input = {
          rows: after,
          queue: [k, (k + 1) % 7],
          canHold: false,
          held: -1,
          rotated: false,
          ...spawn,
          incoming: 0,
          warning: null,
          bag: 127,
        };
        locks = grid.enumerate(input).filter((p) => !p.hidden);
        if (!locks.length) trapped++;
      }
      assert.equal(!!route, !!locks.length);
      if (route) {
        if (route.length > 1) shifted++;
        assert.equal(route.at(-1), 'hard_drop');
        let p = spawn;
        for (const c of route) {
          assert.notEqual(c, 'hold');
          const next = grid.move(after, p, c);
          assert.ok(next || c === 'hard_drop');
          p = next ?? p;
        }
        assert.ok(grid.ids(p)[0] >= 200);
        if (proof.landing) assert.deepEqual(proof.landing, grid.ids(p));
        assert.ok(locks.some((l) => String(l.squares) === String(grid.ids(p))));
      }
      visited++;
    }
  }
  assert.equal(visited, 1344);
  assert.ok(trapped > 0 && shifted > 0);
});
