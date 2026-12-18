const test = require('node:test');
const assert = require('node:assert/strict');
const wasm = require('./wasm.cjs');
const { Round } = require('../src/modules/logic/Round.ts');
const { Match } = require('../src/modules/logic/Match.ts');
const { observe, occupancy, requestArgs, FAST } = require('../src/modules/wasm/Planner.ts');

const { perfectClear } = require('../src/modules/wasm/PerfectClear.ts');
const { Snapshot } = require('../src/modules/wasm/Snapshot.ts');

function puzzle(rows, queue, held = -1) {
  const input = observe(new Round('zen', 337001), 0);
  input.rows.set(rows, 40 - rows.length);
  input.queue = Uint8Array.from(queue);
  input.y = queue[0] === 1 ? 19 : 20;
  input.held = held;
  return input;
}

test('the WASM boundary rejects bad requests and distinguishes pressure from a proof', () => {
  const o = puzzle([1008], [0]);
  const run = (limit, ms = 0) =>
    wasm.perfect_clear(o.rows, o.garbage, o.queue, requestArgs(o, 'Survival', FAST), limit, ms);
  assert.equal(run(1)[1], 1);
  for (const [limit, ms] of [[0, 0], [100001, 0], [1.5, 0], [2**32+1, 0], [1, -1], [1, 501], [1, NaN]]) {
    assert.equal(run(limit, ms).length, 0);
  }
  o.incoming = 2;
  assert.deepEqual([...run(10)], [1, 3, 0, 0]);
  o.incoming = 0;
  o.warning = { in: 1, rows: 1 };
  assert.deepEqual([...run(10)], [1, 3, 0, 0]);
  o.warning = null;
  o.queue = Uint8Array.of(1);
  o.rotation = 1;
  assert.equal(run(1).length, 0); // the game has no rotated O
  o.queue = Uint8Array.of(0);
  o.y = -1;
  o.rotation = 2;
  assert.equal(run(1).length, 0); // route requires a nonnegative pivot row
  o.y = 20;
  o.rotation = 0;
  o.queue = Uint8Array.of(0,1,2,3,4,5,6);
  assert.equal(run(1).length, 0);
});

test('a witness proves the cells and replays a real hold, two clears and a perfect clear', () => {
  const input = puzzle([1020, 960], [4, 1, 0]);
  const before = structuredClone(input);
  const result = perfectClear(wasm, input);
  assert.equal(result.status, 'solved');
  assert.deepEqual(result.steps.map(s => s.target.type), ['O', 'I']);
  assert.equal(result.steps[0].commands[0], 'hold');
  const game = new Snapshot('zen', input);
  for (const step of result.steps) {
    assert.deepEqual(occupancy(game.state.board), step.before);
    for (const cmd of step.commands) assert.ok(game.apply(cmd));
    assert.equal(game.last.lock.clearedRows.length, 1);
  }
  assert.ok(game.last.lock.perfectClear);
  assert.ok(occupancy(game.state.board).every(row => !row));
  assert.deepEqual(input, before);
});

test('a forged line, wrong cells, extra hidden draw or false clear cannot produce instructions', () => {
  const input = puzzle([1008], [0]);
  const proof = wasm.perfect_clear(input.rows, input.garbage, input.queue,
    requestArgs(input, 'Survival', FAST), 20, 0);
  for (const edit of [
    out => out[10] = 0, out => out[5] += 1, out => out[8] = 1, out => out[9] = 1,
    out => out[1] = 2, out => out[2] = -1, out => out[2] = 0,
  ]) {
    const out = proof.slice();
    edit(out);
    assert.throws(() => perfectClear({ perfect_clear: () => out }, input), /invalid|verify/i);
  }
  const bad = {perfect_clear: () => Int32Array.of(1, 1, 1, 0, 0, 4, 39, 0, 0, 0, 0)};
  assert.throws(() => perfectClear(bad, puzzle([], [0])), /verify/i);
  assert.throws(() => perfectClear({perfect_clear: () => new Int32Array()}, input), /invalid/i);
});

