'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, strength, FAST } = require('../src/modules/wasm/Planner.ts');
const { projectLine, execute, prove } = require('../src/modules/wasm/Proof.ts');
const { path } = require('./oracle/reference.cjs');
const wasm = require('./wasm.cjs');

function play(g, settings, showLine = false) {
  const input = observe(g, 5);
  const plan = solve(wasm, input, 'Survival', { ...settings, showLine });
  const proof = prove(g, input, plan);
  assert.ok(proof);
  assert.equal(proof.target, plan.candidates[0]);
  assert.equal(plan.interrupted, false);
  return proof;
}

function apply(g, proof) {
  for (const j of proof.commands.keys()) {
    assert.equal(execute(g, proof, j), j === proof.commands.length - 1 ? 'locked' : 'moved');
  }
  const expected = path(proof.input, proof.commands);
  assert.equal(g.last.status, 'playing');
  assert.equal(g.last.lock.spin, expected.spin);
  assert.equal(g.last.lock.scoreDelta, expected.scoreDelta);
  assert.deepEqual(
    g.last.lock.cells.map((c) => c.y * 10 + c.x),
    expected.squares,
  );
}

// Recreate the exact two short-horizon positions. Changing Quick at the
// opening would change the piece and the terrain before the rescue.
const opening = { width: 12, depth: 5, forecast: false, exact: true };
const quick = strength('Survival', 'quick', 'climb', 'Survival', 5);
for (const [seed, turn, steps, label, style, depth = steps] of [
  [2750016, 166, 3, 'Original Quick', opening],
  [2750016, 166, 3, 'Quick', quick],
  [2750096, 199, 2, 'Provisional', FAST],
  [2750096, 199, 2, 'Quick', quick, 3],
]) {
  test(label + ' gets through a six-row wave on Climb ' + seed, () => {
    const g = new Round('climb', seed);
    wasm.reset_planner_cache();
    for (let i = 1; i < turn; i++) apply(g, play(g, opening));
    assert.deepEqual(g.warning, { in: steps, rows: 6 });
    const hint = play(g, style, true);
    assert.equal(hint.analysis.depth, depth);
    const route = projectLine(hint);
    // Search may continue beyond the wave. A playable hint ends there
    // because the incoming holes are still hidden.
    assert.equal(route.length, steps);
    const copy = g.clone();
    for (const step of route) {
      for (const command of step.commands) assert.ok(copy.apply(command, 'engine'));
      assert.equal(copy.status, 'playing');
      assert.equal(copy.last.lock.spin, step.target.spin);
    }
    assert.equal(copy.last.rise, 6);
    for (let i = 0; i < steps; i++) {
      const proof = play(g, style);
      if (!i) assert.deepEqual(proof.target, hint.target);
      apply(g, proof);
    }
    assert.equal(g.last.rise, 6);
    assert.equal(g.state.totalPiecesPlaced, turn + steps - 1);
  });
}

test('The two Climb examples fork on 166 and leave different room for the same six rows', () => {
  const { Replay } = require('../src/modules/logic/Match.ts');
  const { readFileSync } = require('node:fs');
  const open = (key) =>
    Replay.read(readFileSync(require.resolve('../public/runs/' + key + '.zspin'), 'utf8'));
  const a = open('climb-hold'),
    b = open('climb-wall');
  for (const replay of [a, b]) {
    assert.equal(replay.seed, 2750016);
    assert.equal(replay.mode, 'climb');
    const start = replay.seek(replay.locks[164]).rounds[0];
    assert.deepEqual(start.warning, { in: 3, rows: 6 });
    assert.equal(start.state.currentTetromino.typeKey, 'T');
    const wave = replay.seek(replay.locks[167]).rounds[0];
    assert.equal(replay.seek(replay.locks[166]).rounds[0].headroom, replay === a ? 5 : 4);
    assert.equal(wave.last.rise, 6);
    if (replay === a) {
      assert.equal(wave.last.headroom, 4);
      assert.equal(wave.status, 'overflow');
    } else {
      assert.equal(wave.last.headroom, 7);
      assert.equal(wave.headroom, 1);
      assert.equal(wave.status, 'playing');
    }
  }
  assert.deepEqual(a.seek(a.locks[164]).actions, b.seek(b.locks[164]).actions);
  const segment = (r) =>
    r
      .seek(r.locks[167])
      .actions.slice(r.locks[164])
      .map((a) => a[3]);
  assert.equal(segment(a)[0], 'hold');
  assert.deepEqual(segment(b), [
    'move_to_right',
    'soft_drop',
    'rotate',
    'hard_drop',
    'hold',
    'move_to_right',
    'rotate',
    'hard_drop',
    'soft_drop',
    'rotate',
    'hard_drop',
  ]);
  assert.equal(a.turnCount, 168);
  assert.equal(b.turnCount, 171);
});
