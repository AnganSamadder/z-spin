'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { reviewFinishes, lessonAt, canStudy } = require('../src/modules/wasm/Coach.ts');
const wasm = require('./wasm.cjs');
const well = [511, 511, 511, 511];
const triple = [63, 63, 63, 63, 63, 127, 63, 959, 831, 959];
function record(queue, rows, commands, hold = null) {
  const m = new Match('lab', 71, Infinity, {
    rows: [...Array(20 - rows.length).fill(0), ...rows],
    task: 'free',
    queue,
    hold,
    garbage: 0,
  });
  for (const c of commands) assert.notEqual(m.act(0, c, 'player'), 'stale');
  return Replay.read(m.export());
}
function scan(film, previews = 5, engine = wasm) {
  const g = reviewFinishes(film, previews, engine);
  let item = g.next(),
    steps = 0;
  while (!item.done) {
    assert.equal(item.value, ++steps);
    item = g.next();
  }
  assert.equal(film.locks.length, steps);
  return item.value;
}
function play(lesson) {
  const trial = new Match('lab', 10028, Infinity, lesson.layout);
  for (const c of lesson.commands) assert.notEqual(trial.act(0, c, 'player'), 'stale');
  assert.equal(trial.rounds[0].status, 'cleared');
  const accepted = Replay.read(trial.export());
  assert.equal(accepted.seek(accepted.length).rounds[0].status, 'cleared');
}

test('a replay supplies a real solo lesson without changing its actions, queue or original score', () => {
  const film = record('T', triple, ['hard_drop']);
  const original = film.seek(film.length).export();
  const report = scan(film, 0);
  assert.deepEqual(report.turns.spin3, [1]);
  const lesson = lessonAt(film, 0, 1, 'spin3', wasm);
  assert.equal(lesson.cursor, 0);
  assert.equal(lesson.layout.queue, 'T');
  assert.equal(lesson.played.spin, false);
  assert.equal(lesson.target.spin, true);
  assert.equal(lesson.target.lines, 3);
  play(lesson);
  assert.equal(film.seek(film.length).export(), original);
});

test('a completed T-spin is never suggested again on the same turn', () => {
  const f = record('T', well, ['hard_drop']);
  const lesson = lessonAt(f, 0, 1, 'spin1', wasm);
  const original = record('T', well, lesson.commands);
  assert.deepEqual(scan(original, 0).turns.spin1, []);
  assert.throws(() => lessonAt(original, 0, 1, 'spin1', wasm), /available/i);
  assert.throws(() => lessonAt(original, 0, 2, 'spin1', wasm), /turn/i);
});

test('an empty slot needs a preview, a filled slot needs none, and a perfect quad offers both drills', () => {
  const film = record('JI', well, ['hard_drop']);
  assert.deepEqual(scan(film, 0).turns.quad, []);
  const visible = scan(film, 1);
  assert.deepEqual(visible.turns.quad, [1]);
  assert.deepEqual(visible.turns.perfect, [1]);
  assert.equal(visible.checked, 1);
  for (const task of ['quad', 'perfect']) {
    const lesson = lessonAt(film, 1, 1, task, wasm);
    assert.equal(lesson.commands[0], 'hold');
    assert.equal(lesson.layout.queue, 'JI');
    play(lesson);
    play(lessonAt(record('J', well, ['hard_drop'], 'I'), 0, 1, task, wasm));
  }
});

test('manual garbage changes invalidate just that turn and empty recordings offer no lessons', () => {
  const m = new Match('zen', 81);
  for (const c of ['cheese', 'hard_drop', 'hard_drop'])
    assert.notEqual(m.act(0, c, 'player'), 'stale');
  const film = Replay.read(m.export()),
    report = scan(film);
  assert.equal(report.skipped, 1);
  assert.equal(report.checked, 1);
  assert.equal(canStudy(film), true);
  assert.equal(canStudy(Replay.read(new Match('zen', 17).export())), false);
  for (const mode of ['rush', 'battle']) {
    const match = new Match(mode, 81);
    match.act(0, 'hard_drop', 'player');
    match.act(1, 'hard_drop', 'player');
    const duel = Replay.read(match.export());
    assert.equal(canStudy(duel), true);
    assert.equal(scan(duel).checked, 2);
  }
});

test('the host rejects a false promise before listing a lesson', () => {
  const bad = { finishes: () => Int32Array.of(1, 1, 2, 7, 39, 0, 0, 1, 3, 0) };
  assert.throws(() => scan(record('T', well, ['hard_drop']), 0, bad), /verify/i);
});

const defense = () =>
  Replay.read(
    require('node:fs').readFileSync(
      require('node:path').join(__dirname, '../public/runs/defense.zspin'),
      'utf8',
    ),
  );

