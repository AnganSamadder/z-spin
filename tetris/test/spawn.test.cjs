const test = require('node:test');
const assert = require('node:assert/strict');
const reference = require('./oracle/reference.cjs');
const { TETROMINO_KEYS: kinds } = require('../src/constants.ts');
const { capacity, spawnLimit } = require('../src/modules/wasm/Escape.ts');
const { forecast, testRise } = require('../src/modules/wasm/Spawn.ts');

const code = (kind) => kinds.indexOf(kind);
const mask = (word) => Array.from(word).reduce((bits, k) => bits | (1 << code(k)), 0);
const targets = (...holds) => holds.map((hold) => ({ hold }));
const input = (queue, held = -1) => ({
  queue: Uint8Array.from(queue, code),
  held,
  bag: mask('IOJL'),
  warning: { in: 2, rows: 5 },
});

test('forecast spends exactly the public draws, including a late empty hold', () => {
  const info = input('ZST');
  const copy = structuredClone(info);
  assert.deepEqual(forecast(info, targets(false)), { kinds: ['S'], rise: 0 });
  assert.deepEqual(forecast(info, targets(true)), { kinds: ['T'], rise: 0 });
  for (const holds of [
    [true, false],
    [false, true],
    [true, true],
  ]) {
    const seen = forecast(info, targets(...holds));
    assert.equal(seen.rise, 5);
    assert.deepEqual(seen.kinds.slice().sort(), Array.from('IJLO'));
  }
  assert.deepEqual(forecast({ ...info, held: code('I') }, targets(true, true)), {
    kinds: ['T'],
    rise: 5,
  });
  assert.deepEqual(forecast({ ...info, warning: null }, targets(false, false)), {
    kinds: ['T'],
    rise: 0,
  });
  assert.deepEqual(info, copy);
});

test('one deduced draw can consume the end of a bag, never the next bag order', () => {
  const end = { ...input('T'), bag: mask('J'), warning: null };
  assert.deepEqual(forecast(end, targets(false)).kinds, ['J']);
  assert.deepEqual(forecast(end, targets(true)).kinds, kinds);
  assert.deepEqual(forecast(end, targets(false, false)).kinds, kinds);
  for (let bag = 1; bag < 128; bag++) {
    const seen = forecast({ ...end, bag }, targets(false)).kinds;
    assert.equal(mask(seen), bag);
    const field = new Uint16Array(40);
    field[23] = bag;
    assert.equal(
      spawnLimit(field, { ...end, bag }, 1).capacity,
      Math.min(...seen.map((k) => capacity(field, k))),
    );
  }
});

test('the spawn test and its highlighted cells match a shifted grid for every ceiling mask', () => {
  const field = new Uint16Array(40);
  for (let rise = 0; rise <= 7; rise++) {
    for (let row = 0; row < 1024; row++) {
      field[20 + rise] = row;
      const shifted = new Uint16Array(40);
      shifted[20] = row;
      for (const kind of kinds) {
        const before = reference.spawn(kind);
        const cells = reference.ids(before);
        const result = testRise(field, kind, rise);
        assert.deepEqual(result.cells, cells);
        assert.deepEqual(
          result.blocked,
          cells.filter((id) => id >= 200 && row & (1 << id % 10)),
        );
        assert.equal(result.overflow, false);
        assert.equal(result.fits, reference.fits(shifted, before));
        assert.equal(result.fits, capacity(field, kind) >= rise);
        assert.equal(field[20 + rise], row);
      }
    }
    field[20 + rise] = 0;
  }
});

test('a wall tile can cross the ceiling even when all four spawn cells are free', () => {
  const rows = new Uint16Array(40);
  rows[24] = 1 << 9;
  for (const kind of kinds) {
    assert.equal(testRise(rows, kind, 4).fits, true);
    const loss = testRise(rows, kind, 5);
    assert.equal(loss.overflow, true);
    assert.equal(loss.fits, false);
    assert.deepEqual(loss.blocked, []);
  }
});

