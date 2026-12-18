'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { Position, location, spin } = require('./tbp-position.cjs');
const { options, supported } = require('./tbp-player.cjs');
const { start, select } = require('./tbp.cjs');
const { Round, observe, solve, strength, wasm, prove, execute } = require('../test/oracle/imports.cjs');
const { kinds, path, forms, ids, enumerate } = require('../test/oracle/reference.cjs');
const { check, squares } = require('./tbp-check.cjs');

const cli = require.resolve('./tbp-player.cjs');
const rules = { type: 'rules', randomizer: 'seven_bag' };
const suggest = { type: 'suggest' };

function transcript(messages, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    input: messages.map(m => JSON.stringify(m) + '\r\n').join(''),
    encoding: 'utf8', timeout: 15000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return { replies: result.stdout.trimEnd().split('\n').map(JSON.parse), stderr: result.stderr };
}

test('the CLI offers each independently proved WASM choice in order', () => {
  const game = new Round('battle', 1400001);
  const input = observe(game, 5);
  const { replies: [info, ready, reply, ...rest], stderr } =
    transcript([rules, start(input, game.state.board), suggest]);
  assert.equal(stderr, '');
  assert.equal(info.type, 'info');
  assert.equal(info.name, 'Z-Spin');
  assert.deepEqual(ready, { type: 'ready' });
  assert.equal(reply.type, 'suggestion');
  assert.deepEqual(rest, []);
  const analysis = solve(wasm, input, 'Tempo', { ...strength('Tempo', 'strong'), reuse: false });
  const expected = [];
  for (const candidate of analysis.candidates) {
    const proof = prove(game, input, { ...analysis, candidates: [candidate] });
    if (proof) expected.push(path(input, proof.commands).squares);
  }
  assert.deepEqual(reply.moves.map(m => squares(m.location)), expected);
});

function setup(rows, queue, hold = null, garbage = 0) {
  const game = new Round('battle', 1400002, undefined, Infinity,
    { rows, queue, hold, garbage, task: 'free' });
  return start(observe(game, Math.min(queue.length - 1, 5)), game.state.board);
}

test('a direct half-turn triple keeps priority and gets a quarter-turn alternative', () => {
  // intetrigence, 1401003 A, turn 18. That referee rejects the T at (4,3).
  const msg = setup([160, 1007, 975, 1007, 1019, 1019], 'ZSLJLZ', 'T', 2);
  msg.randomizer.bag_state = [...'IOTS'];
  const position = new Position(msg);
  const { game, input } = position.snapshot(5);
  const moves = position.suggest(options([]));
  const first = select(game, input, 'Z-Spin', moves).proof;
  assert.equal(first.result.lock.clearedRows.length, 3);
  assert.ok(first.commands.includes('rotate_180'));
  assert.ok(moves.length > 1);
  const other = select(game, input, 'Z-Spin', [moves.at(-1)]).proof;
  assert.ok(!other.commands.includes('rotate_180'));
  assert.deepEqual(path(input, other.commands).squares, squares(moves.at(-1).location));
});

test('state changes cancel pending answers and a stopped session stays silent', () => {
  const first = setup([], 'I');
  const next = setup([], 'O');
  const rejected = { type: 'error', reason: 'unsupported_rules' };
  const { replies, stderr } = transcript([
    { type: 'rules', randomizer: 'uniform' }, first, suggest,
    { type: 'rules', hold: false }, { type: 'rules', board_width: 8 },
    { type: 'rules', future: 7 }, { type: 'future' },
    first, suggest, { type: 'stop' }, suggest,
    first, suggest, next, suggest, { type: 'new_piece', piece: 'O' }, suggest,
  ]);
  assert.equal(stderr, '');
  assert.deepEqual(replies.slice(1, 5), [rejected, rejected, rejected, { type: 'ready' }]);
  assert.equal(replies.length, 6);
  assert.ok(replies.at(-1).moves.length > 0);
  assert.ok(replies.at(-1).moves.every(m => m.location.type === 'O'));
});

const move = (type, x, y, orientation = 'north', spin = 'none') =>
  ({ location: { type, x, y, orientation }, spin });

test('equivalent O anchors and an unoffered move advance the same board', () => {
  for (const [face, x, y] of [
    ['north', 0, 0], ['east', 0, 1], ['south', 1, 1], ['west', 1, 0],
  ]) {
    const pos = new Position(setup([], 'OIT'));
    pos.play(move('O', x, y, face));
    const { input } = pos.snapshot(5);
    assert.deepEqual([...input.rows.slice(-2)], [3, 3]);
    assert.equal(kinds[input.queue[0]], 'I');
  }
});

