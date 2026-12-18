'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Replay, Match } = require('../src/modules/logic/Match.ts');
const { observe } = require('../src/modules/wasm/Planner.ts');
const oracle = require('./oracle/reference.cjs');
const read = (name) => Replay.read(readFileSync('public/runs/' + name + '.zspin', 'utf8'));

function report(film, turn) {
  const scan = require('../src/modules/wasm/Landings.ts').compareDrops(film, turn);
  let step;
  do {
    step = scan.next();
  } while (!step.done);
  return step.value;
}

function compare(film, turn, rise) {
  const old = film.seek(film.length).export();
  const before = film.seek(film.locks[turn - 2] ?? 0);
  const publicInput = observe(before.rounds[0], 5);
  const grid = oracle.enumerate({ ...publicInput, warning: rise ? { in: 1, rows: rise } : null });
  const key = (hold, squares) => hold + '-' + squares.join('.');
  const expected = new Map(grid.map((p) => [key(p.hold, p.squares), p]));
  const result = report(film, turn);
  assert.equal(result.turn, turn);
  assert.equal(result.rise, rise);
  assert.equal(result.options.length, expected.size);
  assert.equal(
    result.safe,
    new Set(grid.filter((p) => p.guaranteed).map((p) => key(p.hold, p.squares))).size,
  );
  assert.equal(result.cursor, before.actions.length);
  assert.deepEqual(result.rows, publicInput.rows);
  assert.deepEqual(result.garbage, publicInput.garbage);
  for (const trial of result.options) {
    const name = key(trial.hold, trial.cells);
    const check = expected.get(name);
    assert.ok(check, name);
    expected.delete(name);
    assert.equal(trial.safe, check.guaranteed, name);
    assert.equal(trial.lines, check.lines);
    const match = result.start(trial);
    const g = match.rounds[0],
      event = g.last;
    assert.equal(event.index, turn);
    assert.equal(event.status, trial.status);
    assert.equal(trial.room, g.headroom);
    assert.equal(trial.type, event.lock.typeKey);
    assert.deepEqual(
      trial.cells,
      event.lock.cells.map(({ x, y }) => 10 * y + x),
    );
    assert.deepEqual(
      trial.afterRows,
      Uint16Array.from(g.state.board, (row) =>
        row.reduce((a, v, i) => (v === null ? a : a | (1 << i)), 0),
      ),
    );
    assert.deepEqual(trial.afterGray, g.state.garbage);
    assert.ok(trial.rest.every((id) => trial.afterRows[Math.floor(id / 10)] & (1 << id % 10)));
    assert.equal(trial.commands.at(-1), 'hard_drop');
    assert.equal(match.actions.length, result.cursor + trial.commands.length);
    assert.deepEqual(
      match.actions.slice(result.cursor).map((a) => a[3]),
      trial.commands,
    );
    assert.equal(result.start(trial).fingerprint(), match.fingerprint());
    const copy = Replay.read(match.export());
    assert.equal(copy.seek(copy.length).fingerprint(), match.fingerprint());
    assert.equal(copy.turnCount, turn);
  }
  assert.equal(expected.size, 0);
  assert.equal(result.start().fingerprint(), before.fingerprint());
  assert.equal(film.seek(film.length).export(), old);
  assert.equal(result.options[0].recorded, true);
  return result;
}

test('the seven-row Blind surprise permits fifteen of twenty-six landings', () => {
  const r = compare(read('last'), 55, 7);
  assert.deepEqual([r.safe, r.options.length], [15, 26]);
  assert.equal(r.options[0].status, 'overflow');
  assert.ok(r.options.some((t) => t.safe && t.lines === 0 && t.hold));
  assert.ok(r.options.some((t) => t.safe && !t.hold && t.lines > 0));
  assert.ok(r.options.some((t) => t.safe && t.room === 0));
  assert.ok(r.options.some((t) => t.status === 'overflow' && t.rest.some((id) => id < 200)));
});

