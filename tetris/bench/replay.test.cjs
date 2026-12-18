'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { match, options } = require('./arena.cjs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { referee, recording } = require('./replay.cjs');
const plain = (data) =>
  JSON.parse(JSON.stringify(data, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)));

async function play(swapped, limit = 48) {
  const o = options([
    '--seed',
    '46',
    '--limit',
    String(limit),
    '--quality',
    'fast',
    '--opponent',
    'Balanced',
    '--trace',
  ]);
  const events = [];
  const result = await match(o, swapped, (t) =>
    events.push(plain({ seed: o.seed, swapped, ...t })),
  );
  assert.ok(!result.fault, result.fault?.reason);
  return [plain(result), events];
}

test('the referee reconstructs both seatings and records a playable duel at a new speed', async () => {
  for (const swapped of [false, true]) {
    const [r, trace] = await play(swapped);
    const { turns, counts } = referee(r, trace);
    assert.equal(counts.locks, 2 * r.round);
    assert.equal(turns.length, r.round);
    assert.equal(counts.attacks, r.left.attack + r.right.attack);
    assert.equal(counts.rises, r.left.risen + r.right.risen);
    const film = Replay.read(recording(r, turns, 7));
    assert.equal(film.duration, Math.round((r.round * 1000) / 7));
    assert.equal(film.duelCap, 48);
    assert.equal(film.locks.length, r.round);
    for (let i = 0; i < turns.length; i++) {
      const step = film.seek(film.locks[i]);
      for (const side of [0, 1]) {
        assert.deepEqual(step.rounds[side].last, trace[2 * i + side].event);
      }
    }
    const end = film.seek(film.length);
    assert.ok(end.ended);
    assert.equal(end.winner, r.winner);
    assert.equal(end.rounds[0].stats.sent, r.left.sent);
    assert.equal(end.rounds[1].stats.sent, r.right.sent);
  }
});

test('controls, observations, accounting and expected outcomes all bind an arena replay', async () => {
  const [r, trace] = await play(false, 8);
  const { turns } = referee(r, trace);
  for (const change of [
    ([, t]) => t.pop(),
    ([, t]) => t.push(t[0]),
    ([, t]) => t.reverse(),
    ([, t]) => t[0].commands.unshift('hold'),
    ([, t]) => (t[0].input.rows[39] ^= 1),
    ([, t]) => t[2].target.x++,
    ([, t]) => (t[1].event.lock.spin = !t[1].event.lock.spin),
    ([, t]) => t[0].event.attack++,
    ([, t]) => t[0].turn++,
    ([, t]) => (t[0].input.bag = 0),
    ([g]) => (g.left.digest = 'bad'),
    ([g]) => g.right.sent++,
    ([g]) => (g.swapped = !g.swapped),
    ([g]) => (g.winner = 'left'),
    ([g]) => (g.outcome = 'win'),
  ]) {
    const copy = structuredClone([r, trace]);
    change(copy);
    assert.throws(() => referee(...copy), String(change));
  }
  for (const pps of [0, 31, Infinity, NaN]) assert.throws(() => recording(r, turns, pps));
  assert.throws(() => recording(r, turns.slice(1)));
  assert.throws(() => recording({ ...r, outcome: 'invalid', fault: { reason: 'broken' } }, turns));
  assert.throws(() => recording({ ...r, left: { ...r.left, digest: 'bad' } }, turns));
});

test('the referee checks the last wire snapshot and binds an external placement to its actual cells', async () => {
  const { Round } = require('../src/modules/logic/Round.ts');
  const { observe } = require('../src/modules/wasm/Planner.ts');
  const { start } = require('./tbp.cjs');
  const [r, trace] = await play(true, 1);
  // Turn an internal first move into a protocol request on the same public board.
  const game = new Round('battle', r.seed);
  const left = trace[0];
  const expected = require('../test/oracle/reference.cjs').ids(left.target);
  const { landing } = require('./tbp.cjs');
  let location;
  for (const orientation of ['north', 'east', 'south', 'west'])
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 10; x++) {
        const loc = { orientation, x, y, type: left.target.type };
        try {
          const cells = require('../test/oracle/reference.cjs').ids(landing(loc));
          if (String(cells) === String(expected)) location = loc;
        } catch {}
      }
  assert.ok(location);
  left.profile = r.opponent = r.left.profile = 'CC1';
  left.reply = { moves: [{ location, spin: 'none', hold: left.target.hold }] };
  const wire = [
    { event: 'ready' },
    { event: 'turn', turn: 1, start: start(observe(game, 5), game.state.board) },
    { event: 'exit' },
  ];
  referee(r, trace, wire);
  const wrong = structuredClone(wire);
  wrong[1].start.combo++;
  assert.throws(() => referee(r, trace, wrong));
  location.x++;
  assert.throws(() => referee(r, trace, wire));
});
