'use strict';
// Replay real engine locks against a separate grid, bag and pressure model.
// Include mid-air poses, held pieces, interrupted commands and covered previews.
const assert = require('node:assert/strict');
const { Round, observe, solve, wasm, prove, execute, FAST } = require('./imports.cjs');
const { enumerate, path, spawn, move, fits, kinds } = require('./reference.cjs');
const total = {
  games: 0,
  locks: 0,
  visible: 0,
  inputs: 0,
  grounded: 0,
  high: 0,
  gravity: 0,
  manualHold: 0,
  hold: 0,
  waves: 0,
  rise: 0,
  spins: 0,
  pcs: 0,
  stale: 0,
  unknown: 0,
  fullGraph: 0,
  candidates: 0,
  disagreeSpin: 0,
  unproved: 0,
  exact: 0,
  hidden: 0,
  overflows: 0,
  blocked: 0,
  privateGuards: 0,
  previews: [0, 0, 0, 0, 0, 0],
};
let state = 0xbaf2223c;
function pick(n) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return Math.floor((state / 2 ** 32) * n);
}
function stream(seed, mul, offset) {
  let x = BigInt.asUintN(32, (BigInt(seed) * mul) ^ offset) || 1n;
  return function draw(n) {
    x = BigInt.asUintN(32, x ^ (x << 13n));
    x ^= x >> 17n;
    x = BigInt.asUintN(32, x ^ (x << 5n));
    return Number((x * BigInt(n)) >> 32n);
  };
}
function randomizer(seed, mode) {
  const p = stream(seed, 0x9e3779b1n, 0x631ff22dn);
  const h = stream(seed, 0x85ebca6bn, 0xb97ee57bn);
  const w = stream(seed, 0x741d25f9n, 0xcef06cf7n);
  const queue = [];
  const gap = () => 1023 ^ (1 << h(10));
  function refill() {
    const bag = [...kinds];
    // Choose the next piece out of the remaining pool and fill its slot from the end.
    while (bag.length > 1) {
      const idx = p(bag.length);
      queue.push(bag[idx]);
      bag[idx] = bag.at(-1);
      bag.pop();
    }
    queue.push(bag[0]);
  }
  let count = 0;
  function draw() {
    while (queue.length < count + 6) refill();
    return queue[count++];
  }
  function mask(n) {
    let m = 127;
    for (let j = count + n - ((count + n) % 7); j < count + n; j++)
      m ^= 1 << kinds.indexOf(queue[j]);
    return m;
  }
  function upcoming(n) {
    return queue.slice(count, count + n);
  }
  let next = 5 + w(11),
    later = 5 + w(11),
    rows = 1 + w(7);
  function pressure(turn) {
    if (mode === 'burst' || mode === 'blind') {
      const q = { in: next - turn + 1, rows };
      if (turn === next) {
        next += later;
        later = 5 + w(11);
        rows = 1 + w(7);
      }
      return q;
    }
    const interval = mode === 'flood' ? 8 : mode === 'pulse' || mode === 'surge' ? 10 : 0;
    return !interval
      ? null
      : { in: interval - ((turn - 1) % interval), rows: mode === 'pulse' ? 2 : 4 };
  }
  return { gap, draw, upcoming, mask, pressure };
}
function guard(obj, key, events) {
  const old = Object.getOwnPropertyDescriptor(obj, key);
  Object.defineProperty(obj, key, {
    configurable: true,
    get() {
      throw Error('read private ' + key);
    },
  });
  events.push(() => Object.defineProperty(obj, key, old));
}
const actions = [
  'move_to_left',
  'move_to_right',
  'rotate',
  'rotate_ccw',
  'rotate_180',
  'move_left',
  'move_right',
  'soft_step',
  'gravity',
  'soft_drop',
  'move_down',
];
const special = [0, 1, 42, 160048, 4294967295, 2147483648, 2147483647];
const modes = 'zen burst flood pulse surge blind deep dig'.split(' ');
const profiles =
  'Survival Right Center Spin Tempo Balanced Aggressive Defensive Cheese NineZero NineZeroRecovery'.split(
    ' ',
  );
