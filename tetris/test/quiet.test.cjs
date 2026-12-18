'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Round } = require('../src/modules/logic/Round.ts');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { observe, solve, strength, requestArgs } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const wasm = require('./wasm.cjs');

const config = strength('Survival', 'strong', 'blind', 'Survival', 4);
const argsFor = (s) => requestArgs(s, 'Survival', config);

test('Blind counts only public locks since the latest actual rise, including on replay', () => {
  const match = new Match('blind', 1282101);
  const game = match.rounds[0];
  let quiet = 0;
  let rises = 0;
  const ages = [];
  for (let i = 0; i < 120 && !match.ended; i++) {
    const input = observe(game, 4);
    assert.equal(input.warning, null);
    assert.equal(input.quietLocks, quiet);
    ages.push(quiet);
    const other = game.clone();
    other.pressure.next = 99;
    other.pressure.amount = 1000;
    assert.deepEqual(observe(other, 4), input);
    assert.deepEqual(Array.from(argsFor(input).slice(21)), [quiet]);
    const plan = solve(wasm, input, 'Survival', config);
    const proof = prove(game, input, plan);
    assert.ok(proof);
    for (const [index, command] of proof.commands.entries()) {
      assert.equal(game.quietLocks, quiet);
      assert.match(match.act(0, command, 'engine', proof, index), /^(moved|locked)$/);
    }
    if (game.last.rise) rises++;
    quiet = game.last.rise ? 0 : quiet + 1;
  }
  assert.ok(rises >= 5);
  const replay = Replay.read(match.recording().data);
  for (let i = ages.length - 1; i >= 0; i--) {
    const resumed = replay.seek(replay.locks[i - 1] ?? 0);
    assert.equal(observe(resumed.rounds[0], 4).quietLocks, ages[i]);
  }
});

test('the four-preview timing check requires Survival and never accepts a warning', () => {
  const input = observe(new Round('blind', 5), 4);
  const call = (args) => wasm.plan(input.rows, input.garbage, input.queue, args, 0);
  const args = argsFor(input);
  assert.equal(args[0], 7);
  assert.equal(args[13], 18);
  assert.equal(args.length, 22);
  assert.ok(call(args).length > 0);
  assert.equal(call(args.slice(0, 21)).length, 0);
  for (const index of [0, 11, 12, 13, 21]) {
    const invalid = args.slice();
    invalid[index] = index === 13 ? 21 : index === 21 ? 15 : 1;
    assert.equal(call(invalid).length, 0);
  }
  for (const age of [-1, 15, 1.2, Infinity, null]) {
    assert.throws(() => argsFor({ ...input, quietLocks: age }), /Invalid Blind/);
  }
  assert.throws(() => argsFor({ ...input, warning: { in: 1, rows: 4 } }), /Invalid Blind/);
  for (const mode of ['zen', 'climb', 'burst', 'battle', 'dig']) {
    const other = observe(new Round(mode, 5), 4);
    assert.equal(other.quietLocks, undefined);
    assert.notEqual(argsFor(other)[0], 7);
  }
  for (const quality of ['quick', 'max']) {
    assert.equal(
      requestArgs(input, 'Survival', strength('Survival', quality, 'blind', 'Survival', 4))[0],
      4,
    );
  }
});

test('the cost of a possible rise is recomputed on cached boards', () => {
  const game = new Round('blind', 42);
  game.state.addCheeseLines(14);
  const input = observe(game, 4);
  const costs = new Set();
  for (const quietLocks of [0, 8, 12, 14, 6, 2, 0]) {
    const position = { ...input, quietLocks };
    const cached = solve(wasm, position, 'Survival', config);
    const fresh = solve(wasm, position, 'Survival', { ...config, reuse: false });
    assert.equal(cached.cost, fresh.cost);
    assert.deepEqual(cached.candidates, fresh.candidates);
    assert.deepEqual(cached.continuation, fresh.continuation);
    costs.add(cached.cost);
  }
  assert.ok(costs.size >= 2);
  const request = observe(game, 4);
  const plan = solve(wasm, request, 'Survival', config);
  assert.ok(prove(game, request, plan));
  request.quietLocks = 14;
  assert.equal(prove(game, request, plan), null);
});

