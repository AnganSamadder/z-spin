'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { Comparison } = require('../src/modules/logic/Comparison.ts');
const { findSave, canSave, LOOK_BACK } = require('../src/modules/wasm/FindSave.ts');
const wasm = require('./wasm.cjs');
const example = () =>
  Replay.read(readFileSync(join(__dirname, '../public/runs/first.zspin'), 'utf8'));

function loss(mode = 'burst', seed = 1) {
  const match = new Match(mode, seed);
  while (!match.ended) {
    match.time += 430;
    match.act(0, 'hard_drop', 'player');
  }
  return match;
}

function finish(film, previews = 5, engine = wasm) {
  const gen = findSave(film, previews, engine);
  for (let i = 0; i < 5000; i++) {
    const step = gen.next();
    if (step.done) return step.value;
  }
  assert.fail('Unbounded search');
}

function verify(film, save) {
  assert.ok(save);
  const { alternative, turn, route } = save;
  const pair = new Comparison(film, alternative);
  assert.equal(pair.split, turn);
  assert.equal(pair.at, turn - 1);
  assert.equal(pair.left.position.export(), pair.right.position.export());
  const fork = film.locks[turn - 2] ?? 0;
  assert.equal(pair.right.cursor, fork);
  pair.step(1);
  const b = pair.right.position;
  assert.notDeepEqual(b.rounds[0].last?.lock.cells, pair.left.position.rounds[0].last?.lock.cells);
  assert.deepEqual(
    b.actions.slice(fork).map((a) => a[3]),
    route,
  );
  assert.equal(b.actions.at(-1)[3], 'hard_drop');
  pair.seek(pair.limit);
  assert.equal(pair.left.position.ended, true);
  assert.equal(pair.right.position.ended, false);
  assert.equal(pair.right.position.lockCount, pair.firstEnd + 8);
  const data = pair.right.position.recording().data;
  const read = Replay.read(data);
  assert.equal(read.seek(read.length).recording().data, data);
  assert.equal(canSave(read), false);
  return pair;
}

test('a save is limited to a finished survival game, even when a replay stops at a lock', () => {
  const match = new Match('flood', 19);
  match.act(0, 'hard_drop', 'player');
  for (const dead of [false, true]) {
    const film = Replay.capture(match);
    assert.equal(canSave(film), dead);
    assert.equal(canSave(Replay.read(match.export())), dead);
    if (!dead) assert.equal(finish(film), null);
    while (!match.ended) match.act(0, 'hard_drop', 'player');
  }
  assert.equal(canSave(Replay.capture(loss('zen'))), false);
  assert.equal(canSave(Replay.capture(new Match('burst', 1))), false);
});

test('search rewinds only the last few pieces and produces a verified branch of the old rules', () => {
  const film = example();
  const before = film.seek(film.length).export();
  const save = finish(film);
  const pair = verify(film, save);
  assert.equal(pair.right.position.legacyInputs, film.locks[save.turn - 2] ?? 0);
  assert.equal(film.seek(film.length).export(), before);
  assert.ok(save.turn > film.locks.length - LOOK_BACK);
});

test('a blocked hold can be the last turn without a lock', () => {
  const m = new Match('burst', 29);
  for (let i = 0; i < 11; i++) m.act(0, 'hard_drop', 'player');
  m.act(0, 'hold', 'player');
  assert.equal(m.ended, true);
  assert.equal(m.lockCount, 11);
  const film = Replay.capture(m);
  assert.equal(film.length, 12);
  const pair = verify(film, finish(film));
  assert.equal(pair.firstEnd, 12);
});

test('every decision respects one preview and cancellation leaves a live recording unchanged', () => {
  const m = loss('blind', 6);
  const original = m.export();
  let calls = 0;
  const spy = {
    ...wasm,
    plan(rows, garbage, queue, ...args) {
      calls++;
      assert.equal(queue.length, 2);
      return wasm.plan(rows, garbage, queue, ...args);
    },
  };
  const film = Replay.capture(m);
  const partial = findSave(film, 1, spy);
  assert.equal(partial.next().done, false);
  partial.return();
  assert.ok(calls <= 1);
  verify(film, finish(film, 1, spy));
  assert.ok(calls > 8);
  assert.equal(m.export(), original);
});

test('one preview is enough to find room for the seven-row Blind wave', () => {
  const film = Replay.read(readFileSync(join(__dirname, '../public/runs/save.zspin'), 'utf8'));
  assert.equal(film.seed, 400695);
  assert.equal(film.mode, 'blind');
  assert.equal(film.locks.length, 45);
  const save = finish(film, 1);
  const pair = verify(film, save);
  assert.equal(save.turn, 45);
  assert.deepEqual(save.route, ['hold', 'soft_drop', 'rotate_180', 'hard_drop']);
  assert.deepEqual(save.wave, { rows: 7, before: 6, after: 7 });
  pair.seek(45);
  const left = pair.left.position.rounds[0],
    right = pair.right.position.rounds[0];
  assert.equal(right.last.lock.clearedRows.length, 1);
  assert.equal(left.status, 'overflow');
  assert.equal(right.status, 'playing');
  assert.equal(left.last.rise, right.last.rise);
  assert.equal(left.last.headroom, save.wave.before);
  assert.equal(right.last.headroom, save.wave.after);
});

test('the second ghost can be saved without replacing the first sixty pieces', () => {
  const film = Replay.read(readFileSync(join(__dirname, '../public/runs/second.zspin'), 'utf8'));
  const save = finish(film);
  const pair = verify(film, save);
  assert.ok(save.turn > 60);
  assert.equal(pair.limit, 94);
});