let current;
function testCase(i) {
  const seed = special[i] ?? Math.imul(i, 0x2d46cc31) >>> 0;
  const mode = modes[i % modes.length];
  const random = randomizer(seed, mode);
  const g = new Round(mode, seed),
    s = g.state;
  const initial = mode === 'dig' ? 10 : mode === 'deep' ? 16 : 0;
  let garbage = [...Array(40 - initial).fill(0), ...Array.from({ length: initial }, random.gap)];
  assert.deepEqual([...s.garbage], garbage);
  let active = random.draw(),
    held,
    turn = 0;
  total.games++;
  while (g.status === 'playing' && turn < 55) {
    turn++;
    current = { seed, mode, turn };
    const pressure = random.pressure(turn);
    assert.deepEqual(g.warning, mode === 'blind' ? null : pressure);
    assert.equal(s.currentTetromino.typeKey, active);
    assert.equal(s.heldTetromino?.typeKey, held);
    assert.deepEqual(
      s.nextTetrominoQueue.map((v) => v.typeKey),
      random.upcoming(5),
    );
    if (pick(10) === 0) {
      const k = held ?? random.draw();
      const replacement = spawn(k, Boolean(held));
      const b = observe(g, 0).rows;
      assert.ok(g.apply('hold'));
      total.manualHold++;
      held = active;
      active = k;
      if (!fits(b, replacement)) {
        assert.equal(g.status, 'blocked');
        break;
      }
      assert.equal(s.currentTetromino.typeKey, k);
      assert.equal(s.currentTetromino.y, replacement.y);
      assert.ok(!g.apply('hold'));
    }
    const n = pick(6);
    const initialObs = observe(g, n);
    if (pick(5) === 0) {
      const p = prove(g, initialObs, solve(wasm, initialObs, 'Survival', FAST));
      assert.ok(p);
      if (g.apply('gravity', 'clock')) {
        const rev = g.revision;
        assert.equal(execute(g, p, 0), 'stale');
        assert.equal(g.revision, rev);
        total.stale++;
      }
    }
    const moves = pick(9);
    for (let k = 0; k < moves; k++) {
      const c = actions[pick(actions.length)];
      const p = s.currentTetromino;
      const before = { type: active, x: p.x, y: p.y, rotation: p.rotation };
      const q = move(initialObs.rows, before, c);
      const score = s.score;
      const rev = g.revision;
      const previousAction = s.lastAction;
      const ok = g.apply(c, c === 'gravity' ? 'clock' : 'player');
      total.inputs++;
      assert.equal(ok, !!q);
      assert.equal(g.revision, rev + Number(ok));
      assert.deepEqual({ type: p.typeKey, x: p.x, y: p.y, rotation: p.rotation }, q ?? before);
      assert.equal(
        s.score,
        score + (!q ? 0 : c === 'soft_step' ? 1 : c === 'soft_drop' ? q.y - before.y : 0),
      );
      if (!ok) assert.equal(s.lastAction, previousAction);
      if (ok && c === 'gravity') total.gravity++;
      assert.equal(s.isPieceLanded, !move(initialObs.rows, q ?? before, 'move_down'));
    }
    const secret = [];
    for (const k of ['currentBag', 'pieces', 'holes']) guard(s, k, secret);
    guard(g.pressure, 'random', secret);
    for (let j = n; j < 5; j++) guard(s.nextTetrominoQueue, j, secret);
    total.privateGuards++;
    const o = observe(g, n);
    assert.deepEqual(
      [...o.queue].map((v) => kinds[v]),
      [active, ...random.upcoming(n)],
    );
    assert.equal(o.bag, random.mask(n));
    const high = g.headroom <= 5;
    total.high += Number(high);
    total.grounded += Number(s.isPieceLanded);
    total.previews[n]++;
    const style = profiles[pick(profiles.length)];
    const opts = { ...FAST, exact: !!pick(2), forecast: !!pick(2) };
    const a = solve(wasm, o, style, opts);
    const p = prove(g, o, a);
    if (!p) {
      total.unproved++;
      throw Error('no proof');
    }
    current = { ...current, style, n, opts, target: p.target, commands: p.commands, input: o };
    const expect = path(o, p.commands);
    assert.equal(expect.lines, p.target.lines);
    if (expect.spin !== p.target.spin) {
      total.disagreeSpin++;
      if (opts.exact) throw Error('exact spin disagreement');
    }
    total.exact += Number(opts.exact);
    for (const restore of secret) restore();
    if (high || pick(30) === 0) {
      const all = enumerate(o);
      total.fullGraph++;
      const safe = all.filter((c) => c.guaranteed);
      for (const target of a.candidates) {
        total.candidates++;
        const hits = all.filter(
          (v) =>
            v.hold === target.hold &&
            v.p.type === target.type &&
            v.p.x === target.x &&
            v.p.y === target.y &&
            v.p.rotation === target.rotation &&
            v.lines === target.lines &&
            v.spin === target.spin,
        );
        assert.ok(hits.length > 0, 'candidate absent from independent graph');
        if (safe.length)
          assert.ok(
            hits.some((v) => v.guaranteed),
            'candidate loses despite guaranteed survival',
          );
      }
    }
    if (p.target.hold) {
      const replacement = held ?? random.draw();
      held = active;
      active = replacement;
      total.hold++;
    }
    const beforeScore = s.score;
    for (let j of p.commands.keys()) {
      const result = execute(g, p, j);
      assert.equal(result, j === p.commands.length - 1 ? 'locked' : 'moved');
    }
    const last = g.last,
      lock = last.lock;
    total.locks++;
    total.spins += Number(lock.spin);
    total.pcs += Number(lock.perfectClear);
    total.unknown += Number(!n);
    assert.equal(lock.typeKey, active);
    assert.equal(s.heldTetromino?.typeKey, held);
    assert.deepEqual(
      lock.cells.map((c) => 10 * c.y + c.x),
      expect.squares,
    );
    assert.deepEqual(lock.clearedRows, expect.clears);
    assert.equal(lock.spin, expect.spin);
    assert.equal(lock.perfectClear, expect.perfect);
    assert.equal(lock.scoreDelta, expect.scoreDelta);
    assert.equal(lock.dropDistance, expect.distance);
    assert.equal(last.attack, expect.attack);
    assert.equal(s.score, beforeScore + expect.points);
    const rise = expect.hidden ? 0 : pressure?.in === 1 ? pressure.rows : 0;
    assert.equal(last.rise, rise);
    total.waves += Number(rise > 0);
    total.rise += rise;
    const newRows = Array.from({ length: rise }, random.gap);
    const rows = [...expect.after.slice(rise), ...newRows];
    const removed = expect.clears.filter((y) => garbage[y]).length;
    garbage = [
      ...Array(expect.lines).fill(0),
      ...garbage.filter((_, y) => !expect.clears.includes(y)),
    ];
    garbage = [...garbage.slice(rise), ...newRows];
    assert.deepEqual(garbage, [...s.garbage]);
    assert.equal(last.dug, removed);
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 10; x++)
        assert.equal(s.board[y][x] !== null, Boolean(rows[y] & (1 << x)));
    const status = expect.hidden
      ? 'hidden'
      : rows.slice(0, 20).some((m) => m)
        ? 'overflow'
        : initial && !garbage.some((m) => m)
          ? 'cleared'
          : fits(rows, spawn((active = random.draw())))
            ? 'playing'
            : 'blocked';
    assert.equal(g.status, status);
    total.hidden += Number(status === 'hidden');
    total.overflows += Number(status === 'overflow');
    total.blocked += Number(status === 'blocked');
    total.visible += Number(!expect.hidden);
    assert.equal(s.totalPiecesPlaced, turn);
    if (status === 'playing') {
      const p = s.currentTetromino;
      assert.deepEqual({ type: p.typeKey, x: p.x, y: p.y, rotation: p.rotation }, spawn(active));
      assert.equal(s.canHold, true);
      assert.equal(s.lastAction, 'none');
      assert.equal(s.lockResetsCount, 0);
      assert.equal(s.isPieceLanded, !move(rows, spawn(active), 'move_down'));
    }
  }
}
try {
  for (let i = 0; i < Number(process.argv[2] || 128); i++) testCase(i);
  console.log(JSON.stringify(total));
} catch (err) {
  console.log(JSON.stringify({ current, total }));
  throw err;
}
