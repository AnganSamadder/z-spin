'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, strength, FAST } = require('../src/modules/wasm/Planner.ts');
const { prove, execute, projectLine } = require('../src/modules/wasm/Proof.ts');
const { spawnLimit } = require('../src/modules/wasm/Escape.ts');
const grid = require('./oracle/reference.cjs');
const wasm = require('./wasm.cjs');

function start(mode, seed, previews, quality, turn) {
  wasm.reset_planner_cache();
  const game = new Round(mode, seed);
  const cfg = strength('Survival', quality, mode, 'Survival', previews);
  // Recreate the original failure, even when Quick now forecasts an extra
  // public draw. The repair itself is tested under the current setting.
  const original = quality === 'quick' ? { ...cfg, forecast: false } : cfg;
  for (let i = 1; i < turn; i++) {
    const input = observe(game, previews);
    const result = solve(wasm, input, 'Survival', original);
    const step = prove(game, input, result);
    assert.ok(step && step.target === result.candidates[0]);
    for (const j of step.commands.keys())
      assert.equal(execute(game, step, j), j === step.commands.length - 1 ? 'locked' : 'moved');
    assert.equal(game.status, 'playing');
  }
  return { game, cfg, input: observe(game, previews) };
}
for (const [seed, quality, turn, previews, possible] of [
  [2772083, 'quick', 71, 1, 'IOJL'],
  [2777071, 'strong', 169, 2, 'TZL'],
]) {
  test('Torrent ' + seed + ' leaves a spawn for every remaining piece', () => {
    const { game, cfg, input } = start('torrent', seed, previews, quality, turn);
    assert.equal(input.queue.length, input.warning.in);
    assert.equal([...grid.kinds].filter((_, i) => input.bag & (1 << i)).join(''), possible);
    const result = solve(wasm, input, 'Survival', { ...cfg, showLine: true });
    if (seed === 2772083) {
      assert.equal(input.held, grid.kinds.indexOf('S'));
      assert.deepEqual([...input.queue], [grid.kinds.indexOf('Z'), grid.kinds.indexOf('T')]);
      assert.equal(result.candidates[0].type, 'S');
    }
    assert.equal(result.depth, input.warning.in);
    assert.equal(result.interrupted, false);
    const proof = prove(game, input, result);
    assert.ok(proof && proof.target === result.candidates[0]);
    const steps = projectLine(proof);
    assert.equal(steps.length, input.warning.in);
    const copy = game.clone();
    for (const s of steps) {
      for (const c of s.commands) assert.ok(copy.apply(c, 'engine'));
      assert.equal(copy.status, 'playing');
      assert.deepEqual(
        copy.last.lock.cells.map(({ x, y }) => 10 * y + x),
        grid.ids(s.target),
      );
    }
    const rows = steps.at(-1).after.rows;
    assert.equal(copy.last.rise, input.warning.rows);
    assert.ok(spawnLimit(rows, input, input.queue.length).capacity >= input.warning.rows);
    assert.ok(!rows.slice(0, 20 + input.warning.rows).some(Boolean));
    for (const k of possible) assert.ok(grid.fits(rows.slice(input.warning.rows), grid.spawn(k)));
    assert.deepEqual(solve(wasm, input, 'Survival', cfg).candidates[0], proof.target);
  });
}

test('A partial chance on Climb keeps the first answer', () => {
  const { input, game } = start('climb', 2774082, 1, 'strong', 175);
  const hint = solve(wasm, input, 'Survival', FAST);
  assert.equal(hint.depth, 1);
  const proof = prove(game, input, hint);
  assert.deepEqual(proof.commands, ['hold', 'move_left', 'rotate_ccw', 'hard_drop']);
  const first = grid.path(input, proof.commands);
  const next = {
    ...input,
    ...grid.spawn(first.upcoming),
    rows: Uint16Array.from(first.after),
    queue: input.queue.slice(1),
    canHold: true,
    held: input.queue[0],
    rotated: false,
    warning: { in: 1, rows: input.warning.rows },
  };
  const live = new Set();
  for (const r of grid.enumerate(next)) {
    for (const k of r.lives) live.add(k);
  }
  assert.equal([...live].sort().join(''), 'OZ');
});
