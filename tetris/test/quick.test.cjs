'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const wasm = require('./wasm.cjs');
const { Round, observe, strength, solve, prove, FAST } = require('./oracle/imports.cjs');
const { MODES, survivalMode } = require('../src/modules/logic/Pressure.ts');
const forecast = [0, 1, 2, 3, 4];
const regular = { width: 12, depth: 5, exact: true, forecast: false };
const full = { ...regular, depth: 6, priceTucks: true };

test('Quick uses the tested preview settings only for direct solo Survival', () => {
  for (const mode of Object.keys(MODES)) {
    for (let p = 0; p <= 5; p++) {
      const cfg = strength('Survival', 'quick', mode, 'Survival', p);
      assert.deepEqual(
        cfg,
        !survivalMode(mode)
          ? regular
          : p === 5
            ? full
            : {
                ...regular,
                width: p === 3 ? 11 : 12,
                forecast: true,
                ...(p >= 2 && { priceTucks: true }),
              },
        mode + ' ' + p,
      );
      for (const other of [
        'Finesse',
        'Tempo',
        'Perfect',
        'Twist',
        'Combo',
        'Right',
        'Spin',
        'Center',
      ]) {
        // A profile falling back to Survival keeps its own requested settings.
        assert.deepEqual(strength('Survival', 'quick', mode, other, p), regular);
      }
    }
  }
  assert.deepEqual(strength('Survival', 'quick', 'torrent'), regular);
  assert.deepEqual(strength('Survival', 'quick', undefined, 'Survival', 5), regular);
  assert.equal(strength('Survival', 'quick').forecast, false);
  assert.deepEqual(FAST, { width: 6, depth: 3, forecast: false, exact: false });
});

test('A forecast can choose a lock without putting an unseen piece in the hint', () => {
  for (const n of forecast) {
    const game = new Round('blind', 1022);
    const shown = observe(game, n);
    const search = { ...strength('Survival', 'quick', game.mode, 'Survival', n), showLine: true };
    const first = solve(wasm, shown, 'Survival', search);
    assert.equal(first.forecast, true);
    assert.equal(first.continuation, undefined);
    assert.equal(first.depth, Math.max(n, 1));
    if (first.depth === 1) assert.equal(first.line, undefined);
    else assert.equal(first.line.length, first.depth);
    assert.ok(prove(game, shown, first));
    // The actual next piece still exists for the game. Rearranging the
    // hidden tail cannot change the public answer or the hint.
    const q = game.state.nextTetrominoQueue;
    const other = q.findIndex((p, i) => i > n && p.typeKey !== q[n].typeKey);
    if (other > n) [q[n], q[other]] = [q[other], q[n]];
    else {
      // With four previews only one of the five stored pieces is hidden.
      // Take another legal draw from the same bag on a private copy.
      const next = game.clone();
      next.state.getNextTetromino();
      const last = next.state.nextTetrominoQueue.at(-1);
      assert.notEqual(last.typeKey, q[n].typeKey);
      q[n] = last;
    }
    const again = observe(game, n);
    assert.deepEqual(again, shown);
    const second = solve(wasm, again, 'Survival', search);
    assert.deepEqual(second.candidates, first.candidates);
    assert.deepEqual(second.line, first.line);
    assert.equal(second.cost, first.cost);
  }
});

test('Quick can show a sixth real placement once the reserve is filled', () => {
  const game = new Round('blind', 42);
  assert.ok(game.apply('hold'));
  const shown = observe(game, 5);
  const search = { ...strength('Survival', 'quick', game.mode, 'Survival', 5), showLine: true };
  const plan = solve(wasm, shown, 'Survival', search);
  assert.equal(plan.depth, 6);
  assert.equal(plan.line.length, 6);
  assert.equal(plan.forecast, false);
  assert.equal(plan.continuation, undefined);
  assert.ok(prove(game, shown, plan));
});