test('a known six-lock finish survives kicks, line shifts and a real replay round trip', () => {
  const { Match, Replay } = require('../src/modules/logic/Match.ts');
  const match = new Match('battle', 337001);
  const game = match.rounds[0];
  // A passive second player receives the real attack, without changing this field.
  function play(command) {
    assert.notEqual(match.act(0, command, 'player'), 'stale');
    if (command === 'hard_drop') assert.equal(match.act(1, 'hard_drop', 'player'), 'locked');
  }
  for (const command of [
    'move_right', 'hard_drop', 'move_to_right', 'hard_drop',
    'soft_drop', 'move_to_right', 'hard_drop', 'hold', 'move_left', 'hard_drop',
  ]) play(command);
  const input = observe(game, 5);
  assert.equal(perfectClear(wasm, input, { depth: 5 }).status, 'impossible');
  const short = perfectClear(wasm, input, { nodes: 1 });
  assert.equal(short.status, 'interrupted');
  assert.equal(short.nodes, 1);
  assert.deepEqual(short.steps, []);
  const line = perfectClear(wasm, input, { nodes: 5000 });
  assert.equal(line.status, 'solved');
  assert.equal(line.steps.length, 6);
  let kicked = false;
  for (const step of line.steps) {
    assert.deepEqual(occupancy(game.state.board), step.before);
    for (const command of step.commands) {
      play(command);
      const kick = game.state.lastKickOffset;
      if (kick && (kick.x || kick.y)) kicked = true;
    }
    assert.equal(game.last.lock.clearedRows.length, step.target.lines);
    assert.equal(game.last.lock.spin, step.target.spin);
  }
  assert.ok(kicked);
  const film = Replay.read(match.export());
  const finish = film.seek(film.length);
  assert.equal(finish.export(), match.export());
  assert.equal(film.locks.length, 10);
  assert.ok(finish.rounds[0].last.lock.perfectClear);
  assert.equal(finish.rounds[0].last.sent, 8);
  assert.equal(finish.rounds[1].stats.received, 8);
  assert.ok(occupancy(finish.rounds[0].state.board).every(row => !row));
});

test('the live pose can preserve an existing spin in a slot closed to a fresh T', () => {
  const input = puzzle([1007, 967], [2]);
  assert.equal(perfectClear(wasm, input).status, 'impossible');
  input.y = 39;
  input.rotated = true;
  const [step] = perfectClear(wasm, input).steps;
  assert.equal(step.target.spin, true);
  assert.equal(step.target.lines, 2);
  assert.deepEqual(step.commands, ['hard_drop']);
});

test('a floating roof can clear in place, including by a rotation on row 20', () => {
  for (const y of [20, 37]) {
    const input = puzzle([], [2]);
    input.rows[y] = 1023 ^ (7 << 3);
    input.rows[y+1] = 1023 ^ (1 << 4);
    const result = perfectClear(wasm, input);
    assert.equal(result.status, 'solved');
    assert.equal(result.steps[0].target.lines, 2);
    assert.equal(result.steps[0].target.y, y);
    assert.equal(result.steps[0].target.rotation, 2);
  }
});

test('a blocked queue spawn ends the line before a filled hold can bypass it', () => {
  const input = puzzle([1023 ^ 255], [0, 0, 0], 2);
  input.rows[20] = 1023 ^ (7 << 3);
  input.rows[21] = 1023 ^ (1 << 4);
  input.canHold = false;
  input.x = 1;
  input.y = 39;
  assert.equal(perfectClear(wasm, input).status, 'impossible');
  const game = new Snapshot('zen', input);
  assert.ok(game.apply('hard_drop'));
  assert.equal(game.status, 'blocked');
  // A T can spawn in that hole, clear the roof, then let the final I spawn.
  input.queue[1] = 2;
  assert.equal(perfectClear(wasm, input).status, 'solved');
});

test('a visible garbage well handles a vertical I pivot outside the wall', () => {
  const input = puzzle(Array(20).fill(1022), [0,0,0,0,0]);
  input.x = -1;
  input.y = 21;
  input.rotation = 1;
  input.garbage.set(input.rows);
  const line = perfectClear(wasm, input);
  assert.equal(line.status, 'solved');
  assert.equal(line.steps.length, 5);
  assert.ok(line.steps.every(step => step.target.lines === 4));
});

