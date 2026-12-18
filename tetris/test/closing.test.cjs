'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { observe, strength, solve, FAST } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const wasm = require('./wasm.cjs');
const example = fs.readFileSync(require.resolve('./cases/last-six.zspin'), 'utf8');
const film = Replay.read(example);
const strong = strength('Sprint', 'strong', 'sprint', 'Sprint', 5);
const gameAt = (n) => film.seek(film.locks[n - 1]).rounds[0];

function worker(t) {
  const entry = require.resolve('../src/planner.worker.ts');
  t.mock.method(require('../src/modules/wasm/Assets.ts'), 'loadEngine', async () => wasm);
  const before = global.self;
  const sent = [];
  global.self = { postMessage: (msg) => sent.push(msg) };
  t.after(() => {
    delete require.cache[entry];
    if (before === undefined) delete global.self;
    else global.self = before;
  });
  require(entry);
  let serial = 0;
  return async (input, profile = 'Sprint', search = strong, late = true) => {
    sent.length = 0;
    const id = ++serial;
    await self.onmessage({
      data: {
        id,
        profile,
        search,
        input,
        deadline: late ? 0 : performance.timeOrigin + performance.now() + 1000,
      },
    });
    assert(sent.length > 0);
    assert(sent.every((v, i) => v.id === id && !v.error && v.done === (i === sent.length - 1)));
    return sent.slice();
  };
}
test('a late worker still delivers a proven Sprint finish over all six known placements', async (t) => {
  const ask = worker(t);
  const game = gameAt(94);
  for (let n = 94; n < 100; ++n) {
    const input = observe(game, 5);
    const before = structuredClone(input);
    const full = solve(wasm, input, 'Sprint', strong);
    assert(full.sprintFinish);
    const replies = await ask(input);
    const first = replies[0].analysis;
    assert(first.sprintFinish, 'the closing line must survive in the first response');
    assert(!first.interrupted);
    const proof = prove(game, input, first);
    assert(proof);
    assert.equal(first.depth, 100 - n);
    assert.deepEqual(input, before);
    for (const cmd of proof.commands) assert(game.apply(cmd, 'engine'));
  }
  assert.equal(game.status, 'cleared');
  assert.equal(game.state.totalLinesCleared, 40);
  assert.equal(game.state.totalPiecesPlaced, 100);
  assert(game.last.lock.perfectClear);
});
test('the earlier game, other styles and short previews keep their usual first response', async (t) => {
  const ask = worker(t);
  for (const [n, p, k] of [
    [4, 5, 'Sprint'],
    [77, 5, 'Sprint'],
    [94, 5, 'Finesse'],
    [94, 5, 'Survival'],
    [93, 5, 'Sprint'],
    [94, 4, 'Sprint'],
    [95, 3, 'Sprint'],
    [94, 0, 'Sprint'],
    [94, 1, 'Sprint'],
    [100, 5, 'Sprint'],
  ]) {
    const game = gameAt(n);
    const input = observe(game, p);
    const replies = await ask(input, k, strength(k, 'strong', 'sprint', k, p));
    assert.equal(replies.length, 2);
    assert.deepEqual(replies[0].analysis.search, FAST);
    assert(prove(game, input, replies[0].analysis));
  }
});
test('the first response preserves a valid lock even when no perfect finish remains', async (t) => {
  const ask = worker(t);
  const game = gameAt(95);
  const input = observe(game, 5);
  const guide = solve(wasm, input, 'Sprint', strong);
  // FINISH can also mean a six-step route to 101. It is not proof of 100.
  assert.equal(guide.sprintFinish, true);
  assert.equal(guide.depth, 6);
  for (const late of [true, false]) {
    const results = await ask(input, 'Sprint', strong, late);
    assert(prove(game, input, results[0].analysis));
    assert(!results[0].analysis.sprintFinish || results[0].analysis.depth > 5);
    if (!late)
      assert.deepEqual(
        prove(game, input, results.at(-1).analysis).commands,
        prove(game, input, guide).commands,
      );
  }
});

test('an on-time result still refines the first proof under the requested settings', async (t) => {
  const ask = worker(t);
  const game = gameAt(94),
    input = observe(game, 5);
  const original = solve(wasm, input, 'Sprint', strong);
  const replies = await ask(input, 'Sprint', strong, false);
  assert.equal(replies.length, 2);
  const [first, last] = replies.map((r) => r.analysis);
  assert(first.sprintFinish && last.sprintFinish);
  assert.equal(first.search.width, FAST.width);
  assert.deepEqual(last.search, strong);
  assert.equal(last.depth, original.depth);
  assert.equal(last.cost, original.cost);
  assert.deepEqual(prove(game, input, last).commands, prove(game, input, original).commands);
  for (const search of [
    strength('Sprint', 'quick', 'sprint', 'Sprint', 5),
    strength('Sprint', 'max', 'sprint', 'Sprint', 5),
  ]) {
    const first = (await ask(input, 'Sprint', search))[0].analysis;
    assert.deepEqual(first.search, FAST);
  }
});