test('a Blind diagnostic restores the public clock with the board', () => {
  const { inspect } = require('../bench/inspect.cjs');
  const game = new Round('blind', 42);
  game.state.addCheeseLines(14);
  game.quietLocks = 14;
  const input = observe(game, 4);
  const analysis = solve(wasm, input, 'Survival', { ...config, reuse: false });
  const proof = prove(game, input, analysis);
  const diagnose = (age, mode = 'blind') =>
    inspect(
      JSON.stringify({
        input: {
          ...input,
          quietLocks: age,
          rows: [...input.rows],
          garbage: [...input.garbage],
          queue: [...input.queue],
        },
        mode,
        search: { ...config, reuse: false },
        profile: 'Survival',
      }),
    );
  const restored = diagnose(14);
  assert.deepEqual(restored.target, proof.target);
  assert.equal(restored.expanded, analysis.expanded);
  assert.throws(() => diagnose(-1), /Invalid position/);
  assert.throws(() => diagnose(15), /Invalid position/);
  assert.throws(() => diagnose(3, 'zen'), /Invalid position/);
});

test('the public timing check works with three and four previews on the standard cost model', () => {
  const pos = new Round('blind', 17);
  pos.state.addCheeseLines(14);
  pos.quietLocks = 13;
  for (const n of [3, 4]) {
    const view = observe(pos, n);
    const options = strength('Survival', 'strong', 'blind', 'Survival', n);
    const args = requestArgs(view, 'Survival', options);
    assert.equal(args[0], 7);
    assert.equal(args[13], 18);
    assert.equal(args[21], 13);
    const solveWith = (args, pieces = view.queue) =>
      wasm.plan(view.rows, view.garbage, pieces, args, 0);
    assert.ok(solveWith(args).length > 0);
    for (const count of [1, 2, 3])
      assert.equal(solveWith(args, view.queue.slice(0, count)).length, 0);
    assert.equal(solveWith(args, observe(pos, 5).queue).length, 0);
    for (const [key, value] of [
      [10, 1],
      [11, 1],
      [12, 1],
      [13, 21],
      [16, 0],
      [17, 0],
      [19, 0],
      [20, 0],
      [21, 15],
    ]) {
      const invalid = args.slice();
      invalid[key] = value;
      assert.equal(solveWith(invalid).length, 0);
    }
    for (const cfg of [
      strength('Survival', 'quick', 'blind', 'Survival', n),
      strength('Survival', 'max', 'blind', 'Survival', n),
      strength('Survival', 'strong', 'blind', 'Spin', n),
      strength('Survival', 'strong', 'burst', 'Survival', n),
      { ...options, adaptive: false },
    ])
      assert.equal(requestArgs(view, 'Survival', cfg)[0], 4);
  }
});

test('the clock stays off for queues shorter than three previews', () => {
  const pos = new Round('blind', 42);
  for (const n of [0, 1, 2]) {
    const view = observe(pos, n);
    const options = strength('Survival', 'strong', 'blind', 'Survival', n);
    const args = requestArgs(view, 'Survival', options);
    assert.equal(args[0], 4);
    assert.deepEqual(requestArgs(view, 'Survival', { ...options, blindRisk: true }), args);
  }
});

test('the timed Blind search can spend the unused layers on more boards under pressure', () => {
  for (const n of [3, 4]) {
    const options = { ...strength('Survival', 'strong', 'blind', 'Survival', n), showLine: true };
    for (const [count, target] of [
      [0, 24],
      [4, 24],
      [5, 64],
      [12, 64],
    ]) {
      const width = n === 3 ? target : 24;
      const round = new Round('blind', 152);
      round.state.addCheeseLines(count);
      round.quietLocks = 10;
      const input = observe(round, n);
      const plan = solve(wasm, input, 'Survival', options);
      assert.equal(plan.width, width);
      assert.ok(prove(round, input, plan));
      const control = solve(wasm, input, 'Survival', { ...options, width, reuse: false });
      for (const key of ['cost', 'candidates', 'continuation', 'line'])
        assert.deepEqual(plan[key], control[key]);
      assert.equal(solve(wasm, input, 'Survival', { ...options, blindRisk: false }).width, 24);
    }
  }
});

