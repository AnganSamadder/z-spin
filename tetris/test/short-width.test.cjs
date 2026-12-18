'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, strength, requestArgs } = require('../src/modules/wasm/Planner.ts');
const { prove, projectLine } = require('../src/modules/wasm/Proof.ts');
const wasm = require('./wasm.cjs');

const enabled = [
  ['torrent', 3],
  ['torrent', 4],
];
test('a shorter public queue can widen on the same pressure threshold as five previews', () => {
  for (const [mode, n] of enabled) {
    const round = new Round(mode, 1573001);
    const options = { ...strength('Survival', 'strong', mode, 'Survival', n), showLine: true };
    for (let i = n; i < 5; i++)
      Object.defineProperty(round.state.nextTetrominoQueue, i, {
        get() {
          assert.fail('hidden preview');
        },
      });
    const sample = observe(round, n);
    for (const [count, rows, expected] of [
      [6, 5, 64],
      [7, 5, 24],
      [1, 4, 24],
    ]) {
      const s = { ...sample, warning: { in: count, rows } };
      const plan = solve(wasm, s, 'Survival', options);
      assert.equal(plan.width, expected);
      const ref = solve(wasm, s, 'Survival', {
        ...options,
        widenTucks: false,
        width: expected,
        reuse: false,
      });
      for (const key of ['cost', 'candidates', 'continuation', 'line'])
        assert.deepEqual(plan[key], ref[key]);
    }
    const plan = solve(wasm, sample, 'Survival', options);
    const proof = prove(round, sample, plan);
    assert.ok(proof);
    assert.equal(projectLine(proof).length, plan.line.length);
  }
});

test('shorter adaptive search requires the matching profile, queue, public wave and budget', () => {
  for (const mode of [
    'zen',
    'climb',
    'burst',
    'torrent',
    'deep',
    'blind',
    'flood',
    'pulse',
    'surge',
    'lab',
  ]) {
    for (let n = 0; n <= 5; n++) {
      const round = new Round('burst', 1573001);
      const s = observe(round, n);
      const on = enabled.some(([m, i]) => mode === m && n === i);
      const args = (changes = {}, options = {}, quality = 'strong', asked = 'Survival') =>
        requestArgs({ ...s, ...changes }, 'Survival', {
          ...strength('Survival', quality, mode, asked, n),
          ...options,
        });
      const original = args();
      assert.equal(original[13] === 23, on);
      if (!on) continue;
      for (const opt of [
        'forecast',
        'exact',
        'continuations',
        'adaptive',
        'priceTucks',
        'widenTucks',
      ])
        assert.notEqual(args({}, { [opt]: false })[13], 23);
      for (const changes of [
        { warning: null },
        { incoming: 2 },
        { queue: observe(round, 2).queue },
        { queue: observe(round, 5).queue },
        { deliveries: [0, 0, 0, 0, 0] },
        { dig: true },
      ])
        assert.notEqual(args(changes)[13], 23);
      for (const quality of ['quick', 'max']) assert.notEqual(args({}, {}, quality)[13], 23);
      for (const profile of ['Perfect', 'Spin', 'Right', 'Tempo'])
        assert.notEqual(args({}, {}, 'strong', profile)[13], 23);
      const plan = (a, queue = s.queue) => wasm.plan(s.rows, s.garbage, queue, a, 0);
      assert.ok(plan(original).length);
      for (const slots of [1, 2, 5])
        assert.equal(plan(original, observe(round, slots).queue).length, 0);
      for (const i of [10, 11, 16, 17, 19, 20]) {
        const invalid = original.slice();
        invalid[i] = Number(i === 10);
        if (i === 11) invalid[12] = 0;
        assert.equal(plan(invalid).length, 0);
      }
    }
  }
});
