'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { options } = require('./tbp-player.cjs');
const { squares } = require('./tbp-check.cjs');
const { Intetrigence } = require('./tbp-intetrigence.cjs');

const args = ['--rules', 'intetrigence'];
const move = (type, x, y, orientation = 'north', spin = 'none') =>
  ({ location: { type, orientation, x, y }, spin });

function start(rows, queue, hold = null, combo = 0, back_to_back = false) {
  const board = Array.from({ length: 40 }, (_, y) =>
    Array.from({ length: 10 }, (_, x) => (rows[y] & (1 << x)) ? 'G' : null));
  return { type: 'start', board, queue: [...queue], hold, combo, back_to_back };
}

function transcript(msg, played) {
  const events = [{ type: 'rules' }, msg];
  if (played) events.push({ type: 'play', move: played });
  events.push({ type: 'suggest' });
  const result = spawnSync(process.execPath, [require.resolve('./tbp-player.cjs'), ...args], {
    input: events.map(e => JSON.stringify(e) + '\n').join(''), encoding: 'utf8', timeout: 15000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const [info, ready, reply] = result.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(info.type, 'info');
  assert.deepEqual(ready, { type: 'ready' });
  assert.equal(reply.type, 'suggestion');
  return { moves: reply.moves, stderr: result.stderr };
}

test('the compatibility setting is explicit and does not mask unknown rules', () => {
  assert.ok(!Object.hasOwn(options([]), 'rules'));
  assert.equal(options(args).rules, 'intetrigence');
  assert.throws(() => options(['--rules', 'other']), /rules/);
});

test('the CLI can continue after the referee awards an immobile Z mini', () => {
  const msg = start([895, 1007, 1007, 975, 743, 998, 994, 864], 'ZJOTLI', 'T');
  const { moves, stderr } = transcript(msg, move('Z', 4, 3, 'north', 'mini'));
  assert.equal(stderr, '');
  assert.ok(moves.length);
});

test('none of the three archived impossible T placements can be offered or echoed', () => {
  for (const [rows, queue, hold, x, y, face] of [
    [[991, 1007, 1007, 959, 927, 799, 959, 899, 897, 641, 513], 'LZJTOS', 'T', 6, 5, 'north'],
    [[1019, 1019, 1007, 975, 1019, 1009, 953, 12], 'TIOSLJ', 'L', 2, 5, 'east'],
    [[991, 911, 987, 968, 136], 'TJOSOL', 'I', 5, 1, 'south'],
  ]) {
    const message = start(rows, queue, hold, 0, true);
    const target = move('T', x, y, face, 'full');
    const p = new Intetrigence(message);
    assert.throws(() => p.play(target), /route/);
    const moves = p.suggest(options(args));
    assert.ok(moves.length);
    for (const m of moves) {
      assert.notDeepEqual(squares(m.location), squares(target.location));
      new Intetrigence(message).play(m);
    }
  }
});

test('a two-corner T can earn an immobility mini on a clear', () => {
  // 1401003 B, turn 24. This T has fewer than three corners.
  const t = new Intetrigence(start([1015, 1015, 1015, 1007, 975, 1007, 995, 999, 995, 194, 128],
    'TIOSLJ', 'T'));
  assert.throws(() => t.play(move('T', 3, 6)), /spin/);
  t.play(move('T', 3, 6, 'north', 'mini'));
  assert.equal(t.combo, 1);
  assert.equal(t.b2b, true);
  assert.equal(t.queue.join(''), 'IOSLJ');
  assert.ok(t.suggest(options(args)).length);
});

test('the sixth half-turn kick and alternate I order can reach otherwise sealed cells', () => {
  const j = new Intetrigence(start([511, 862, 0, 951], 'JL'));
  const kick = move('J', 6, 2, 'south', 'mini');
  assert.match(j.find(kick.location).path, /2$/);
  j.play(kick);
  assert.equal(j.combo, 0);
  assert.equal(j.b2b, false);

  const i = new Intetrigence(start([990, 0, 999], 'IJ'));
  const well = move('I', 2, 1); // equivalent south anchor
  assert.equal(i.find(well.location).alternate, true);
  i.play(well);
  assert.equal(i.layout.rows.at(-2), 30);
});

test('a zero-line fifth kick earns full, resets combo and keeps B2B', () => {
  const p = new Intetrigence(start([8, 0, 40, 0, 16], 'TI', null, 3, true));
  const kick = move('T', 4, 1, 'east', 'full');
  assert.throws(() => p.play({ ...kick, spin: 'mini' }), /spin/);
  p.play(kick);
  assert.equal(p.combo, 0);
  assert.equal(p.b2b, true);
});

test('an all-clear continues B2B, ordinary singles break it and a quad removes garbage', () => {
  for (const [rows, pc] of [[[1008], true], [[1008, 512], false]]) {
    const p = new Intetrigence(start(rows, 'IT', null, 1, true));
    p.play(move('I', 1, 0));
    assert.equal(p.b2b, pc);
    assert.equal(p.combo, 2);
  }
  const quad = new Intetrigence(start(Array(5).fill(511), 'IT'));
  quad.play(move('I', 9, 2, 'east'));
  assert.equal(quad.layout.garbage, 1);
  assert.equal(quad.b2b, true);
});

test('locks above row 19 survive unless the next spawn is blocked', () => {
  for (const x of [0, 4]) {
    const p = new Intetrigence(start(Array(20).fill(511), 'OT', 'J'));
    p.play(move('O', x, 20));
    assert.deepEqual(p.layout.rows.slice(18, 20), [3 << x, 3 << x]);
    assert.equal(p.suggest(options(args)).length > 0, x === 0);
  }
  const hidden = new Intetrigence(start([...Array(19).fill(0), 15, 1008], 'IT'));
  hidden.play(move('I', 1, 20));
  assert.equal(hidden.combo, 1);
  assert.deepEqual(hidden.layout.rows.slice(19, 21), [0, 15]);
});

test('clutch raises the next active spawn after compaction, never a held piece', () => {
  const p = new Intetrigence(start([...Array(18).fill(0), 16, 1007], 'IT', 'J'));
  p.play(move('I', 4, 21, 'east'));
  assert.equal(p.combo, 1);
  assert.deepEqual(p.layout.rows.slice(18, 22), [16, 16, 16, 16]);
  assert.equal(p.legal('J').size, 0);
  const [choice] = p.suggest(options(args));
  assert.equal(choice.location.type, 'T');
  p.play(choice);
  assert.equal(p.queue.length, 0);
});

test('a projected target above the ceiling is skipped without changing the real board', () => {
  const msg = start([...Array(35).fill(0), 672, 32, 282], 'I', null, 1);
  const p = new Intetrigence(msg);
  const original = structuredClone(p.layout);
  const moves = p.suggest(options([...args, '--quality', 'fast']));
  assert.ok(moves.length);
  assert.deepEqual(p.layout, original);
  for (const m of moves) new Intetrigence(msg).play(m);
});

test('the fallback obeys the preview cap, hold and public queue reveals', () => {
  const high = start(Array(20).fill(511), 'OI');
  const p = new Intetrigence(high);
  const blind = options([...args, '--previews', '0']);
  assert.equal(p.suggest(blind)[0].location.type, 'O');
  const [choice] = p.suggest(options(args));
  assert.equal(choice.location.type, 'I');
  p.play(choice);
  assert.equal(p.layout.hold, 'O');
  assert.equal(p.layout.garbage, 16);
  assert.deepEqual(p.suggest(blind), []);
  p.append('T');
  p.play(move('O', 0, 16));
  assert.equal(p.layout.hold, 'T');
  assert.deepEqual(p.queue, []);
});

test('a sealed cavity, floating move, bad hold and unproved spin are rejected', () => {
  assert.throws(() => new Intetrigence(start(Array(40).fill(1023), 'T')), /Complete/);
  const msg = start([1022, 4, 4], 'OI');
  for (const m of [move('O', 0, 0), move('O', 4, 5), move('T', 4, 1), move('O', 4, 1, 'north', 'mini')]) {
    assert.throws(() => new Intetrigence(msg).play(m), /route|hold|spin/);
  }
  const { moves, stderr } = transcript(msg, move('O', 0, 0));
  assert.deepEqual(moves, []);
  assert.match(stderr, /No verified intetrigence route/);
});

test('previews, the optional bag and the planner budget cannot authorize an unseen swap', () => {
  const msg = start([911, 734], 'JIZOTS');
  msg.randomizer = { type: 'seven_bag', bag_state: ['L'] };
  const changed = { ...start([911, 734], 'JTLSIO'), seed: 1, incoming: 200,
    randomizer: { type: 'seven_bag', bag_state: ['Z'] } };
  const blind = options([...args, '--previews', '0']);
  const a = new Intetrigence(msg);
  assert.deepEqual(a.suggest(blind), new Intetrigence(changed).suggest(blind));
  for (const budget of [0, 1]) {
    const moves = a.suggest({ ...blind, budget, profile: 'Survival', width: 1, depth: 1 });
    assert.ok(moves.length);
    for (const m of moves) {
      assert.equal(m.location.type, 'J');
      new Intetrigence(msg).play(m);
    }
  }
  assert.throws(() => a.append('J'), /Invalid new piece/);
});
