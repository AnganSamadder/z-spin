/**
 * A deliberately simple hypothetical versus test. NOT a clone of a service's
 * attack rules. Two ordinary game replays are advanced one lock per side.
 */
'use strict';
const assert = require('node:assert/strict');
const { steps, game, write } = require('./replay.cjs');
const { policy } = require('./beam.cjs');
const { Protocol, reference, names } = require('./cc2.cjs');
const events = new Map();
const width = +(process.env.ZSPIN_WIDTH || 6);
const depth = +(process.env.ZSPIN_DEPTH || 3);
const reuse = process.env.ZSPIN_REUSE === 'yes';
const requestMs = +(process.env.ZSPIN_REQUEST_MS || 8);
const external = Object.keys(names);
const faults = [
  'unreachable',
  'no-suggestion',
  'bad-reserve',
  'hold-out',
  'timeout',
  'stalled',
  'replan',
  'replan-loop',
  'double-lock',
];

const spinRules = new Set(['spin', 'spin-no-block', 'spin-column', 'spin-column-no-block']);
function columnHoles(nextHole, count) {
  // Keep the per-row stream aligned with independent draws, even on a shared column.
  const gap = nextHole();
  for (let row = 1; row < count; row++) nextHole();
  return () => gap;
}

function seat(holeSeed, rule) {
  const spinScoring = spinRules.has(rule);
  const block = !(rule === 'immediate' || rule.endsWith('-no-block'));
  const s = {
    holeSeed,
    columnHoles: rule.includes('-column') ? columnHoles : undefined,
    incoming: 0,
    generated: 0,
    canceled: 0,
    sent: 0,
    emitted: 0,
    risen: 0,
    received: 0,
    streak: 0,
    b2b: false,
    maxQueue: 0,
  };
  s.receive = (amount) => {
    s.received += amount;
    s.incoming += amount;
    s.maxQueue = Math.max(s.maxQueue, s.incoming);
  };
  s.resolve = (result, turn, cap) => {
    if (result.gameOver) return 0;
    const n = result.clearedLines;
    assert(Number.isInteger(n) && n >= 0 && n <= 4);
    if (rule === 'solo') return 0;
    s.streak = n ? s.streak + 1 : 0;
    const label = result.displayInfo?.clearType || '';
    const spin = spinScoring && label.includes('SPIN');
    const perfect = spinScoring && label.includes('PERFECT');
    const difficult = spin || n === 4;
    let attack =
      (spin ? [0, 2, 4, 6][n] : [0, 0, 1, 2, 4][n]) + Number(s.b2b && difficult) + 6 * Number(perfect);
    if (n) s.b2b = difficult;
    if (rule === 'combo' || spinScoring) attack += Math.min(4, Math.max(0, Math.floor((s.streak - 1) / 2)));
    const cancel = Math.min(attack, s.incoming);
    s.generated += attack;
    s.canceled += cancel;
    s.incoming -= cancel;
    s.emitted = attack - cancel;
    s.sent += s.emitted;
    const rise = turn < cap && (!n || !block) ? Math.min(s.incoming, 6) : 0;
    s.incoming -= rise;
    s.risen += rise;
    return rise;
  };
  return s;
}
function player(name, seed, limit, side) {
  if (events.has(name)) {
    return steps(
      'Balanced',
      'clean',
      seed,
      limit,
      false,
      reference(events.get(name), requestMs, reuse, true),
      side
    );
  }
  const experimental = [
    'Survival',
    'Right',
    'Center',
    'Spin',
    'Tempo',
    'Shield',
    'Vote',
    'Blend',
    'Tuned',
  ].includes(name);
  return steps(
    experimental ? 'Balanced' : name,
    'clean',
    seed,
    limit,
    false,
    experimental ? policy(name, width, depth, false, false, [], side) : null,
    side
  );
}
function summary(r, s) {
  const { profile, status, locks, initialQueue, lines, quads, different, missing, spins, digest } = r;
  const { generated, canceled, sent, risen, received, incoming, maxQueue } = s;
  assert.equal(generated, canceled + sent);
  assert.equal(received, canceled + risen + incoming);
  assert.equal(risen, r.grayIn);
  return {
    profile,
    status,
    locks,
    initialQueue,
    lines,
    quads,
    spins,
    different,
    missing,
    digest,
    generated,
    canceled,
    sent,
    risen,
    received,
    incoming,
    maxQueue,
    ...(process.env.ZSPIN_FEATURES === 'on'
      ? { sumHeight: r.sumHeight, sumHoles: r.sumHoles, grayOut: r.grayOut }
      : {}),
    perfect: r.perfect,
    declaredSpins: r.declaredSpins,
    spinAttempts: r.spinAttempts,
    uncredited: r.uncredited,
    starts: r.starts,
    requests: r.requests,
    nodes: r.nodes,
    requestedMs: r.requestedMs,
    selections: r.selections,
    spent: r.spent,
    recycled: r.recycled,
    retained: r.retained,
    nonT: r.nonT,
    reuse: r.reuse,
    width: r.width,
    depth: r.depth,
    over8: r.over8,
    over16: r.over16,
    p95: r.p95,
    recoveryTurns: r.recoveryTurns,
    planMs: r.planMs,
  };
}
async function match(left, right, seed, limit, rule, swapped) {
  for (const [name, old] of events)
    if (old.closed) {
      const fresh = new Protocol(old.exe, old.expected);
      events.set(name, fresh);
      await fresh.ready();
    }
  const a = seat(seed, rule),
    b = seat(seed ^ 0x530b2173, rule);
  const p = player(left, seed, limit, a),
    q = player(right, seed, limit, b);
  let x = await p.next(),
    y = await q.next();
  assert(x.value === 1 && y.value === 1);
  let round = 0;
  while (!x.done && !y.done) {
    round++;
    assert(x.value === round && y.value === round);
    a.emitted = b.emitted = 0;
    x = await p.next();
    y = await q.next();
    // A lock can only cancel rows from previous rounds. Simultaneous outgoing
    // attacks cross. Credit both even on the final round for conservation.
    a.receive(b.emitted);
    b.receive(a.emitted);
  }
  if (!x.done) x = await p.next(true);
  if (!y.done) y = await q.next(true);
  assert(x.done && y.done);
  const first = summary(x.value, a),
    second = summary(y.value, b);
  assert.equal(first.initialQueue, second.initialQueue);
  assert.equal(first.sent, second.received);
  assert.equal(second.sent, first.received);
  const live = (v) => ['survived', 'cap'].includes(v.status);
  const invalid = [first, second].some((x) => faults.includes(x.status) || x.missing > 0 || x.different > 0);
  const winner =
    invalid && spinRules.has(rule)
      ? 'invalid'
      : live(first) === live(second)
        ? 'draw'
        : live(first)
          ? first.profile
          : second.profile;
  return { seed, limit, rule, swapped, round, winner, left: first, right: second };
}
async function verify() {
  // With all attacks disabled the independently interleaved games must give
  // exactly the same trajectories as their unpaired counterparts.
  for (const seed of [42, 100, 378]) {
    const pair = await match('Right', 'Balanced', seed, 140, 'solo', false);
    const a = await game('Balanced', 'clean', seed, 140, false, policy('Right', 6, 3, false));
    const b = await game('Balanced', 'clean', seed, 140);
    assert.equal(pair.left.digest, a.digest);
    assert.equal(pair.right.digest, b.digest);
  }
  const s = seat(1, 'flat');
  s.receive(4);
  assert.equal(s.resolve({ clearedLines: 3 }, 1, 10), 0);
  assert.equal(s.incoming, 2);
  assert.equal(s.resolve({ clearedLines: 0 }, 2, 10), 2);
  assert.equal(s.resolve({ clearedLines: 4 }, 3, 10), 0);
  assert.equal(s.emitted, 4);
  assert.equal(s.resolve({ clearedLines: 4 }, 4, 10), 0);
  assert.equal(s.emitted, 5);
  const t = seat(1, 'spin');
  t.receive(10);
  const clear = { clearedLines: 2, displayInfo: { clearType: 'T-SPIN DOUBLE' } };
  assert.equal(t.resolve(clear, 1, 20), 0);
  assert.equal(t.incoming, 6);
  assert.equal(t.resolve(clear, 2, 20), 0);
  assert.equal(t.incoming, 1);
  assert.equal(t.resolve({ clearedLines: 1 }, 3, 20), 0);
  assert.equal(t.incoming, 0);
  assert.equal(t.resolve({ clearedLines: 2, displayInfo: { clearType: 'PERFECT CLEAR!' } }, 4, 20), 0);
  assert.equal(t.emitted, 8);
  t.receive(9);
  assert.equal(t.resolve({ clearedLines: 0 }, 5, 20), 6);
  assert.equal(t.incoming, 3);
  for (const rule of spinRules) {
    const side = seat(1, rule);
    side.receive(12);
    const rises = rule.endsWith('-no-block');
    assert.equal(side.resolve(clear, 1, 3), rises ? 6 : 0);
    assert.equal(side.incoming, rises ? 2 : 8);
    assert.equal(side.canceled, 4);
    assert.equal(side.resolve({ clearedLines: 0 }, 2, 3), rises ? 2 : 6);
    assert.equal(side.resolve({ clearedLines: 0 }, 3, 3), 0);
    if (rule.includes('-column')) {
      let draws = 0;
      const take = side.columnHoles(() => ++draws / 10, 3);
      assert.deepEqual([take(), take(), take(), draws], [0.1, 0.1, 0.1, 3]);
    } else assert.equal(side.columnHoles, undefined);
  }
  process.stderr.write('Solo trajectories and attack bookkeeping passed.\n');
}
async function main() {
  const [left = 'Right', right = 'Survival', rule = 'flat', start = '3011', count = '1', cap = '350'] =
    process.argv.slice(2);
  if (left === 'check') return verify();
  assert((['flat', 'combo', 'immediate'].includes(rule) || spinRules.has(rule)) && left !== right);
  if (spinRules.has(rule)) assert.equal(process.env.ZSPIN_SPIN, 'preserve');
  try {
    for (const name of [left, right])
      if (external.includes(name)) {
        const path = process.env['ZSPIN_' + name.toUpperCase()];
        assert(path, 'Supply the binary path for ' + name);
        const api = new Protocol(path, names[name]);
        events.set(name, api);
        await api.ready();
      }
    for (let i = +start; i < +start + +count; i++) {
      write(await match(left, right, i, +cap, rule, false));
      write(await match(right, left, i, +cap, rule, true));
    }
    for (const api of events.values()) api.close();
  } catch (e) {
    for (const api of events.values()) api.proc.kill();
    throw e;
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { seat, match, verify, events };
