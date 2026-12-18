'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Round, observe, solve, wasm, prove, execute, FAST, strength } = require('./oracle/imports.cjs');
const { kinds } = require('./oracle/reference.cjs');
function decide(g, n, opts) {
  const obs = observe(g, n);
  const a = solve(wasm, obs, 'Survival', opts);
  const p = prove(g, obs, a);
  assert.ok(p);
  // Timing and cache warmth vary. All choices, counters and proofs must match.
  const { ms, reused, ...analysis } = a;
  assert.ok(reused>=0 && reused<=analysis.expanded);
  return { p, seen: { obs, analysis, before: p.before, commands: p.commands, target: p.target } };
}
function follow(g, p) {
  for (const i of p.commands.keys())
    assert.equal(execute(g, p, i), i === p.commands.length - 1 ? 'locked' : 'moved');
}
test('hidden next pieces and private bag order never affect the choice or its execution', () => {
  for (const seed of [0, 1, 42, 160048, 0xffffffff])
    for (const n of [0, 1, 2, 3, 4, 5])
      for (const filled of [false, true]) {
        const a = new Round('blind', seed);
        const b = new Round('blind', seed, seed ^ 126579);
        if (filled)
          for (const g of [a, b]) {
            assert.ok(g.apply('hold'));
            assert.ok(g.apply('hard_drop'));
          }
        const s = b.state;
        for (let j = n; j < s.nextTetrominoQueue.length; j++) {
          const type = s.nextTetrominoQueue[j].typeKey;
          s.nextTetrominoQueue[j] = { typeKey: kinds[(kinds.indexOf(type) + 1) % 7] };
        }
        s.currentBag.reverse();
        s.pieces.next();
        const opts = n % 2 ? strength('Survival', 'strong') : FAST;
        const x = decide(a, n, opts),
          y = decide(b, n, opts);
        assert.deepEqual(x.seen, y.seen);
        follow(a, x.p);
        follow(b, y.p);
        assert.deepEqual(a.last, b.last);
      }
});
test('a blind wave and its future holes do not reach the solver', () => {
  const a = new Round('blind', 42),
    b = new Round('blind', 42, 43);
  b.pressure.next = 1;
  b.pressure.amount = 6;
  const x = decide(a, 5, FAST),
    y = decide(b, 5, FAST);
  assert.deepEqual(x.seen, y.seen);
  follow(a, x.p);
  follow(b, y.p);
  assert.equal(a.last.rise, 0);
  assert.equal(b.last.rise, 6);
});
test('a gravity step invalidates a previously approved proof before the next action', () => {
  const g = new Round('zen', 1),
    { p } = decide(g, 5, FAST);
  assert.equal(p.commands[0], 'hold');
  assert.equal(execute(g, p, 0), 'moved');
  assert.ok(g.apply('gravity', 'clock'));
  const before = structuredClone(g.state);
  assert.equal(execute(g, p, 1), 'stale');
  assert.deepEqual(structuredClone(g.state), before);
});
