'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../test/register.cjs');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe } = require('../src/modules/wasm/Planner.ts');
const { cells } = require('../src/modules/wasm/Route.ts');
const { execute } = require('../src/modules/wasm/Proof.ts');
const { landing, start, select } = require('./tbp.cjs');
const { run } = require('./play.cjs');

test('TBP uses the true rotation center, including all I and O orientations', () => {
  for (const [type, orientation, x, y, expected] of [
    ['I', 'north', 1, 0, [390, 391, 392, 393]],
    ['I', 'east', 0, 2, [360, 370, 380, 390]],
    ['I', 'south', 2, 0, [390, 391, 392, 393]],
    ['I', 'west', 0, 1, [360, 370, 380, 390]],
    ['O', 'north', 8, 0, [388, 389, 398, 399]],
    ['O', 'east', 8, 1, [388, 389, 398, 399]],
    ['O', 'south', 9, 1, [388, 389, 398, 399]],
    ['O', 'west', 9, 0, [388, 389, 398, 399]],
    ['T', 'east', 6, 1, [376, 386, 387, 396]],
  ]) {
    const p = landing({ type, orientation, x, y });
    assert.deepEqual(cells(p.type, p.x, p.y, p.rotation), expected);
  }
  for (const patch of [{ x: 0 }, { y: -1 }, { x: '4' }, { orientation: 'up' }, { type: 'toString' }]) {
    assert.throws(() => landing({ type: 'I', orientation: 'north', x: 4, y: 0, ...patch }));
  }
});

test('a reset sends only the public field, hold, chain, six pieces and unordered bag', () => {
  const game = new Round('battle', 332001);
  game.incoming = 9;
  game.state.addCheeseLines(1);
  game.state.comboCount = 3;
  game.state.backToBackActive = true;
  for (const key of ['currentBag', 'pieces', 'holes']) {
    Object.defineProperty(game.state, key, { get: () => assert.fail('read ' + key) });
  }
  const message = start(observe(game, 5), game.state.board);
  const board = Array.from({ length: 40 }, () => Array(10).fill(null));
  board[0] = game.state.board[39].map(c => c === null ? null : 'G');
  assert.deepEqual(message, {
    type: 'start', board, hold: null, queue: [...'TSOZJI'], combo: 3, back_to_back: true,
    randomizer: { type: 'seven_bag', bag_state: ['L'] },
  });
});

function move(type, x, y, orientation = 'north', spin = 'none') {
  return { location: { type, x, y, orientation }, spin };
}

function play(game, proof) {
  for (const i of proof.commands.keys()) {
    assert.equal(execute(game, proof, i), i === proof.commands.length - 1 ? 'locked' : 'moved');
  }
  return game.last;
}

test('only a real final rotation and a stationary drop earn the requested spin', () => {
  const game = new Round('triple', 332001);
  const suggestion = move('T', 6, 1, 'east', 'full');
  const { proof } = select(game, observe(game, 5), 'CC1', [suggestion]);
  assert.match(proof.commands.at(-2), /^rotate/);
  const { lock, attack } = play(game, proof);
  assert.equal(lock.spin, true);
  assert.equal(lock.dropDistance, 0);
  assert.equal(lock.clearedRows.length, 3);
  assert.equal(attack, 6);
});

test('reject illegal holds, unrelated alternatives and unearned spins', () => {
  const game = new Round('battle', 332001);
  const input = observe(game, 5);
  const plain = move('T', 4, 0);
  const spin = { ...plain, spin: 'full' };
  for (const moves of [[], [spin, plain], [move('I', 4, 0)], [move('T', 4, 1)],
    [{ ...plain, spin: 'other' }], [{ ...plain, hold: true }], [{ ...plain, hold: 0 }]]) {
    assert.throws(() => select(game, input, 'CC2', moves));
  }
  assert.throws(() => select(game, input, 'Sold', [plain]));
  assert.throws(() => select(game, input, 'Lemon', [spin, move('T', 5, 0)]));
  // Lemon explicitly offers multiple labels for exactly the same cells.
  const { proof, chosen } = select(game, input, 'Lemon', [spin, plain, { ...plain, spin: 'mini' }]);
  assert.deepEqual(chosen, plain);
  assert.equal(game.revision, 0);
  assert.equal(play(game, proof).lock.spin, false);
});

