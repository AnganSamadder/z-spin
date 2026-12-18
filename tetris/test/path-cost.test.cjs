'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, strength, requestArgs } = require('../src/modules/wasm/Planner.ts');
const { prove, execute } = require('../src/modules/wasm/Proof.ts');
const wasm = require('./wasm.cjs');

test('the fitted search needs a complete public queue and the right game settings', () => {
  for (const mode of ['torrent', 'blind']) {
    const game = new Round(mode, 1280001);
    const input = observe(game, 5);
    const config = strength('Survival', 'strong', mode, 'Survival', 5);
    const id = (s, search = config) => requestArgs(s, 'Survival', search)[13];
    assert.equal(id(input), 21);
    for (const n of [0, 1, 2, 3, 4]) assert.notEqual(id(observe(game, n)), 21);
    for (const mode of ['burst', 'dig', 'deep', 'flood', 'zen', 'battle', 'climb', 'lab']) {
      assert.notEqual(id(input, strength('Survival', 'strong', mode, 'Survival', 5)), 21);
    }
    for (const asked of ['Right', 'Perfect', 'Spin', 'Finesse']) {
      assert.notEqual(id(input, strength('Survival', 'strong', mode, asked, 5)), 21);
    }
    for (const change of [{ incoming: 1 }, { dig: true }, { deliveries: [1, 0, 0, 0, 0] }]) {
      assert.notEqual(id({ ...input, ...change }), 21);
    }
    const args = requestArgs(input, 'Survival', config);
    const plan = (args, queue = input.queue) =>
      wasm.plan(input.rows, input.garbage, queue, args, 0);
    assert.ok(plan(args).length);
    assert.equal(plan(args, input.queue.slice(0, 2)).length, 0);
    for (const [i, value] of [
      [10, 1],
      [16, 0],
      [17, 0],
      [19, 0],
      [20, 0],
    ]) {
      const invalid = args.slice();
      invalid[i] = value;
      assert.equal(plan(invalid).length, 0);
    }
    for (const flag of ['forecast', 'exact', 'continuations', 'adaptive', 'priceTucks']) {
      assert.notEqual(id(input, { ...config, [flag]: false }), 21);
    }
  }
});

test('changing Survival prices in a reused engine never changes the chosen move versus a fresh search', () => {
  const game = new Round('torrent', 1280002);
  const trained = strength('Survival', 'strong', game.mode, 'Survival', 5);
  const original = { ...trained, carryCosts: false };
  let differences = 0;
  for (let i = 0; i < 36; i++) {
    const s = observe(game, 5);
    const run = (cfg) => solve(wasm, s, 'Survival', cfg);
    const trainedPlan = run(trained);
    const alternate = run(original);
    differences += Number(alternate.cost !== trainedPlan.cost);
    for (const [cfg, cached] of [
      [trained, trainedPlan],
      [original, alternate],
    ]) {
      const fresh = run({ ...cfg, reuse: false });
      assert.equal(fresh.cost, cached.cost);
      assert.deepEqual(fresh.candidates, cached.candidates);
      assert.deepEqual(fresh.continuation, cached.continuation);
    }
    const proof = prove(game, s, trainedPlan);
    assert.ok(proof);
    for (const i of proof.commands.keys())
      assert.equal(execute(game, proof, i), i === proof.commands.length - 1 ? 'locked' : 'moved');
  }
  assert.ok(differences > 10);
});

test('only Blind with five previews opts into fitted prices at Max', () => {
  for (const [mode, width] of [
    ['blind', 64],
    ['torrent', 112],
  ]) {
    const game = new Round(mode, 2580000);
    const state = observe(game, 5);
    const args = (search, s = state) => requestArgs(s, 'Survival', search);
    const options = strength('Survival', 'max', mode, 'Survival', 5);
    const sameArgs = { ...strength('Survival', 'strong', mode, 'Survival', 5), width };
    const eligible = mode === 'blind';
    if (eligible) {
      assert.equal(sameArgs.blindRisk, true);
      assert.equal(args(sameArgs)[0], 7);
      assert.equal(args(options)[0], 7);
      assert.equal(args(options)[14], 64);
      assert.equal(args(options)[21], state.quietLocks);
    } else delete sameArgs.carryCosts;
    assert.equal(args(options)[13] === 21, eligible);
    assert.deepEqual(options, sameArgs);
    for (const n of [0, 1, 2, 3, 4]) {
      const input = observe(game, n);
      assert.notEqual(args(options, input)[13], 21);
      assert.notEqual(args(strength('Survival', 'max', mode, 'Survival', n), state)[13], 21);
    }
    for (const other of ['Right', 'Perfect', 'Finesse', 'Twist', 'Spin'])
      assert.notEqual(args(strength('Survival', 'max', mode, other, 5))[13], 21);
    assert.notEqual(args(strength('Survival', 'quick', mode, 'Survival', 5))[13], 21);
    for (const other of ['climb', 'flood', 'burst', 'lab', 'deep', 'dig', 'battle', 'duel', 'zen'])
      assert.notEqual(args(strength('Survival', 'max', other, 'Survival', 5))[13], 21);
  }
});

const max = strength('Survival', 'max', 'blind', 'Survival', 5);

test('Max can keep room for all seven rows on piece 55 without knowing the wave', () => {
  const film = Replay.read(readFileSync('public/runs/last.zspin', 'utf8'));
  const game = film.seek(film.locks[53]).rounds[0];
  const s = observe(game, 5);
  assert.equal(s.warning, null);
  assert.equal(s.incoming, 0);
  const plan = solve(wasm, s, 'Survival', max);
  // At width 64 both prices choose O. Keep the original width and observation
  // for this comparison so that only the fitted prices change.
  const previous = { ...max, width: 80, blindRisk: false };
  const old = solve(wasm, s, 'Survival', { ...previous, carryCosts: false });
  const fitted = solve(wasm, s, 'Survival', previous);
  assert.equal(fitted.candidates[0].type, 'O');
  assert.equal(old.candidates[0].type, 'I');
  assert.equal(plan.candidates[0].type, 'O');
  const again = solve(wasm, s, 'Survival', max);
  const fresh = solve(wasm, s, 'Survival', { ...max, reuse: false });
  for (const decision of [plan, again]) {
    assert.equal(decision.cost, fresh.cost);
    assert.deepEqual(decision.candidates, fresh.candidates);
    assert.deepEqual(decision.continuation, fresh.continuation);
  }
  const proof = prove(game, s, plan);
  assert.ok(proof);
  assert.equal(proof.target, plan.candidates[0]);
  for (const i of proof.commands.keys()) {
    assert.equal(execute(game, proof, i), i === proof.commands.length - 1 ? 'locked' : 'moved');
  }
  assert.equal(game.last.rise, 7);
  assert.equal(game.status, 'playing');
});
