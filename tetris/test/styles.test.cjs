'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { record } = require('../bench/play.cjs');
const { solve } = require('../src/modules/wasm/Planner.ts');
const { compareStyles } = require('../src/modules/wasm/StyleMatch.ts');
const wasm = require('./wasm.cjs');

const setup = { mode: 'zen', seed: 42, a: 'Twist', b: 'Combo', limit: 200 };
global.window = global;
global.ZSPIN_FILES = { 'planner.worker.js': 'file:planner.worker.js' };

// Only positions may cross this boundary, never the Match, seed or hidden bag.
function workers(intercept, mode) {
  const log = [];
  global.Worker = class {
    constructor() {
      assert.ok(log.every((w) => w.closed));
      wasm.reset_planner_cache();
      this.jobs = 0;
      this.closed = false;
      log.push(this);
    }
    postMessage(data) {
      assert.equal(this.closed, false);
      const { id, inputs, profile, search } = structuredClone(data);
      assert.deepEqual(Object.keys(data).sort(), ['id', 'inputs', 'profile', 'search']);
      assert.equal(id, ++this.jobs);
      assert.equal(inputs.length, 1);
      const [input] = inputs;
      assert.equal(input.queue.length, 6);
      for (const k of ['seed', 'state', 'nextTetrominoQueue', 'random']) assert.ok(!(k in input));
      if (mode === 'blind') assert.equal(input.warning, null);
      const answer = { id, plans: [solve(wasm, input, profile, search)] };
      if (intercept?.(answer, this)) return;
      queueMicrotask(() => this.onmessage({ data: structuredClone(answer) }));
    }
    terminate() {
      assert.equal(this.onmessage, null);
      assert.equal(this.closed, false);
      this.closed = true;
    }
  };
  return log;
}

test('the two recordings match the independent benchmark input for input, including recovery and timed finishes', async () => {
  for (const opts of [
    setup,
    { ...setup, mode: 'deep', seed: 3, a: 'Survival', b: 'Cheese' },
    { ...setup, mode: 'sprint', seed: 2140109, a: 'Sprint', b: 'Finesse' },
    { ...setup, mode: 'blind', seed: 1276136, a: 'Spin', b: 'Right' },
    { ...setup, mode: 'climb', seed: 78, a: 'Center', b: 'NineZero' },
  ]) {
    const log = workers(undefined, opts.mode);
    const steps = [];
    const pair = await compareStyles(opts, new AbortController().signal, (side, n) =>
      steps.push([side, n]),
    );
    assert.deepEqual(
      log.map((w) => w.closed),
      [true, true],
    );
    for (const [side, track] of [
      ['a', pair.left],
      ['b', pair.right],
    ]) {
      const { result, replay } = record({
        mode: opts.mode,
        seed: opts.seed,
        profile: opts[side],
        previews: 5,
        quality: 'strong',
        budget: 0,
        limit: opts.limit,
      });
      const end = track.film.seek(track.film.length);
      assert.equal(result.verified, track.film.turnCount);
      assert.deepEqual(JSON.parse(end.export()), JSON.parse(replay));
      assert.deepEqual(steps.filter(([s]) => s === side).at(-1), [side, result.verified]);
    }
  }
});

test('stopping a comparison closes the active worker and cannot start the next board', async () => {
  for (const cutoff of [0, 1, 3]) {
    const abort = new AbortController();
    const log = workers((answer) => {
      if (answer.id === cutoff) {
        abort.abort();
        return true;
      }
    });
    if (!cutoff) abort.abort();
    await assert.rejects(compareStyles(setup, abort.signal, () => {}));
    assert.deepEqual(
      log.map((w) => w.closed),
      cutoff ? [true] : [],
    );
  }
});

test('a stale, interrupted or impossible plan cannot become a playable comparison', async () => {
  for (const spoil of [
    (answer) => answer.id++,
    (answer) => answer.plans.splice(0),
    (answer) => (answer.plans[0].interrupted = true),
    (answer) => (answer.plans[0].candidates.length = 0),
  ]) {
    const log = workers((answer) => {
      spoil(answer);
    });
    await assert.rejects(compareStyles(setup, new AbortController().signal, () => {}));
    assert.deepEqual(
      log.map((w) => w.closed),
      [true],
    );
  }
});

test('unsupported modes, styles, seeds and limits fail before worker creation', async () => {
  const log = workers();
  for (const patch of [
    { a: 'Combo' },
    { a: 'Sprint' },
    { b: 'toString' },
    { mode: 'lab' },
    { mode: 'rush' },
    { mode: 'rescue' },
    { seed: -1 },
    { seed: 2 ** 32 },
    { seed: 1.5 },
    { limit: Infinity },
    { limit: 0 },
  ]) {
    await assert.rejects(
      compareStyles({ ...setup, ...patch }, new AbortController().signal, () => {}),
    );
  }
  assert.equal(log.length, 0);
});
