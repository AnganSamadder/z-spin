'use strict';
// A grid-based cross-check. The spawn masks are relative to their control point.
// Rotate geometrically (I uses a half-cell center). Quarter turns use our
// independent SRS reference. Direct half turns follow Z-Spin's custom tables.
const {
  KICK_DATA_I,
  KICK_DATA_JLSTZ,
  V2_KICK_DATA_I,
  V2_KICK_DATA_JLSTZ,
} = require('./imports.cjs');
const { iKicks, otherKicks } = require('./quarter.cjs');
const kinds = 'IOTSZJL';
const spawnForms = {
  I: [
    [-1, 0],
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  T: [
    [-1, 0],
    [0, 0],
    [1, 0],
    [0, -1],
  ],
  S: [
    [-1, 0],
    [0, 0],
    [0, -1],
    [1, -1],
  ],
  Z: [
    [-1, -1],
    [0, -1],
    [0, 0],
    [1, 0],
  ],
  J: [
    [-1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
  ],
  L: [
    [1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
  ],
};
const forms = {};
for (const k of kinds) {
  forms[k] = [spawnForms[k]];
  if (k !== 'O')
    while (forms[k].length < 4)
      forms[k].push(forms[k].at(-1).map(([x, y]) => [Number(k === 'I') - y, x]));
}
const spawn = (type, filled = false) => ({
  type,
  x: 4,
  y: filled || type === 'O' ? 19 : 20,
  rotation: 0,
});
function occupied(board, x, y) {
  return x < 0 || x > 9 || y >= 40 || y < 0 || Boolean(board[y] & (1 << x));
}
function fits(board, { type, x, y, rotation }) {
  return forms[type][rotation].every(([dx, dy]) => !occupied(board, x + dx, y + dy));
}
function ids({ type, x, y, rotation }) {
  return forms[type][rotation].map(([dx, dy]) => 10 * (y + dy) + x + dx).sort((a, b) => a - b);
}
function move(b, p, cmd, legacy = false) {
  if (cmd === 'rotate' || cmd === 'rotate_180' || cmd === 'rotate_ccw') {
    if (p.type === 'O') return null;
    const r = (p.rotation + { rotate: 1, rotate_180: 2, rotate_ccw: 3 }[cmd]) % 4;
    const i = p.type === 'I';
    const table = legacy
      ? i
        ? V2_KICK_DATA_I
        : V2_KICK_DATA_JLSTZ
      : cmd === 'rotate_180'
        ? i
          ? KICK_DATA_I
          : KICK_DATA_JLSTZ
        : i
          ? iKicks
          : otherKicks;
    for (const [dx, dy] of table[p.rotation + '->' + r]) {
      const q = { ...p, x: p.x + dx, y: p.y - dy, rotation: r };
      if (fits(b, q)) return q;
    }
    return null;
  }
  const dx = cmd.includes('left') ? -1 : cmd.includes('right') ? 1 : 0,
    dy = dx ? 0 : 1;
  const repeat = cmd.startsWith('move_to') || cmd.endsWith('_drop');
  let q = p;
  do {
    const next = { ...q, x: q.x + dx, y: q.y + dy };
    if (!fits(b, next)) break;
    q = next;
  } while (repeat);
  return q === p ? null : q;
}
function choices(obs) {
  const { queue, held, canHold, rotated, x, y, rotation, rows } = obs;
  const options = [{ hold: false, p: { type: kinds[queue[0]], x, y, rotation }, rotated, next: 1 }];
  const nextKind = queue[1] ?? [...kinds].findIndex((_, i) => obs.bag === 2 ** i);
  if (canHold && (held !== -1 || nextKind !== -1)) {
    const filled = held !== -1;
    const p = spawn(kinds[filled ? held : nextKind], filled);
    if (fits(rows, p)) options.push({ hold: true, p, rotated: false, next: filled ? 1 : 2 });
  }
  return options;
}
function settle(obs, p, hold, rotated, next) {
  const squares = ids(p);
  const hidden = squares[0] < 200;
  const prev = obs.rows;
  let corners = 0;
  if (p.type === 'T' && rotated) {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) corners += Number(occupied(prev, p.x + i, p.y + j));
  }
  const rows = Array.from(prev);
  for (const id of squares) rows[Math.floor(id / 10)] |= 1 << id % 10;
  let clears = [];
  if (!hidden) for (let y = 20; y < 40; y++) if (rows[y] === 1023) clears.push(y);
  const lines = clears.length;
  const after = hidden ? rows : [...Array(lines).fill(0), ...rows.filter((v) => v !== 1023)];
  const spin = corners >= 3 && !!lines;
  const twist =
    !!lines &&
    rotated &&
    !['T', 'O'].includes(p.type) &&
    !fits(prev, { ...p, y: p.y - 1 }) &&
    !fits(prev, { ...p, y: p.y + 1 }) &&
    !fits(prev, { ...p, x: p.x - 1 }) &&
    !fits(prev, { ...p, x: p.x + 1 });
  const perfect = !!lines && after.every((m) => !m);
  const rise = hidden
    ? 0
    : obs.warning?.in === 1
      ? obs.warning.rows
      : !lines
        ? Math.min(obs.incoming, 6)
        : 0;
  const overflow = after.slice(0, 20 + rise).some((m) => m !== 0);
  const upcoming =
    next < obs.queue.length
      ? kinds[obs.queue[next]]
      : next > obs.queue.length
        ? [...kinds].join('') // Empty hold played the last member of this bag.
        : [...kinds].filter((k, i) => obs.bag & (1 << i)).join('');
  const lives =
    hidden || overflow
      ? ''
      : [...upcoming].filter((k) => fits(after.slice(rise), spawn(k))).join('');
  return {
    p,
    hold,
    squares,
    hidden,
    after,
    clears,
    lines,
    spin,
    twist,
    perfect,
    rise,
    overflow,
    upcoming,
    lives,
    guaranteed: lives.length === upcoming.length,
  };
}
function enumerate(obs, turns = false) {
  const locks = [];
  for (const { hold, p, rotated, next } of choices(obs)) {
    const queue = [{ p, rotated }];
    const seen = new Set();
    for (const item of queue) {
      const a = item.p;
      const pos =
        ((a.y * 11 + (a.x + 1)) * 4 + a.rotation) * 2 +
        Number(item.rotated && (turns || a.type === 'T'));
      if (seen.has(pos)) continue;
      seen.add(pos);
      if (!fits(obs.rows, { ...a, y: a.y + 1 }))
        locks.push(settle(obs, a, hold, item.rotated, next));
      for (const c of [
        'move_left',
        'move_right',
        'move_down',
        'rotate',
        'rotate_ccw',
        'rotate_180',
      ]) {
        const q = move(obs.rows, a, c);
        if (q) queue.push({ p: q, rotated: c.startsWith('rotate') });
      }
    }
  }
  return locks;
}
function path(obs, commands, legacy = false) {
  const [initial, swap] = choices(obs);
  let { p, rotated, next } = initial;
  let hold = false;
  let points = 0,
    distance = 0;
  for (const cmd of commands) {
    // A packet can force a new plan after a tap. Keep the earlier
    // movement checks and points, then spawn the replacement exactly once.
    if (cmd === 'hold') {
      if (hold || !swap) throw Error('bad input: hold');
      ({ p, rotated, next } = swap);
      hold = true;
      continue;
    }
    const q = move(obs.rows, p, cmd, legacy);
    if (!q && cmd !== 'hard_drop') throw Error('bad input: ' + cmd);
    if (!q) continue;
    if (cmd === 'hard_drop') distance = q.y - p.y;
    if (cmd === 'soft_drop' || cmd === 'soft_step') points += q.y - p.y;
    rotated = cmd.startsWith('rotate');
    p = q;
  }
  const outcome = settle(obs, p, hold, rotated, next);
  const { spin, lines, perfect } = outcome;
  const base = (spin ? [0, 200, 600, 1200] : [0, 100, 300, 500, 800])[lines];
  const hardPoints = 2 * distance;
  const clearPoints =
    base * (obs.b2b && (spin || lines === 4) ? 1.5 : 1) +
    (lines ? 50 * obs.combo : 0) +
    3500 * perfect;
  const paid = spin && !perfect;
  const attack = lines
    ? (paid ? 2 * lines : [0, 0, 1, 2, 4][lines]) +
      Number(obs.b2b && (paid || lines === 4)) +
      6 * perfect +
      Math.min(4, Math.floor(obs.combo / 2))
    : 0;
  return {
    ...outcome,
    points: points + hardPoints + clearPoints,
    scoreDelta: hardPoints + clearPoints,
    distance,
    attack,
  };
}
module.exports = {
  kinds,
  spawn,
  forms,
  occupied,
  fits,
  ids,
  move,
  choices,
  settle,
  enumerate,
  path,
};