test('empty and filled hold consume two then one, with reveals on either side of play', () => {
  const msg = setup([], 'TIOZLS');
  msg.combo = 3;
  msg.back_to_back = true;
  msg.randomizer.bag_state = ['J'];
  const a = new Position(msg), b = new Position(msg);
  for (const [placement, reveals, queue, hold] of [
    [move('I', 1, 0), 'JS', 'OZLSJS', 'T'],
    [move('T', 8, 0), 'T', 'ZLSJST', 'O'],
  ]) {
    a.play(placement);
    for (const k of reveals) { a.append(k); b.append(k); }
    b.play(placement);
    const { input } = a.snapshot(5);
    assert.deepEqual(input, b.snapshot(5).input);
    assert.equal(Array.from(input.queue, i => kinds[i]).join(''), queue);
    assert.equal(kinds[input.held], hold);
    assert.equal(input.combo, 0);
    assert.equal(input.b2b, true);
  }
  const { input } = a.snapshot(5);
  assert.deepEqual([...input.rows.slice(-2)], [256, 911]);
  assert.equal(input.bag, 127 ^ (1 << kinds.indexOf('S')) ^ (1 << kinds.indexOf('T')));
  assert.throws(() => a.append('S'));
});

test('a quad digs four rows, a miss preserves B2B and a single breaks it', () => {
  const msg = setup([511, 511, 511, 511, 511], 'IOIJLZ', null, 5);
  msg.combo = 2;
  msg.back_to_back = true;
  const p = new Position(msg);
  p.play(move('I', 9, 2, 'east'));
  const { input } = p.snapshot(5);
  assert.equal(input.combo, 3);
  assert.equal(input.b2b, true);
  assert.deepEqual([...input.garbage.slice(-2)], [0, 511]);
  p.play(move('O', 0, 1));
  assert.equal(p.snapshot(5).input.combo, 0);
  assert.equal(p.snapshot(5).input.b2b, true);
  p.play(move('I', 9, 1, 'west'));
  const after = p.snapshot(5).input;
  assert.equal(after.combo, 1);
  assert.equal(after.b2b, false);
  assert.ok(!after.garbage.some(Boolean));
});

test('only the capped public queue and an applicable unordered bag reach the search', () => {
  const msg = setup([4, 9], 'TSJOIL', 'T');
  msg.queue.push('Z');
  msg.seed = 1400011;
  msg.incoming = 48;
  const altered = { ...msg, queue: [...'TSJOILI'], seed: 1400012, incoming: 0,
    randomizer: { type: 'seven_bag', bag_state: ['I'] } };
  const a = new Position(msg), b = new Position(altered);
  const { input } = a.snapshot(5);
  assert.equal(input.incoming, 0);
  assert.equal(input.canHold, false);
  assert.equal(input.bag, 127);
  assert.equal(input.queue.length, 6);
  assert.deepEqual(input, b.snapshot(5).input);
  assert.deepEqual(a.suggest(options([])), b.suggest(options([])));
  assert.deepEqual([...input.rows.slice(-2)], [4, 9]);
  assert.ok(!input.garbage.some(Boolean));
  const single = new Position(setup([], 'TTZ'));
  assert.equal(single.snapshot(1).input.canHold, false);
  assert.equal(single.snapshot(0).input.queue.length, 1);
  assert.equal(single.snapshot(0).input.canHold, false);
  single.play({ ...move('T', 2, 0), hold: true }); // not an MVP attribute
  assert.equal(single.snapshot(5).input.held, -1);
  assert.equal(single.snapshot(5).input.queue.length, 2);
});

test('unrecognized randomizers carry no future information', () => {
  const start = setup([], 'TO');
  const unknown = new Position({ ...start, randomizer: undefined });
  const future = new Position({ ...start, randomizer: { type: 'future', bag_state: ['Z'] } });
  assert.equal(supported({ type: 'rules', randomizer: 'future' }), true);
  assert.equal(future.snapshot(5).known, false);
  assert.deepEqual(future.snapshot(5).input, unknown.snapshot(5).input);
  future.append('I');
  for (const randomizer of [null, {}, { type: 1 }, { type: 'uniform' }, { type: 'general_bag' }]) {
    assert.throws(() => new Position({ ...start, randomizer }));
  }
});

test('no fabricated preview when the queue dries up, even after empty hold', () => {
  const msg = setup([], 'IT');
  delete msg.randomizer;
  const p = new Position(msg);
  p.play(move('T', 2, 0));
  assert.deepEqual(p.suggest(options([])), []);
  p.append('L');
  const { input } = p.snapshot(5);
  assert.deepEqual([...input.queue], [kinds.indexOf('L')]);
  assert.equal(kinds[input.held], 'I');
  assert.ok(p.suggest(options([])).length);
});

test('every outbound rotation has the four independently rotated TBP cells', () => {
  for (const type of kinds) for (const rotation of forms[type].keys()) {
    const p = { type, rotation, x: 3, y: 35 };
    const wire = location({ ...p, typeKey: type });
    assert.deepEqual(squares(wire), ids(p));
  }
});