test('a losing Duel has an executable last-turn cancellation and a different right-hand drill', () => {
  const film = defense();
  const original = film.seek(film.length).export();
  const report = scan(film);
  assert.equal(report.checked, 46);
  const point = report.turns.spin2.find((x) => x.side === 0 && x.turn === 23);
  assert.ok(point);
  const lesson = lessonAt(film, 5, point, 'spin2', wasm);
  assert.equal(lesson.cursor, 159);
  assert.equal(lesson.input.incoming, 3);
  assert.equal(lesson.target.type, 'T');
  assert.equal(lesson.target.hold, true);
  assert.equal(lesson.played.typeKey, 'L');
  assert.deepEqual(lesson.trade, { rise: 3, canceled: 3, sent: 1 });
  play(lesson);
  const m = film.seek(lesson.cursor);
  for (const cmd of lesson.commands) assert.notEqual(m.act(0, cmd, 'player'), 'stale');
  for (let i = lesson.cursor; i < film.length; i++) {
    const [, side, , cmd] = film.inputAt(i);
    if (side === 1) assert.notEqual(m.act(1, cmd, 'engine'), 'stale');
  }
  assert.equal(m.rounds[0].status, 'playing');
  assert.equal(m.rounds[0].last.rise, 0);
  assert.equal(m.rounds[0].last.canceled, 3);
  assert.equal(m.rounds[0].last.sent, 1);
  const right = report.turns.spin1.find((x) => x.side === 1);
  assert.equal(right.turn, 9);
  const alternative = lessonAt(film, 0, right, 'spin1', wasm);
  assert.equal(alternative.target.hold, true);
  assert.equal(alternative.layout.queue.length, 1);
  play(alternative);
  assert.throws(() => lessonAt(film, 0, { ...right, turn: 8 }, 'spin1', wasm));
  assert.equal(film.seek(film.length).export(), original);
});

test('Live duel remembers the spawn before a hold even when two rival locks intervene', () => {
  const film = defense();
  const m = new Match('rush', film.seed);
  const issue = (s, c) => assert.notEqual(m.act(s, c, 'player'), 'stale');
  for (let n = 0; n < 7; n++) {
    m.time = (n + 1) * 1500;
    for (let i = film.locks[n - 1] ?? 0; i < film.locks[n]; i++) {
      const [, s, , cmd] = film.inputAt(i);
      issue(s, cmd);
    }
  }
  const cursor = m.actions.findLastIndex((a) => a[1] === 0 && a[3] === 'hard_drop') + 1;
  const held = m.rounds[0].state.heldTetromino.typeKey;
  issue(0, 'hold');
  for (let i = film.locks[6]; i < film.locks[8]; i++) {
    const [, s, , cmd] = film.inputAt(i);
    if (s === 1) issue(s, cmd);
  }
  issue(0, 'hard_drop');
  const movie = Replay.read(m.export());
  const report = scan(movie);
  assert.equal(report.checked, 17);
  const x = report.turns.spin1.find((t) => t.side === 0 && t.turn === 8);
  assert.ok(x);
  const lesson = lessonAt(movie, 5, x, 'spin1', wasm);
  assert.equal(lesson.cursor, cursor);
  assert.equal(lesson.layout.hold, held);
  assert.ok(lesson.target.hold);
  assert.equal(lesson.trade, undefined);
  play(lesson);
});

test('a blocked hold counts as an exchange but cannot repeat the previous Duel lesson', () => {
  const { Playback } = require('../src/modules/logic/Playback.ts');
  const match = new Match('battle', 29);
  for (let i = 0; i < 11; i++) {
    match.act(0, 'hard_drop', 'player');
    match.act(1, 'hard_drop', 'player');
  }
  match.act(0, 'hold', 'player');
  assert.equal(match.rounds[0].status, 'blocked');
  match.act(1, 'hard_drop', 'player');
  const film = Replay.read(match.export());
  assert.equal(film.locks.length, 12);
  assert.equal(scan(film).checked, 23);
  const view = new Playback(film);
  view.seek(1);
  assert.equal(view.completedTurns, 0);
  view.step(1);
  assert.equal(view.completedTurns, 1);
  view.seek(film.length);
  assert.equal(view.completedTurns, 12);
  view.step(-1);
  assert.equal(view.completedTurns, 11);
  view.step(1);
  assert.equal(view.completedTurns, 12);
});

test('the coach teaches a missed Z-spin and never repeats the one just played', () => {
  const rows = [15, 991, 975, 1007];
  const missed = record('Z', rows, ['hard_drop'], 'O');
  assert.deepEqual(scan(missed, 0).turns.twist, [1]);
  const lesson = lessonAt(missed, 0, 1, 'twist', wasm);
  assert.equal(lesson.target.twist, true);
  assert.equal(lesson.target.spin, false);
  assert.deepEqual(lesson.commands, ['soft_drop', 'rotate', 'hard_drop']);
  play(lesson);
  const solved = record('Z', rows, lesson.commands, 'O');
  assert.deepEqual(scan(solved, 0).turns.twist, []);
  assert.equal(solved.highlights.find(h => h.kind === 'twist').value, 3);
  assert.ok(!solved.highlights.some(h => h.kind === 'spin'));
});