test('both recorded answers to piece 55 have the same set of options', () => {
  for (const name of ['hold55', 'tuck55']) {
    const r = report(read(name), 55);
    assert.equal(r.options.length, 26);
    assert.equal(r.safe, 15);
    assert.equal(r.options[0].recorded, true);
    assert.equal(r.options[0].safe, true);
  }
});

test('piece 614,696 counts all 21 losing choices in the one-drop recording', () => {
  const r = compare(read('flood'), 1, 4);
  assert.deepEqual([r.options.length, r.safe], [51, 30]);
  assert.equal(r.options[0].status, 'cleared');
});

test('starting a turn permits an empty hold and never reuses the previous cursor', () => {
  const r = compare(read('first'), 1, 0);
  assert.ok(r.options.some((t) => t.hold));
  assert.equal(r.cursor, 0);
  assert.equal(r.options.length, r.safe);
  const g = new Match('blind', 76);
  g.act(0, 'move_right', 'player');
  const partial = report(Replay.capture(g), 1);
  assert.ok(!partial.options.some((o) => o.recorded));
  assert.equal(partial.start().actions.length, 0);
});

test('replay choices stay isolated and a stopped traversal owns no live game', () => {
  const film = read('last');
  const end = film.seek(film.length).fingerprint();
  const { compareDrops } = require('../src/modules/wasm/Landings.ts');
  const scan = compareDrops(film, 55);
  assert.equal(scan.next().done, false);
  scan.return();
  assert.equal(film.seek(film.length).fingerprint(), end);
  for (const v of [-1, 0, 1.5, 56, Infinity, NaN]) assert.throws(() => report(film, v), RangeError);
  assert.throws(() => report(read('ghost'), 1), RangeError);
  assert.throws(() => report(read('defense'), 1), RangeError);
  const r = report(film, 55);
  assert.throws(() => r.start({ ...r.options[0], commands: ['move_left'] }), /landing/i);
});

test('a failed hold has no recorded footprint or legal swap on that turn', () => {
  const game = new Match('burst', 29);
  for (let i = 0; i < 11; i++) game.act(0, 'hard_drop', 'player');
  game.act(0, 'hold', 'player');
  assert.equal(game.ended, true);
  const result = report(Replay.capture(game), 12);
  assert.equal(result.cursor, 11);
  assert.ok(result.options.length);
  assert.ok(!result.options.some((t) => t.hold || t.recorded));
  assert.ok(result.start().canAct(0));
});

test('repeated waves in Board lab take the scripted queue and the right wave', () => {
  const game = new Match('lab', 3, Infinity, {
    task: 'waves',
    wave: { in: 2, rows: 3 },
    queue: 'LJOTSI',
    rows: Array(20).fill(0),
    garbage: 0,
    hold: 'I',
  });
  for (let i = 0; i < 4; i++) {
    game.act(0, i % 2 ? 'move_to_left' : 'move_to_right', 'player');
    game.act(0, 'hard_drop', 'player');
  }
  const film = Replay.capture(game);
  for (let turn = 1; turn <= 4; turn++) {
    const r = compare(film, turn, turn % 2 ? 0 : 3);
    assert.ok(r.options.some((d) => d.hold && d.type === 'I'));
  }
});

