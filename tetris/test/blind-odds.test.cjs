const test = require('node:test');
const assert = require('node:assert/strict');
const { TETROMINO_KEYS: kinds } = require('../src/constants.ts');
const { blindOdds } = require('../src/modules/wasm/PressureReview.ts');
const oracle = require('./oracle/reference.cjs');
const code = (k) => kinds.indexOf(k);
const bits = (letters) => Array.from(letters).reduce((a, k) => a | (1 << code(k)), 0);

function position(age, y = 24, mask = 1) {
  const rows = new Uint16Array(40);
  rows[y] = mask;
  const input = {
    held: -1,
    bag: bits('IL'),
    quietLocks: age,
    queue: Uint8Array.from('ZOT', code),
  };
  return { input, rows, target: { hold: false }, result: { status: null } };
}

test('only a public Blind clock can give rise odds', () => {
  const point = position(0);
  delete point.input.quietLocks;
  assert.equal(blindOdds(point), null);
  for (const age of [-1, 0.5, 15, NaN]) {
    point.input.quietLocks = age;
    assert.equal(blindOdds(point), null);
  }
});

test('a smaller rise can still cost the next piece', () => {
  assert.deepEqual(blindOdds(position(3)), { lost: 0, total: 77, due: 0 });
  assert.deepEqual(blindOdds(position(4)), { lost: 3, total: 77, due: 11 });
  assert.deepEqual(blindOdds(position(13)), { lost: 3, total: 14, due: 2 });
  assert.deepEqual(blindOdds(position(14)), { lost: 3, total: 7, due: 1 });
  const point = position(14, 24, 1 << 4);
  assert.deepEqual(blindOdds(point), { lost: 4, total: 7, due: 1 });
  point.rows.fill(0);
  assert.deepEqual(blindOdds(point), { lost: 0, total: 7, due: 1 });
  point.result.status = 'hidden';
  assert.deepEqual(blindOdds(point), { lost: 7, total: 7, due: 1 });
  const blocked = position(1, 20, 1 << 4);
  assert.deepEqual(blindOdds(blocked), { lost: 77, total: 77, due: 0 });
});

test('only the first empty hold spends an additional draw', () => {
  const p = position(14, 25, 1 << 3); // O misses column four. T does not.
  assert.equal(blindOdds(p).lost, 2);
  p.target.hold = true;
  assert.equal(blindOdds(p).lost, 3);
  p.input.held = code('J');
  assert.equal(blindOdds(p).lost, 2);
  p.input.held = -1;
  p.input.queue = p.input.queue.slice(0, 2);
  p.input.bag = bits('OI');
  assert.deepEqual(blindOdds(p), { lost: 5, total: 14, due: 1 });
  p.input.queue = p.input.queue.slice(0, 1);
  p.input.bag = bits('O');
  assert.equal(blindOdds(p).total, 49);
});

test('the result cannot read a seed, secret piece, future wave or match clock', () => {
  const p = position(7, 25, 1 << 6);
  const expected = blindOdds(structuredClone(p));
  for (const [obj, key] of [
    [p, 'game'],
    [p.input, 'next'],
    [p.input, 'warning'],
    [p.result, 'rise'],
  ]) {
    Object.defineProperty(obj, key, {
      get() {
        throw Error('private read ' + key);
      },
    });
  }
  assert.deepEqual(blindOdds(p), expected);
});

// Directly shift an independent 10×40 grid for each risk outcome. Fresh
// holes are too far down to affect a spawn, so their columns are immaterial.
test('every age and bag agree with independently played rises', () => {
  let combos = 0;
  for (let bag = 1; bag < 128; bag++) {
    const p = position(0);
    p.input.bag = bag;
    p.input.queue = p.input.queue.slice(0, 1);
    p.rows.fill(0);
    const y = 20 + (bag % 9);
    p.rows[y] = ((bag * 97) % 1022) + 1;
    const shapes = kinds.filter((_, i) => bag & (1 << i));
    const losses = [];
    for (let rise = 0; rise <= 7; rise++) {
      const field = Uint16Array.from(p.rows);
      field.copyWithin(0, rise);
      field.fill(1022, 40 - rise);
      losses.push(
        shapes.filter(
          (k) => field.subarray(0, 20).some(Boolean) || !oracle.fits(field, oracle.spawn(k)),
        ).length,
      );
    }
    for (let age = 0; age < 15; age++) {
      p.input.quietLocks = age;
      let lost = 0,
        total = 0;
      const copy = structuredClone(p);
      for (let at = Math.max(5, age + 1); at <= 15; at++) {
        for (let size = 1; size <= 7; size++) {
          lost += losses[at === age + 1 ? size : 0];
          total += shapes.length;
        }
      }
      const answer = blindOdds(p);
      assert.deepEqual(answer, { lost, total, due: age < 4 ? 0 : 15 - age });
      assert.deepEqual(p, copy);
      combos += total;
    }
  }
  assert.equal(combos, 344960);
});