test('an unrevealed draw cannot be spent through empty hold or a dummy refill', () => {
  const input = puzzle([1008], [4, 0]);
  const g = new Snapshot('zen', input);
  Object.defineProperty(g.state, 'currentBag', { get() { assert.fail('private bag'); } });
  Object.defineProperty(g.state.nextTetrominoQueue, '0', { get() { assert.fail('hidden preview'); } });
  assert.equal(perfectClear(wasm, observe(g, 0)).status, 'impossible');
  g.state.heldTetromino = {typeKey:'I'};
  const held = perfectClear(wasm, observe(g, 0));
  assert.equal(held.status, 'solved');
  assert.equal(held.steps[0].commands[0], 'hold');
  g.state.canHold = false;
  assert.equal(perfectClear(wasm, observe(g, 0)).status, 'impossible');

  // A hidden third draw would turn this pair into a real solution.
  const pair = puzzle([1020, 960], [4, 1, 0]);
  const forged = wasm.perfect_clear(pair.rows, pair.garbage, pair.queue,
    requestArgs(pair, 'Survival', FAST), 100, 0);
  assert.equal(forged[1], 1);
  pair.queue = pair.queue.slice(0, 2);
  assert.throws(() => perfectClear({ perfect_clear: () => forged }, pair), /verify/i);
  assert.equal(perfectClear(wasm, pair).status, 'impossible');
});

test('limits are validated before WASM coercion and a warning truncates the horizon', () => {
  const input = puzzle([1008], [0,1,2]);
  for (const opts of [{depth:0}, {depth:7}, {depth:1.1}, {nodes:0}, {nodes:1.5},
    {nodes:2**32+1}, {budgetMs:NaN}, {budgetMs:Infinity}, {budgetMs:501}]) {
    assert.throws(() => perfectClear(wasm, input, opts), RangeError);
  }
  input.warning = {in:2, rows:1};
  assert.equal(perfectClear(wasm, input).status, 'solved');
  input.queue[0] = 4;
  assert.equal(perfectClear(wasm, input).status, 'pressure');
  assert.equal(perfectClear(wasm, input, {depth:1}).status, 'impossible');
});

test('All clear prepares low fields between proofs, and only the exact solver promises a finish',()=>{
  const {solve,strength,observe}=require('../src/modules/wasm/Planner.ts');
  const {prove}=require('../src/modules/wasm/Proof.ts');
  const m=new Match('zen',342501);
  let setups=0;
  for(let turn=0;turn<30;turn++){
    const g=m.rounds[0], view=observe(g,5);
    const analysis=solve(wasm,view,'Perfect',strength('Perfect','strong','zen'));
    if(analysis.finish.status!=='solved'){
      assert.equal(analysis.preparing,true);
      assert.equal(analysis.finish.steps.length,0);
      setups++;
    }else assert.equal(analysis.preparing,undefined);
    const proof=prove(g,view,analysis);
    assert.ok(proof);
    proof.commands.forEach((cmd,i)=>assert.equal(m.act(0,cmd,'engine',proof,i),cmd==='hard_drop'?'locked':'moved'));
  }
  assert.ok(setups>0);
  assert.ok(m.rounds[0].stats.perfect>=2);
});

test('All clear uses Survival between proofs with a short queue, pressure, tall field or a flying packet',()=>{
  const {solve,strength,observe}=require('../src/modules/wasm/Planner.ts');
  for(const variant of ['blind','none','wave','high','flight','ready','gray']){
    const m=new Match(({blind:'blind',wave:'flood',flight:'rush',ready:'rush',gray:'dig'})[variant]??'zen',25);
    const g=m.rounds[0];
    if(variant==='high')g.state.board[33][0]=1;
    if(variant==='flight')g.transit.send(2);
    if(variant==='ready')g.incoming=2;
    const view=observe(g,variant==='none'?0:5,{at:200,interval:200});
    const a=solve(wasm,view,'Perfect',strength('Perfect','strong',m.mode));
    assert.equal(a.preparing,false,variant);
    assert.notEqual(a.finish.status,'solved');
    const base=solve(wasm,view,'Survival',strength('Survival','strong',m.mode,'Perfect'));
    assert.deepEqual(a.candidates,base.candidates);
  }
});