test('change only the wave for a one-piece rescue at the start of a recorded turn', () => {
  const { testWave } = require('../src/modules/wasm/Landings.ts');
  const parent = read('last');
  const source = report(parent, 55);
  const data = parent.seek(parent.length).export();
  const input = observe(source.start().rounds[0], 5);
  let previous = Infinity;
  for (let rows = 1; rows <= 7; rows++) {
    const probe = testWave(source, rows);
    assert.equal(probe.turn, 55);
    assert.equal(probe.cursor, source.cursor);
    assert.equal(probe.rise, rows);
    assert.equal(probe.options.length, 26);
    assert.ok(probe.safe <= previous);
    previous = probe.safe;
    const m = probe.start();
    assert.equal(m.mode, 'lab');
    assert.equal(m.lockCount, 0);
    assert.equal(m.actions.length, 0);
    assert.equal(m.layout.task, 'rescue');
    assert.deepEqual(m.layout.wave, { in: 1, rows });
    const now = observe(m.rounds[0], 5);
    for (const key of ['rows', 'garbage', 'held', 'queue', 'x', 'y', 'rotation'])
      assert.deepEqual(now[key], input[key], key);
    const expected = oracle.enumerate({ ...input, warning: { in: 1, rows } });
    for (const drop of probe.options) {
      const position = expected.find(
        (o) => o.hold === drop.hold && o.squares.join() === drop.cells.join(),
      );
      assert.equal(drop.safe, position.guaranteed);
      const sourceOption = source.options.find(
        (o) => o.hold === drop.hold && o.cells.join() === drop.cells.join(),
      );
      assert.equal(drop.recorded, sourceOption.recorded);
      assert.deepEqual(drop.commands, sourceOption.commands);
      const branch = probe.start(drop);
      assert.ok(branch.ended);
      const g = branch.rounds[0];
      assert.equal(g.status === 'cleared', drop.safe);
      assert.equal(g.status, drop.status);
      assert.equal(g.headroom, drop.room);
      assert.equal(branch.actions.length, drop.commands.length);
      const reload = Replay.read(branch.export());
      assert.equal(reload.seek(reload.length).fingerprint(), branch.fingerprint());
    }
    const original = probe.options.find((d) => d.recorded);
    assert.equal(original.safe, rows <= 6);
    assert.throws(() => source.start(original), /landing/i);
  }
  assert.equal(previous, 15);
  assert.equal(source.options[0].status, 'overflow');
  assert.equal(parent.seek(parent.length).export(), data);
  for (const x of [0, -1, 8, 99, 1.5, Infinity, NaN, '1'])
    assert.throws(() => testWave(source, x), RangeError);
});

test('a different wave can be tried on an empty hold, a legacy file and a blocked last swap', () => {
  const { testWave } = require('../src/modules/wasm/Landings.ts');
  const ending = new Match('burst', 29);
  for (let i = 0; i < 11; i++) ending.act(0, 'hard_drop', 'player');
  ending.act(0, 'hold', 'player');
  for (const [film, turn] of [
    [read('first'), 1],
    [Replay.capture(ending), 12],
    [read('flood'), 1],
  ]) {
    const source = report(film, turn);
    const replay = source.start().export();
    for (const rows of [7, 1, 6]) {
      const drill = testWave(source, rows);
      assert.equal(drill.options.length, source.options.length);
      assert.deepEqual(drill.garbage, source.garbage);
      assert.deepEqual(drill.rows, source.rows);
      assert.equal(drill.start().fingerprint(), testWave(source, rows).start().fingerprint());
      for (const candidate of drill.options) drill.start(candidate);
    }
    assert.equal(source.start().export(), replay);
  }
});

test('one of 70 entries leaves room to spawn after six rows on Blind 2553252', () => {
  const film = read('spawn');
  assert.deepEqual([film.mode, film.seed, film.turnCount], ['blind', 2553252, 114]);
  const r = compare(film, 114, 6);
  assert.equal(r.options[0].status, 'blocked');
  assert.deepEqual([r.options.length, r.safe], [70, 1]);
  assert.equal(r.options.filter((d) => d.status === 'overflow').length, 45);
  assert.equal(r.options.filter((d) => d.status === 'blocked').length, 24);
  const only = r.options.find((d) => d.safe);
  assert.equal(only.type, 'J');
  assert.deepEqual(only.commands, ['rotate', 'move_to_left', 'hard_drop']);
  assert.equal(only.lines, 1);
  assert.deepEqual(only.cells, [290, 291, 300, 310]);
});