test('empty and filled holds execute once and keep the right piece in reserve', () => {
  const game = new Round('battle', 332001);
  const first = select(game, observe(game, 5), 'CC2', [move('S', 1, 0)]);
  assert.equal(first.proof.commands[0], 'hold');
  assert.equal(play(game, first.proof).lock.typeKey, 'S');
  assert.equal(game.state.heldTetromino.typeKey, 'T');
  assert.equal(game.state.currentTetromino.typeKey, 'O');
  const second = select(game, observe(game, 5), 'Sold', [{ ...move('T', 7, 0), hold: true }]);
  assert.equal(play(game, second.proof).lock.typeKey, 'T');
  assert.equal(game.state.heldTetromino.typeKey, 'O');
  assert.equal(game.state.currentTetromino.typeKey, 'Z');
});

test('both seats agree with the shipped WASM battle benchmark after every lock', async () => {
  const { match, options } = require('./arena.cjs');
  // A short game can end before anyone cancels. Check both seatings,
  // including that early loss, and require each seating to cover both
  // exchanges across the three streams.
  const coverage = [0, 1].map(() => ({ risen: 0, canceled: 0 }));
  for (const seed of [332001,332003,332005]) for (const swapped of [false, true]) {
    const config = options(['--seed', String(seed), '--opponent', 'Survival', '--quality', 'fast',
      '--width', '8', '--depth', '3', '--limit', '120']);
    const expected = [];
    const reference = run({
      ...config, mode: 'battle', previews: 5,
      profile: swapped ? 'Survival' : 'Tempo', opponent: swapped ? 'Tempo' : 'Survival',
      trace: ({ profile, commands, event }) => expected.push({ profile, commands, event }),
    });
    const actual = [];
    const result = await match(config, swapped, ({ profile, commands, event }) =>
      actual.push({ profile, commands, event }));
    assert.equal(result.winner, reference.winner, JSON.stringify(result.fault));
    assert.deepEqual(actual, expected);
    const seen = coverage[Number(swapped)];
    seen.risen += result.left.risen + result.right.risen;
    seen.canceled += result.left.canceled + result.right.canceled;
    for (const side of ['left', 'right']) {
      const player = result[side];
      for (const key of ['profile', 'locks', 'status', 'lines', 'score', 'attack', 'sent',
        'canceled', 'received', 'risen', 'spins', 'maxB2B', 'digest']) {
        assert.equal(player[key], reference[side][key], side + '.' + key);
      }
      assert.equal(player.attack, player.sent + player.canceled);
      assert.equal(player.received, player.risen + player.canceled + player.incoming);
      assert.equal(player.searchMs.count, player.locks);
      assert.ok(player.searchMs.total > 0);
    }
  }
  for (const { risen, canceled } of coverage) {
    assert.ok(risen > 0);
    assert.ok(canceled > 0);
  }
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function fixture(t, body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const exe = path.join(dir, 'opponent');
  fs.writeFileSync(exe, `#!/usr/bin/env node
const { appendFileSync } = require('node:fs');
const say = msg => console.log(JSON.stringify(msg));
const move = ${move.toString()};
let turn = 0;
say({type:'info', name:'Cold Clear', version:'fixture'});
require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
  appendFileSync(__filename + '.log', line + '\\n');
  const msg = JSON.parse(line);
  if (msg.type === 'rules') say({ type:'ready' });
  if (msg.type === 'suggest') { turn++; ${body} }
  if (msg.type === 'quit') process.exit(0);
});
`, { mode: 0o700 });
  return exe;
}

function cli(exe, ...args) {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'arena.cjs'), '--seed', '332001',
    '--quality', 'fast', '--opponent', 'CC1', '--opponent-ms', '0', ...args], {
    encoding: 'utf8', env: { ...process.env, ZSPIN_CC1: exe }, timeout: 10000,
  });
  assert.ifError(result.error);
  assert.ok(result.stdout, result.stderr);
  return { ...result, rows: result.stdout.trim().split('\n').map(JSON.parse) };
}

test('CLI pairs fresh processes and sends two reveals for empty hold, then one for a swap', t => {
  const exe = fixture(t, `say({ type:'suggestion',
    moves:[[move('S',1,0)], [move('T',7,0)], [move('Z',4,0)]][turn-1] });`);
  const { status, rows, stderr } = cli(exe, '--reuse', '--limit', '3', '--trace');
  assert.equal(status, 0, JSON.stringify(rows[0].fault));
  assert.deepEqual(rows.map(r => [r.swapped, r.left.profile, r.right.profile, r.winner]),
    [[false, 'Tempo', 'CC1', 'draw'], [true, 'CC1', 'Tempo', 'draw']]);
  assert.equal(stderr.trim().split('\n').map(JSON.parse).length, 12);
  for (const row of rows) {
    assert.equal(row.protocol.requests, 3);
    assert.equal(row.protocol.starts, 1);
    assert.equal(row.meter, false);
  }
  const traffic = fs.readFileSync(exe + '.log', 'utf8').trim().split('\n').map(JSON.parse);
  const sequence = ['rules', 'start', 'suggest', 'play', 'L', 'O', 'suggest', 'play', 'T',
    'suggest', 'stop', 'quit'];
  assert.deepEqual(traffic.map(m => m.piece ?? m.type), [...sequence, ...sequence]);
});