test('Four doors preserves A’s failed single and B’s four clear entrances', () => {
  const { Replay } = require('../src/modules/logic/Match.ts');
  const { observe, occupancy } = require('../src/modules/wasm/Planner.ts');
  const { readFileSync } = require('node:fs');
  const open = (key) =>
    Replay.read(readFileSync(require.resolve('../public/runs/wave-' + key + '.zspin'), 'utf8'));
  const a = open('single'),
    b = open('spin');
  assert.deepEqual(a.seek(a.locks[69]).actions, b.seek(b.locks[69]).actions);
  const first = a.seek(a.locks[70]).rounds[0],
    second = b.seek(b.locks[70]).rounds[0];
  assert.equal(first.headroom, 5);
  assert.equal(second.headroom, 3);
  const replies = reference.enumerate(observe(first, 0));
  assert.ok(replies.every((r) => !r.lives));
  assert.equal(new Set(replies.map((r) => Number(r.hold) + '/' + r.squares.join(','))).size, 51);
  const g = b.seek(b.locks[71] - 1).rounds[0];
  const next = forecast(observe(g, 0), targets(false));
  assert.deepEqual(next, { kinds: ['I', 'O', 'J', 'L'], rise: 5 });
  const result = g.physics.performHardDrop();
  assert.ok(result.lock.spin);
  assert.equal(result.clearedLines, 2);
  const before = occupancy(g.state.board);
  const after = b.seek(b.locks[71]).rounds[0];
  assert.equal(after.last.rise, 5);
  assert.equal(after.headroom, 0);
  assert.equal(after.status, 'playing');
  assert.deepEqual(occupancy(after.state.board).slice(20, 35), before.slice(25));
  for (const k of next.kinds) {
    assert.ok(testRise(before, k, 5).fits);
    assert.ok(testRise(before, k, 6).overflow);
  }
  assert.equal(a.turnCount, 72);
  assert.equal(b.turnCount, 74);
  assert.ok(a.ended && b.ended);
});

test('Recorded entry checks the next piece after any hold and moves gray rows through a clear', () => {
  const { Replay } = require('../src/modules/logic/Match.ts');
  const { readFileSync } = require('node:fs');
  const { recordedSpawn } = require('../src/modules/wasm/Spawn.ts');
  const { occupancy } = require('../src/modules/wasm/Planner.ts');
  const open = (k) =>
    Replay.read(readFileSync(require.resolve('../public/runs/' + k + '.zspin'), 'utf8'));
  let clears = 0,
    moved = 0,
    holds = 0,
    blocked = 0,
    overflow = 0;
  for (const key of ['wave-single', 'wave-spin', 'last', 'spawn', 'climb-hold', 'climb-wall']) {
    const film = open(key);
    assert.equal(recordedSpawn(film, 0), undefined);
    assert.equal(recordedSpawn(film, film.turnCount + 1), undefined);
    const digest = film.seek(film.length).fingerprint();
    // Check every actual wave and selected ordinary locks. The independent
    // grid locks the pose on the command just before the recorded drop.
    for (let i = 0; i < film.locks.length; i++) {
      const cursor = film.locks[i];
      const end = film.seek(cursor).rounds[0];
      const e = end.last;
      if (!e.rise && i > 8 && e.status === 'playing' && i % 19 !== 0) continue;
      const shot = recordedSpawn(film, i + 1);
      if (e.status === 'hidden') {
        assert.equal(shot, undefined);
        continue;
      }
      assert.equal(shot.rise, e.rise);
      const before = film.seek(cursor - 1).rounds[0];
      const active = before.state.currentTetromino;
      const occupied = occupancy(before.state.board);
      const gray = Array.from(before.state.garbage);
      const spawn = { ...active, type: active.typeKey };
      const drop = reference.move(occupied, spawn, 'hard_drop') ?? spawn;
      const ids = reference.ids(drop);
      assert.deepEqual(
        ids,
        e.lock.cells.map(({ x, y }) => 10 * y + x),
      );
      for (const id of ids) occupied[Math.floor(id / 10)] |= 1 << id % 10;
      for (const row of e.lock.clearedRows) {
        occupied.copyWithin(1, 0, row);
        occupied[0] = 0;
        gray.splice(row, 1);
        gray.unshift(0);
      }
      if (e.lock.clearedRows.length) clears++;
      if (gray.some((v, y) => v !== before.state.garbage[y])) moved++;
      assert.deepEqual(shot.rows, occupied);
      assert.deepEqual([...shot.garbage], gray);
      const actual = before.state.nextTetrominoQueue[0].typeKey;
      const result = testRise(shot.rows, actual, e.rise);
      const keys = film.seek(cursor).actions.slice(film.locks[i - 1] ?? 0);
      if (keys.some((k) => k[3] === 'hold')) holds++;
      if (e.status === 'overflow') {
        assert.equal(shot.actual, undefined);
        assert.ok(result.overflow);
        overflow++;
      } else {
        assert.equal(shot.actual, actual);
        assert.ok(shot.kinds.includes(actual));
        assert.equal(result.fits, e.status === 'playing');
        if (e.status === 'blocked') {
          assert.ok(result.blocked.length);
          blocked++;
        }
      }
    }
    assert.equal(film.seek(film.length).fingerprint(), digest);
  }
  assert.ok(clears && moved && holds && blocked && overflow);
  assert.equal(recordedSpawn(open('keep'), 1), undefined);
  assert.equal(recordedSpawn(open('cc1-left'), 1), undefined);
});
