'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { observe, solve, FAST } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const { scanFinishes } = require('../src/modules/wasm/Finishes.ts');
const wasm = require('./wasm.cjs');
const well = Array(4).fill(511);
const triple = [63, 63, 63, 63, 63, 127, 63, 959, 831, 959];
const double = [64, 0, 959, 831, 32, 64];
const start = (task, queue, rows, hold = null) =>
  new Match('lab', 47, Infinity, {
    task,
    queue,
    hold,
    rows: [...Array(20 - rows.length).fill(0), ...rows],
    garbage: 0,
  });

function play(match, previews) {
  const g = match.rounds[0],
    input = observe(g, previews);
  const analysis = solve(wasm, input, 'Survival', FAST);
  const proof = prove(g, input, analysis);
  assert.ok(proof);
  assert.equal(proof.result.status, 'cleared');
  for (const [i, c] of proof.commands.entries()) {
    assert.equal(
      match.act(0, c, 'engine', proof, i),
      i === proof.commands.length - 1 ? 'locked' : 'moved',
    );
  }
  assert.equal(g.status, 'cleared');
  assert.equal(g.state.totalPiecesPlaced, 1);
  const film = Replay.read(match.export());
  const end = film.seek(film.length);
  assert.equal(end.rounds[0].status, 'cleared');
  assert.equal(end.fingerprint(), match.fingerprint());
  return proof;
}

test('one-piece boards award exactly the requested clear and replay after a hold or a kick', () => {
  for (const [task, queue, rows, hold, n] of [
    ['spin1', 'T', well, null, 0],
    ['spin2', 'T', double, null, 0],
    ['spin3', 'JT', triple, null, 1],
    ['quad', 'J', well, 'I', 0],
    ['perfect', 'TO', [1020, 1020], null, 1],
    ['perfect', 'I', well, null, 0],
  ]) {
    const m = start(task, queue, rows, hold);
    const proof = play(m, n);
    assert.equal(proof.target.hold, !!hold || n === 1);
    if (task === 'perfect') assert.ok(proof.result.lock.perfectClear);
    if (task.startsWith('spin')) assert.equal(proof.target.lines, Number(task.at(-1)));
  }
});

test('a single placement can offer two lessons, without consulting an unrevealed draw', () => {
  const g = start('quad', 'JI', well).rounds[0];
  const hidden = observe(g, 0);
  assert.deepEqual(scanFinishes(wasm, hidden).choices, []);
  const visible = observe(g, 1);
  const { choices } = scanFinishes(wasm, visible);
  assert.equal(choices.length, 1);
  assert.deepEqual(choices[0].goals, ['perfect', 'quad']);
  assert.equal(choices[0].target.hold, true);
  assert.equal(g.state.totalPiecesPlaced, 0);
  const moved = start('quad', 'JI', well);
  moved.act(0, 'hold', 'player');
  const proof = play(moved, 0);
  assert.equal(proof.target.hold, false);
});

test('no solution cannot silently spend the attempt or let a forged solution fail the drill', () => {
  const m = start('spin2', 'T', well);
  const g = m.rounds[0],
    input = observe(g, 0);
  const result = solve(wasm, input, 'Perfect', FAST);
  assert.deepEqual(result.candidates, []);
  const single = scanFinishes(wasm, input).choices[0];
  assert.equal(prove(g, input, { ...result, candidates: [single.target] }), null);
  assert.equal(m.actions.length, 0);
  assert.equal(m.act(0, 'hard_drop', 'player'), 'locked');
  assert.equal(g.status, 'missed');
  assert.equal(m.ended, true);
  assert.equal(Replay.read(m.export()).seek(1).rounds[0].status, 'missed');
});

test('the finish decoder rejects malformed answers and custom tasks reject stray waves', () => {
  const input = observe(start('free', 'I', well).rounds[0], 0);
  for (const bad of [
    [],
    [0, 0],
    [1, -1],
    [1, 3, 1],
    [1, 0, 0, 8, 37, 1, 0, 0, 4, 1],
    [1, 1, 1, 6, 38, 1, 0, 1, 3, 0],
    [1, 1, 0, 8, 37, 1, 0, 0, 4, 2],
    [1, 1, 0, 8, 37, 1, 0, 0, 4, 1, 0, 8, 37, 1, 0, 0, 4, 1],
  ]) {
    assert.throws(() => scanFinishes({ finishes: () => Int32Array.from(bad) }, input), /finish/i);
  }
  assert.throws(() => start('toString', 'I', well), /task/i);
  const m = start('quad', 'I', well);
  assert.throws(
    () => new Match('lab', 47, Infinity, { ...m.layout, wave: { in: 1, rows: 2 } }),
    /wave/,
  );
});

const red = [15, 991, 975, 1007];
test('a grounded Z rotation clears three rows without T-spin credit, and survives reload', () => {
  const proof = play(start('twist', 'ZO', red), 0);
  assert.deepEqual(proof.commands, ['soft_drop', 'rotate', 'hard_drop']);
  assert.equal(proof.target.twist, true);
  assert.equal(proof.result.lock.twist, true);
  assert.equal(proof.result.lock.spin, false);
  assert.equal(proof.result.lock.scoreDelta, 500);
  assert.equal(proof.result.lock.b2bCount, 0);
  assert.equal(proof.result.lock.clearedRows.length, 3);
});

test('twists need a real final turn and a blocked exit in every direction', () => {
  const open = start('twist', 'I', well);
  const input = observe(open.rounds[0], 0);
  assert.ok(!scanFinishes(wasm, input).choices.some((c) => c.goals.includes('twist')));
  open.act(0, 'rotate', 'player');
  open.act(0, 'move_to_right', 'player');
  open.act(0, 'hard_drop', 'player');
  assert.equal(open.rounds[0].status, 'missed');
  assert.ok(!open.rounds[0].last.lock.twist);
  const attempt = start('twist', 'Z', red);
  for (const key of ['soft_drop', 'rotate']) assert.equal(attempt.act(0, key, 'player'), 'moved');
  const at = attempt.rounds[0];
  const view = observe(at, 0);
  const analysis = solve(wasm, view, 'Survival', FAST);
  const proof = prove(at, view, analysis);
  assert.deepEqual(proof?.commands, ['hard_drop']);
  const noSpin = start('twist', 'Z', red);
  for (const key of ['soft_drop', 'rotate']) noSpin.act(0, key, 'player');
  noSpin.rounds[0].state.lastAction = 'move';
  noSpin.act(0, 'hard_drop', 'player');
  assert.equal(noSpin.rounds[0].status, 'missed');
});

test('only a visible or held Z can complete a twist hidden behind an O', () => {
  const m = start('twist', 'OZ', red);
  const game = m.rounds[0];
  assert.deepEqual(solve(wasm, observe(game, 0), 'Survival', FAST).candidates, []);
  const first = play(m, 1);
  assert.equal(first.commands[0], 'hold');
  assert.equal(first.result.lock.twist, true);
  assert.equal(play(start('twist', 'O', red, 'Z'), 0).target.hold, true);
});
