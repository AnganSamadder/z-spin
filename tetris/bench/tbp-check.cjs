#!/usr/bin/env node
'use strict';
// Offline compatibility check. Drive the real process, replay its controls on
// the reference grid, and compare every first choice with the local planner.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const { createInterface } = require('node:readline');
const { Round, reconcile, observe, solve, strength, wasm, prove, execute } =
  require('../test/oracle/imports.cjs');
const { kinds, path, forms, occupied } = require('../test/oracle/reference.cjs');
const { otherKicks } = require('../test/oracle/quarter.cjs');
const { start, select } = require('./tbp.cjs');

// Rotate north's cells around the TBP mino, separately from both adapters.
function squares({ type, orientation, x, y }) {
  const turns = ['north', 'east', 'south', 'west'].indexOf(orientation);
  assert.ok(turns >= 0);
  return forms[type][0].map(([dx, row]) => {
    let dy = Number(type === 'O') - row;
    for (let i = 0; i < turns; i++) [dx, dy] = [dy, -dx];
    assert.ok(x + dx >= 0 && x + dx < 10 && y + dy >= 0 && y + dy < 40);
    return (39 - (y + dy)) * 10 + x + dx;
  }).sort((a, b) => a - b);
}

function lock(game, proof) {
  for (const i of proof.commands.keys()) {
    assert.equal(execute(game, proof, i), i + 1 === proof.commands.length ? 'locked' : 'moved');
  }
}

function judge(game, input, move) {
  const { proof } = select(game, input, 'Z-Spin', [move]);
  const ref = path(input, proof.commands);
  assert.deepEqual(squares(move.location), ref.squares);
  assert.equal(ref.hold, move.location.type !== kinds[input.queue[0]]);
  assert.equal(ref.spin, move.spin !== 'none' && ref.lines > 0);
  if (move.spin !== 'none') {
    assert.equal(ref.distance, 0);
    assert.match(proof.commands.at(-2), /^rotate/);
    // The grid pays spins only on clears. Check even a zero-line label
    // against the nose of its rotated T and the reference SRS kick list.
    const { x, y, rotation } = ref.p;
    const [nx, ny] = forms.T[rotation][3];
    const filled = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      .filter(([dx, dy]) => occupied(input.rows, x + dx, y + dy));
    assert.ok(filled.length >= 3);
    const fronts = filled.filter(([dx, dy]) => dx * nx + dy * ny > 0);
    const prev = path(input, proof.commands.slice(0, -2)).p;
    const fifth = otherKicks[prev.rotation + '->' + rotation]?.at(-1);
    const upgrade = fifth && prev.x + fifth[0] === x && prev.y - fifth[1] === y;
    assert.equal(move.spin, fronts.length === 2 || upgrade ? 'full' : 'mini');
  }
  assert.deepEqual([...proof.rows], ref.after);
  assert.deepEqual(proof.result.lock.clearedRows, ref.clears);
  assert.equal(proof.result.attack, ref.attack);
  assert.equal(proof.result.lock.scoreDelta, ref.scoreDelta);
  return proof;
}

async function duel(seed, limit, send, receive) {
  const game = new Round('battle', seed, seed, limit);
  const other = new Round('battle', seed, seed ^ 0x530b2173, limit);
  const hash = createHash('sha256');
  const stats = { seed, limit, locks: 0, candidates: 0, holds: 0, empty: 0, spins: 0, resets: 0, rises: 0 };
  let played, draws;
  while (stats.locks < limit && game.status === 'playing' && other.status === 'playing') {
    const input = observe(game, 5);
    if (!played || game.last.rise || stats.locks === 12) {
      if (played) {
        stats.resets++;
        if (stats.resets % 2) send({ type: 'stop' });
      }
      send(start(input, game.state.board));
    } else {
      const play = { type: 'play', move: played };
      if (stats.locks % 2) send(play);
      for (const i of input.queue.slice(-draws)) send({ type: 'new_piece', piece: kinds[i] });
      if (!(stats.locks % 2)) send(play);
    }
    send({ type: 'suggest' });
    const { moves } = await receive('suggestion');
    assert.ok(moves.length, 'Empty suggestion at turn ' + (stats.locks + 1));
    stats.candidates += moves.length;
    const [first] = moves.map(move => judge(game, input, move));
    // The real host has pending rows. The player cannot see or veto on them.
    const replacement = input.held < 0 ? input.queue[1] : input.held;
    const publicInput = { ...input, incoming: 0, canHold: replacement !== input.queue[0] };
    const analysis = solve(wasm, publicInput, 'Tempo', { ...strength('Tempo', 'strong'), reuse: false });
    const expected = prove(game, input, { ...analysis, depth: 0 });
    assert.deepEqual(first.result.lock.cells, expected.result.lock.cells);
    assert.equal(first.target.hold, expected.target.hold);
    assert.equal(first.result.lock.spin, expected.result.lock.spin);

    const rival = observe(other, 5);
    const response = solve(wasm, rival, 'Survival', { ...strength('Survival', 'quick'), reuse: false });
    lock(game, first);
    lock(other, prove(other, rival, response));
    reconcile(game, other);
    played = moves[0];
    draws = first.target.hold && input.held < 0 ? 2 : 1;
    stats.holds += Number(first.target.hold);
    stats.empty += draws - 1;
    stats.spins += Number(game.last.lock.spin);
    stats.rises += Number(game.last.rise > 0);
    stats.locks++;
    hash.update(JSON.stringify([played, first.commands, game.last]) + '\n');
  }
  send({ type: 'stop' });
  return { ...stats, status: [game.status, other.status], sha256: hash.digest('hex') };
}

async function check(seeds, limit) {
  const child = spawn(process.execPath, [require.resolve('./tbp-player.cjs')]);
  const closed = once(child, 'close');
  const kill = () => child.kill('SIGKILL');
  const timeout = setTimeout(kill, 120000);
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const send = msg => child.stdin.write(JSON.stringify(msg) + '\n');
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function receive(type) {
    const line = await lines.next();
    assert.ok(!line.done, stderr || 'Unexpected EOF');
    const msg = JSON.parse(line.value);
    assert.equal(msg.type, type);
    return msg;
  }
  try {
    assert.equal((await receive('info')).name, 'Z-Spin');
    send({ type: 'rules', randomizer: 'seven_bag' });
    await receive('ready');
    const games = [];
    for (const seed of seeds) games.push(await duel(seed, limit, send, receive));
    send({ type: 'quit' });
    assert.deepEqual(await closed, [0, null]);
    assert.equal((await lines.next()).done, true);
    assert.equal(stderr, '');
    return games;
  } finally {
    clearTimeout(timeout);
    kill();
  }
}

if (require.main === module) {
  check([1400001, 1400002, 1400003, 1400004], 180)
    .then(games => console.log(JSON.stringify(games, null, 2)))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { check, squares };