test('the wire distinguishes a mini, a fifth-kick triple and a spin without a line', () => {
  for (const [rows, x, label, count] of [
    [[4, 967, 1015], 3, 'mini', 1],
    [[63, 63, 63, 63, 63, 127, 63, 959, 831, 959], 6, 'full', 3],
    [[4, 967, 1014], 3, 'mini', 0],
  ]) {
    const p = new Position(setup(rows, 'TJLZSO'));
    const target = move('T', x, 1, 'east', label);
    if (count) assert.deepEqual(p.suggest(options([]))[0], target);
    const { game, input } = p.snapshot(5);
    const { proof } = select(game, input, 'Z-Spin', [target]);
    assert.equal(spin(proof), label);
    for (const i of proof.commands.keys()) {
      assert.equal(execute(game, proof, i), i + 1 === proof.commands.length ? 'locked' : 'moved');
    }
    assert.equal(game.last.lock.dropDistance, 0);
    assert.equal(game.last.lock.clearedRows.length, count);
    p.play(target);
    assert.equal(p.snapshot(5).input.b2b, !!count);
  }
  const falling = new Position(setup([112, 544, 609, 999, 1007], 'TJLZSO'));
  assert.throws(() => falling.play(move('T', 4, 1, 'west', 'full')), /grounded T-spin/);
});

test('a sealed but grounded O is unreachable and invalidates the previous position', () => {
  const msg = setup([1022, 4, 4], 'OI');
  const sealed = move('O', 0, 0);
  const { input } = new Position(msg).snapshot(5);
  assert.ok(!enumerate(input).some(lock => lock.squares.join() === squares(sealed.location).join()));
  const { replies, stderr } = transcript([rules, msg, { type: 'play', move: sealed }, suggest]);
  assert.match(stderr, /No verified route/);
  assert.deepEqual(replies.slice(2), [{ type: 'suggestion', moves: [] }]);
});

test('blocked spawns and malformed positions cannot reuse a legal answer', () => {
  const msg = setup([], 'T');
  const blocked = structuredClone(msg);
  blocked.board[19][4] = 'G';
  assert.deepEqual(new Position(blocked).suggest(options([])), []);
  const hidden = structuredClone(msg);
  hidden.board[20][3] = 'S';
  const filled = structuredClone(msg);
  filled.board[0].fill('G');
  for (const invalid of [hidden, filled, { board: [] }, { queue: ['?'] }, { hold: 'X' },
    { combo: -1 }, { combo: 1.5 }, { back_to_back: 1 },
    { randomizer: { type: 'seven_bag', bag_state: ['S', 'S'] } }]) {
    assert.throws(() => new Position({ ...msg, ...invalid }));
  }
  const { replies, stderr } = transcript([rules, msg, hidden, suggest]);
  assert.match(stderr, /hidden row/);
  assert.deepEqual(replies.slice(2), [{ type: 'suggestion', moves: [] }]);
});

test('search limits reject invalid inputs and a smaller budget still returns a proved move', () => {
  for (const args of [['--profile', 'Sprint'], ['--quality', 'bad'], ['--budget', '501'],
    ['--width', '0'], ['--depth', '7'], ['--previews', '6'], ['--depth', '1.2'], ['--unknown']]) {
    assert.throws(() => options(args));
  }
  const start = setup([], 'SOI');
  const { replies, stderr } = transcript([rules, start, suggest], '--previews', '0',
    '--profile', 'Survival', '--quality', 'max', '--width', '32', '--depth', '3', '--budget', '1');
  assert.equal(stderr, '');
  const { game, input } = new Position(start).snapshot(0);
  assert.ok(select(game, input, 'Z-Spin', replies.at(-1).moves).proof);
});

test('two games through one process match fresh Tempo decisions and the independent grid', async () => {
  const games = await check([1400001, 1400002], 36);
  for (const game of games) {
    assert.ok(game.resets && game.holds && game.locks);
    assert.equal(game.empty, 1);
  }
  assert.ok(games.some(g => g.spins));
  assert.ok(games.some(g => g.rises));
});

test('explicit incompatible movement and malformed randomizers cannot get ready', () => {
  for (const invalid of [{ allow_180: false }, { randomizer: 7 }, { randomizer: 'general_bag' },
    { board_height: 20 }, { height: 20 }, { width: 9 }]) {
    assert.equal(supported({ type: 'rules', ...invalid }), false);
  }
});

test('help, bad options and diagnostics stay off stdout', () => {
  for (const [option, status] of [['--help', 0], ['--unexpected', 2]]) {
    const run = spawnSync(process.execPath, [cli, option], { encoding: 'utf8', timeout: 15000 });
    assert.equal(run.status, status);
    assert.equal(run.stdout, '');
    assert.ok(run.stderr.length);
  }
  const msg = setup([], 'IS');
  // The serializer puts a literal invalid "undefined" line on the pipe.
  const { replies, stderr } = transcript([rules, msg, undefined, suggest, msg, suggest]);
  assert.match(stderr, /Invalid JSON/);
  assert.deepEqual(replies.map(r => r.type), ['info', 'ready', 'suggestion']);
  assert.ok(replies.at(-1).moves.length);
});

test('quit drops queued searches and ignores any trailing input', () => {
  const msg = setup([], 'ZLTOIJ');
  const { replies, stderr } = transcript([
    rules, msg, ...Array(24).fill(suggest), { type: 'quit' }, rules, msg, suggest,
  ]);
  assert.equal(stderr, '');
  assert.deepEqual(replies.map(r => r.type), ['info', 'ready']);
});
