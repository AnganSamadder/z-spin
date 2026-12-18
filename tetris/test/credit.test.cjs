'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { Comparison, TurnClock } = require('../src/modules/logic/Comparison.ts');
const { observe, occupancy } = require('../src/modules/wasm/Planner.ts');
const { enumerate, path } = require('./oracle/reference.cjs');

const read = (key) => Replay.read(readFileSync('public/runs/' + key + '.zspin', 'utf8'));
const commands = (film) => Array.from({ length: film.length }, (_, i) => film.inputAt(i)[3]);

test('same four cells keep both the plain single and the two-turn spin', () => {
  const a = read('tap'),
    b = read('twice');
  assert.deepEqual(a.layout, b.layout);
  assert.equal(a.layout.task, 'spin1');
  assert.equal(a.seed, 1291603);
  const start = observe(a.seek(0).rounds[0], 5);
  const routes = [a, b].map(commands);
  assert.deepEqual(routes[1], [
    'hold',
    'rotate_ccw',
    'soft_drop',
    'rotate_180',
    'rotate_180',
    'hard_drop',
  ]);
  assert.deepEqual(
    routes[0],
    routes[1].filter((c) => c !== 'rotate_180'),
  );
  const moves = routes.map((r) => path(start, r));
  for (const [i, film] of [a, b].entries()) {
    const step = film.seek(film.length),
      g = step.rounds[0],
      event = g.last.lock;
    assert.equal(step.lockCount, 1);
    assert.equal(g.status, i ? 'cleared' : 'missed');
    assert.equal(event.typeKey, 'T');
    assert.equal(event.spin, !!i);
    assert.equal(event.dropDistance, 0);
    assert.equal(event.clearedRows.length, 1);
    assert.equal(moves[i].spin, !!i);
    assert.equal(g.state.score, moves[i].points);
    assert.deepEqual(moves[i].squares, [294, 303, 304, 314]);
    assert.deepEqual(
      event.cells.map((c) => 10 * c.y + c.x),
      moves[i].squares,
    );
  }
  assert.deepEqual(moves[0].after, moves[1].after);
  assert.deepEqual(
    occupancy(a.seek(a.length).rounds[0].state.board),
    occupancy(b.seek(b.length).rounds[0].state.board),
  );
  assert.equal(moves[1].points - moves[0].points, 100);
  const same = enumerate(start).filter(
    (m) => m.hold && String(m.squares) === String(moves[1].squares),
  );
  assert(same.some((m) => m.spin) && same.some((m) => !m.spin));
});

test('the six-input comparison can step, scrub and rewind past either lock', () => {
  const pair = new Comparison(read('tap'), read('twice'));
  assert.equal(pair.limit, 1);
  assert.equal(pair.split, 1);
  const clock = new TurnClock([pair.left, pair.right], true);
  assert.equal(clock.limit, 6);
  for (let i = 0; i < 6; i++) {
    clock.step(1);
    assert.equal(pair.left.cursor, Math.min(i + 1, 4));
    assert.equal(pair.right.cursor, i + 1);
  }
  clock.seek(4);
  assert(pair.left.position.ended);
  assert(!pair.right.position.ended);
  clock.step(-1);
  assert(!pair.left.position.ended);
  assert.equal(pair.left.position.fingerprint(), pair.right.position.fingerprint());
  clock.toggle();
  clock.update(1999, 1);
  assert.equal(pair.right.cursor, 4);
  clock.update(1002, 1);
  assert.equal(pair.right.cursor, 6);
  assert.equal(clock.playing, false);
  clock.toggle();
  assert.equal(pair.left.cursor, 0);
  assert.equal(pair.right.cursor, 0);
  assert.throws(() => clock.seek(7), RangeError);
});