test('practice re-proves all nine landings on the new round with one preview and no worker', () => {
  const { Pilot } = require('../src/modules/wasm/Pilot.ts');
  const film = Replay.read(readFileSync(join(__dirname, '../public/runs/save.zspin'), 'utf8'));
  const save = finish(film, 1);
  const fork = film.locks[save.turn - 2];
  const practice = film.seek(fork);
  const pilot = new Pilot(() => assert.fail('practice should use the studied line'));
  assert.equal(save.steps.length, 9);
  const reference = save.alternative.seek(fork);
  for (const [i, step] of save.steps.entries()) {
    assert.equal(pilot.guide(practice, step, save.previews, 0), true);
    assert.equal(pilot.ready.input.queue.length, 2);
    assert.equal(pilot.ready.game, practice.rounds[0]);
    assert.equal(pilot.ready.analysis.lesson.step, i + 1);
    assert.equal(pilot.hintCount, 1);
    let left = 24;
    while (pilot.ready) {
      assert.ok(left--);
      const before = pilot.ready;
      const command = before.commands[0];
      const result = practice.act(0, command, 'player');
      assert.ok(['moved', 'locked'].includes(result));
      pilot.follow(command, result);
      assert.notEqual(before, pilot.ready);
    }
    save.alternative.advance(reference, save.alternative.locks[save.turn - 1 + i]);
    assert.deepEqual(practice.rounds[0].state.board, reference.rounds[0].state.board);
    assert.equal(practice.lockCount, save.turn + i);
  }
  assert.equal(practice.ended, false);
  assert.equal(pilot.guide(practice, save.steps[0], 1, 0), false);
  assert.equal(pilot.ready, null);
});

test('a late worker cannot displace a studied move or submit a second request', () => {
  const { Pilot } = require('../src/modules/wasm/Pilot.ts');
  const film = Replay.read(readFileSync(join(__dirname, '../public/runs/save.zspin'), 'utf8'));
  const save = finish(film, 1);
  const practice = film.seek(film.locks[save.turn - 2]);
  const jobs = [];
  const pilot = new Pilot((job) => jobs.push(job));
  pilot.start(
    practice,
    0,
    { profile: 'Survival', quality: 'strong', previews: 5, pps: 4 },
    'hint',
    0,
  );
  assert.equal(pilot.guide(practice, save.steps[0], 1, 0), true);
  const pinned = pilot.ready;
  pilot.receive({ id: jobs[0].id, done: true, error: 'expired' }, 1);
  assert.equal(pilot.ready, pinned);
  pilot.fail('error from an obsolete worker');
  assert.equal(pilot.ready, pinned);
  assert.equal(pilot.failure, '');
  assert.equal(jobs.length, 1);
  assert.equal(pilot.guide(practice, save.steps[1], 1, 0), false);
  assert.equal(pilot.ready, null);
});

test('a second detour gets through the first seven-row Climb wave, using only five visible previews', () => {
  const film = Replay.read(
    readFileSync(join(__dirname, '../../docs/validation/rescue/climb-246004.zspin'), 'utf8'),
  );
  const original = film.seek(film.length).export();
  const engine = {
    ...wasm,
    plan(rows, garbage, queue, ...args) {
      assert.equal(queue.length, 6);
      return wasm.plan(rows, garbage, queue, ...args);
    },
  };
  const save = finish(film, 5, engine);
  const pair = verify(film, save);
  assert.equal(pair.firstEnd, 200);
  assert.ok(save.turn <= film.locks.length - 40);
  assert.ok(save.turn > film.locks.length - LOOK_BACK);
  assert.equal(pair.limit, 208);
  assert.equal(save.steps.length, pair.limit - pair.split + 1);
  assert.equal(film.seek(film.length).export(), original);
});

test('a wider replay search can recover from a wave more than eighty turns after the fork', () => {
  const { inspectSave, WIDE_BACK } = require('../src/modules/wasm/FindSave.ts');
  const film = Replay.read(readFileSync(join(__dirname, 'fixtures/climb-retry.zspin'), 'utf8'));
  const before = film.seek(film.length).export();
  // Unlike the first search, start far enough back to change the earlier stack.
  const first = inspectSave(film, 5, true).next();
  assert.equal(first.value.turn, 65);
  assert.equal(WIDE_BACK, 144);
  const wide = findSave(film, 5, wasm, true);
  let i = 0,
    step;
  do {
    step = wide.next();
    assert.ok(++i <= 40 * (144 + 8) + 144);
  } while (!step.done);
  const save = step.value;
  const pair = verify(film, save);
  assert.equal(pair.firstEnd, 208);
  assert.ok(save.turn <= 208 - LOOK_BACK);
  assert.ok(save.turn > 208 - WIDE_BACK);
  assert.equal(save.steps.length, pair.limit - pair.split + 1);
  assert.equal(film.seek(film.length).export(), before);
});

test('after an unsuccessful wide review, passing up a clear can save the same Climb recording', () => {
  const film = Replay.read(readFileSync(join(__dirname, 'fixtures/climb-escape.zspin'), 'utf8'));
  const before = film.seek(film.length).export();
  const search = findSave(film, 5, wasm, true);
  const passes = new Set();
  let step;
  do {
    step = search.next();
    if (!step.done && typeof step.value === 'object') passes.add(step.value.pass);
  } while (!step.done);
  const pair = verify(film, step.value);
  assert.equal(pair.firstEnd, 224);
  assert.equal(pair.limit, 232);
  assert.equal(step.value.turn, 83);
  assert.equal(film.seek(film.locks[82]).rounds[0].last.lock.clearedRows.length, 1);
  assert.equal(step.value.alternative.seek(step.value.alternative.locks[82]).rounds[0].last.lock.clearedRows.length, 0);
  assert.deepEqual([...passes], [1, 2]);
  assert.equal(film.seek(film.length).export(), before);
});