test('five-preview Blind risk requires Strong or Max Survival and five real previews', () => {
  const round = new Round('blind', 42);
  const input = observe(round, 5);
  const search = strength('Survival', 'strong', 'blind', 'Survival', 5);
  const args = requestArgs(input, 'Survival', search);
  const wire = (a, queue = input.queue) => wasm.plan(input.rows, input.garbage, queue, a, 0);
  assert.equal(args[0], 7);
  assert.equal(args[13], 21);
  assert.equal(args[21], 0);
  assert.ok(wire(args).length);
  assert.equal(wire(args, input.queue.slice(0, 5)).length, 0);
  for (const [i, v] of [
    [11, 1],
    [10, 1],
    [13, 18],
    [13, 17],
    [21, 15],
    [19, 0],
  ]) {
    const changed = args.slice();
    changed[i] = v;
    assert.equal(wire(changed).length, 0);
  }
  for (const options of [
    strength('Survival', 'max', 'blind', 'Survival'),
    strength('Survival', 'strong', 'torrent', 'Survival', 5),
    strength('Survival', 'strong', 'blind', 'Spin', 5),
    { ...search, blindRisk: false },
    { ...search, carryCosts: false },
    { ...search, forecast: false },
  ])
    assert.equal(requestArgs(input, 'Survival', options)[0], 4);
  assert.throws(
    () => requestArgs({ ...input, quietLocks: 15 }, 'Survival', search),
    /Invalid Blind/,
  );
});

test('a five-preview cached landing still pays for the current public age', () => {
  const round = new Round('blind', 42);
  round.state.addCheeseLines(14);
  const input = observe(round, 5);
  const options = strength('Survival', 'strong', 'blind', 'Survival', 5);
  const costs = new Set();
  for (const age of [0, 11, 5, 14, 2, 13, 0]) {
    const data = { ...input, quietLocks: age };
    const shared = solve(wasm, data, 'Survival', options);
    const fresh = solve(wasm, data, 'Survival', { ...options, reuse: false });
    assert.equal(shared.cost, fresh.cost);
    assert.deepEqual(shared.candidates, fresh.candidates);
    assert.deepEqual(shared.continuation, fresh.continuation);
    costs.add(shared.cost);
  }
  assert.ok(costs.size >= 2);
});

test('Max uses only the public quiet count for its full-preview Blind request', () => {
  const input = observe(new Round('blind', 1460), 5);
  const search = strength('Survival', 'max', 'blind', 'Survival', 5);
  const wire = (args, queue = input.queue) => wasm.plan(input.rows, input.garbage, queue, args, 0);
  for (const quietLocks of [0, 7, 14]) {
    const args = requestArgs({ ...input, quietLocks }, 'Survival', search);
    assert.deepEqual([args[0], args[13], args[14], args[21]], [7, 21, 64, quietLocks]);
    assert.ok(wire(args).length);
    assert.equal(wire(args, input.queue.slice(0, 5)).length, 0);
    for (const [index, value] of [
      [21, -1],
      [21, 15],
      [13, 18],
      [10, 1],
      [11, 1],
      [19, 0],
    ]) {
      const invalid = args.slice();
      invalid[index] = value;
      assert.equal(wire(invalid).length, 0);
    }
  }
  for (const previews of [0, 1, 2, 3, 4, undefined]) {
    const shorter = strength('Survival', 'max', 'blind', 'Survival', previews);
    assert.equal(shorter.width, 80);
    assert.equal(shorter.blindRisk, undefined);
    assert.equal(requestArgs(input, 'Survival', shorter)[0], 4);
  }
});