test('unsupported proposals stay invalid on both sides and keep the failure position', t => {
  const exe = fixture(t, "say({ type:'suggestion', moves:[move('O', 4, 0)] });");
  const { rows, status } = cli(exe, '--limit', '1');
  assert.equal(status, 1);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.winner, 'invalid');
    assert.equal(row.outcome, 'invalid');
    assert.equal(row.left.locks + row.right.locks, 0);
    assert.equal(row.fault.reply.moves[0].location.type, 'O');
    assert.equal(row.fault.input.queue.length, 6);
  }
});

test('a garbage rise forces stop and a fresh current board even with reuse', async t => {
  const { Opponent } = require('./tbp.cjs');
  const exe = fixture(t, `say({ type:'suggestion', moves:[turn === 1 ? move('S',1,0) : move('T',7,2)] });`);
  const previous = process.env.ZSPIN_CC1;
  process.env.ZSPIN_CC1 = exe;
  t.after(() => {
    if (previous === undefined) delete process.env.ZSPIN_CC1;
    else process.env.ZSPIN_CC1 = previous;
  });
  const api = new Opponent({ opponent: 'CC1', reuse: true, opponentMs: 0 }, performance.now() + 5000);
  const game = new Round('battle', 332001);
  game.incoming = 2;
  try {
    await api.ready();
    for (let turn = 1; turn <= 2; turn++) {
      const input = observe(game, 5);
      const { moves } = await api.suggest(game, input, turn);
      const choice = select(game, input, 'CC1', moves);
      api.accept(choice, input);
      assert.equal(play(game, choice.proof).rise, turn === 1 ? 2 : 0);
    }
    await api.quit();
  } finally {
    await api.close();
  }
  const messages = fs.readFileSync(exe + '.log', 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(messages.map(m => m.type),
    ['rules', 'start', 'suggest', 'stop', 'start', 'suggest', 'stop', 'quit']);
  const restart = messages[4];
  assert.equal(restart.hold, 'T');
  assert.deepEqual(restart.queue, [...'OZJILO']);
  assert.deepEqual(restart.randomizer.bag_state, [...'IJLSTZ']);
  assert.equal(restart.board.flat().filter(c => c === 'G').length, 18);
  assert.equal(restart.board.flat().filter(c => c === 'S').length, 4);
});

test('a missing executable, protocol error, broken JSON, empty answer or exit never wins', t => {
  const cases = [
    [path.join(os.tmpdir(), 'no-such-arena-' + process.pid), /ENOENT/],
    [fixture(t, "say({ type:'error', reason:'bad-board' });"), /bad-board/],
    [fixture(t, "console.log('{');"), /Malformed/],
    [fixture(t, "say({ type:'suggestion', moves:[] });"), /No suggestion/],
    [fixture(t, 'process.exit(7);'), /closed|exit/],
    [fixture(t, "say({ type:'suggestion', moves:[move('T', 4, 0)] }); process.exit(7);"),
      /closed|exit|EPIPE|ECONNRESET/],
  ];
  for (const [exe, reason] of cases) {
    const { rows, status } = cli(exe, '--limit', '1', '--single');
    assert.equal(status, 1);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].outcome, 'invalid');
    assert.match(rows[0].fault.reason, reason);
  }
});

test('a stalled case times out, reaps the opponent and continues to the swapped seat', t => {
  const exe = fixture(t, "appendFileSync(__filename + '.pid', process.pid + '\\n');");
  const { status, rows } = cli(exe, '--timeout-ms', '400');
  assert.equal(status, 1);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.winner, 'invalid');
    assert.match(row.fault.reason, /timeout/);
    assert.equal(row.protocol.requests, 1);
  }
  const pids = fs.readFileSync(exe + '.pid', 'utf8').trim().split('\n').map(Number);
  assert.equal(new Set(pids).size, 2);
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
});

test('a legal losing lock is adjudicated and the cap suppresses only the final rise', () => {
  const game = new Round('battle', 332001, undefined, 1);
  game.incoming = 8;
  const capped = select(game, observe(game, 5), 'CC1', [move('T', 4, 0)]);
  assert.equal(play(game, capped.proof).rise, 0);
  assert.equal(game.incoming, 8);
  const doomed = new Round('battle', 332001);
  doomed.state.board[21][4] = 1;
  const hidden = select(doomed, observe(doomed, 5), 'CC2', [move('T', 4, 19)]);
  assert.equal(play(doomed, hidden.proof).status, 'hidden');
});

test('an ordinary request can earn a local spin, but a requested spin cannot be downgraded', () => {
  function position(rows) {
    const game = new Round('battle', 332001);
    rows.forEach((mask, i) => {
      for (let x = 0; x < 10; x++) if (mask & (1 << x)) game.state.board[40 - rows.length + i][x] = 1;
    });
    return game;
  }
  // Reduced from CC1 matches on 332043 and 332041. In the first slot the
  // ordinary shortest route rotates at rest. The second changed with SRS.
  const slot = position([4, 967, 1015]);
  const { proof } = select(slot, observe(slot, 5), 'CC1', [move('T', 3, 1, 'east')]);
  assert.deepEqual(proof.commands, ['soft_drop', 'rotate', 'hard_drop']);
  const e = play(slot, proof);
  assert.equal(e.lock.spin, true);
  assert.equal(e.lock.dropDistance, 0);
  assert.equal(e.attack, 2);
  assert.equal(slot.state.backToBackActive, true);

  const corrected = position([120, 544, 609, 999, 1007]);
  const old = corrected.clone();
  old.legacyKicks = true;
  const full = [move('T', 4, 1, 'west', 'full')];
  assert.throws(() => select(old, observe(old, 5), 'CC1', full));
  const turn = select(corrected, observe(corrected, 5), 'CC1', full);
  const earned = play(corrected, turn.proof);
  assert.equal(earned.lock.spin, true);
  assert.equal(earned.lock.dropDistance, 0);

  // Remove one cell. Reaching the requested footprint now requires a fall.
  const falling = position([112, 544, 609, 999, 1007]);
  const input = observe(falling, 5);
  assert.throws(() => select(falling, input, 'CC1', [move('T', 4, 1, 'west', 'full')]));
  const plain = select(falling, input, 'CC1', [move('T', 4, 1, 'west')]);
  assert.ok(play(falling, plain.proof).lock.dropDistance > 0);
});

test('budgets distinguish fixed layers, native delay and Sold selections', () => {
  const { options } = require('./arena.cjs');
  const parse = (...args) => options(['--seed', '332001', ...args]);
  assert.equal(parse('--opponent', 'CC1', '--budget', '7').opponentMs, 7);
  assert.equal(parse('--opponent', 'Lemon').opponentMs, 50);
  assert.equal(parse('--opponent', 'Sold').selections, 2048);
  assert.equal(parse('--opponent', 'CC1', '--meter').meter, true);
  for (const args of [['--profile', 'CC1'], ['--opponent', 'bad'], ['--depth', '7'],
    ['--budget', '-1'], ['--width', '129'], ['--timeout-ms', '0'], ['--reuse'],
    ['--opponent', 'Sold', '--reuse'], ['--opponent', 'Sold', '--opponent-ms', '8'],
    ['--opponent', 'Sold', '--selections', '1000'], ['--opponent', 'CC2', '--selections', '256']]) {
    assert.throws(() => parse(...args));
  }
});

test('Sold non-T labels keep the exact landing and earn no spin credit', () => {
  const game = new Round('battle', 332004);
  const input = observe(game, 5);
  const suggestion = { ...move('I', 1, 0, 'north', 'mini'), hold: false };
  const { proof, nonT } = select(game, input, 'Sold', [suggestion]);
  assert.equal(nonT, true);
  const { lock } = play(game, proof);
  assert.equal(lock.spin, false);
  assert.deepEqual(lock.cells.map(p => p.y * 10 + p.x), [390, 391, 392, 393]);
});

test('a requested T-spin without a line must rotate into a real slot and earns no attack', () => {
  const slot = new Round('battle', 332001);
  [4, 967, 1014].forEach((r,i) => {
    for(let x=0;x<10;x++) if(r&(1<<x)) slot.state.board[37+i][x]=1;
  });
  const {proof} = select(slot,observe(slot,5),'CC1',[move('T',3,1,'east','full')]);
  assert.match(proof.commands.at(-2), /^rotate/);
  const outcome = play(slot,proof);
  assert.equal(outcome.lock.dropDistance,0);
  assert.equal(outcome.lock.clearedRows.length,0);
  assert.equal(outcome.lock.spin,false);
  assert.equal(outcome.attack,0);
  const empty = new Round('battle',332001);
  assert.throws(()=>select(empty,observe(empty,5),'CC1',[move('T',3,1,'east','full')]));
});
