'use strict';
// Offline intetrigence 9facacb, S2 §§2–5. Z-Spin still ranks moves. Every
// submitted or echoed cell set needs its own route under the referee's rules.
const { Position, location } = require('./tbp-position.cjs');
const { landing } = require('./tbp.cjs');
const { cells } = require('../src/modules/wasm/Route.ts');
const { KICK_DATA_I, KICK_DATA_JLSTZ, TETROMINOES } = require('../src/constants.ts');

// Kick offsets count up. North, east, south and west are the starting poses.
// The I only tries the first two half-turn offsets.
const half = [
  [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]],
  [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
  [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]],
  [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
];
const iHalf = half.map(kicks => kicks.slice(0, 2));
const turns = [[1, 'C'], [3, 'A'], [2, '2']]; // clockwise, anticlockwise, half
const plus = { ...KICK_DATA_I };
for (const [key, order] of Object.entries({
  '0->1': [0, 2, 1, 3, 4], '0->3': [0, 1, 2, 4, 3],
  '1->0': [0, 2, 1, 4, 3], '2->1': [0, 2, 1, 4, 3], '3->2': [0, 2, 1, 4, 3],
})) plus[key] = order.map(i => KICK_DATA_I[key][i]);

// Use the game's shape pivots throughout. Rows and cell IDs count down.
const forms = {};
for (const [type, piece] of Object.entries(TETROMINOES)) {
  forms[type] = piece.shapes.map((_, r) => cells(type, 4, 20, r).map(id =>
    [id % 10 - 4, Math.floor(id / 10) - 20]));
}
function fits(rows, type, x, y, r) {
  for (const [dx, dy] of forms[type][r]) {
    const a = x + dx, b = y + dy;
    if (a < 0 || a >= 10 || b < 0 || b >= 40 || (rows[b] & (1 << a))) return false;
  }
  return true;
}

function spawn(rows, type, clutch) {
  // Bottom occupied row 21. Only the next active piece after a clear
  // can be pushed up. The replacement from hold gets one spawn attempt.
  let y = type === 'O' ? 17 : 18;
  while (y >= 0) {
    if (fits(rows, type, 4, y, 0)) return y;
    if (!clutch) break;
    y--;
  }
  return null;
}

function spin(rows, type, { x, y, r, turn, fin }) {
  if (!turn) return 'none';
  if (type === 'T') {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) =>
      x + dx < 0 || x + dx >= 10 || y + dy >= 40 || !!(rows[y + dy] & (1 << (x + dx))));
    if (corners.filter(Boolean).length >= 3) {
      return fin || (corners[r] && corners[(r + 1) % 4]) ? 'full' : 'mini';
    }
  }
  // Already grounded. All-Mini+ includes a T with fewer than three corners.
  return fits(rows, type, x - 1, y, r) || fits(rows, type, x + 1, y, r) ||
    fits(rows, type, x, y - 1, r) ? 'none' : 'mini';
}

function routes(rows, type, clutch) {
  const y0 = spawn(rows, type, clutch);
  const locks = new Map();
  if (y0 === null) return locks;
  // Never mix I kick orders along a path. SRS+ wins shared cells, even
  // if standard SRS would have awarded a different label.
  for (const kicks of type === 'I' ? [plus, KICK_DATA_I] : [KICK_DATA_JLSTZ]) {
    const alternate = kicks === KICK_DATA_I;
    const seen = new Map();
    function add(x, y, r, path, turn = false, fin = false) {
      if (!fits(rows, type, x, y, r)) return false;
      const key = (y * 11 + x + 1) * 4 + r; // An I pivot can be at x = -1.
      let p = seen.get(key);
      if (!p) {
        p = { x, y, r, path };
        seen.set(key, p);
      }
      // Expand the pose once. Keep the strongest final input separately,
      // including a rotation back to a pose first reached by a translation.
      if (turn && (!p.turn || fin)) {
        p.turn = path;
        p.fin = fin;
      }
      return true;
    }
    add(4, y0, 0, '');
    for (const { x, y, r, path } of seen.values()) {
      add(x - 1, y, r, path + 'L');
      add(x + 1, y, r, path + 'R');
      add(x, y + 1, r, path + 'D');
      if (type === 'O') continue; // rotations in place
      for (const [delta, command] of turns) {
        const to = (r + delta) % 4;
        const tests = delta === 2 ? (type === 'I' ? iHalf : half)[r] : kicks[r + '->' + to];
        for (const [dx, dy] of tests) {
          const fin = r % 2 === 0 && to % 2 === 1 && dy === -2 && dx !== 0;
          if (add(x + dx, y - dy, to, path + command, true, fin)) break;
        }
      }
    }
    for (const p of seen.values()) {
      const { x, y, r } = p;
      if (fits(rows, type, x, y + 1, r)) continue;
      if (type === 'O') p.turn = p.path + 'C';
      const ids = cells(type, x, y, r);
      const key = ids.join();
      const prior = locks.get(key);
      const label = spin(rows, type, p);
      // Only symmetric pieces share cells. They can upgrade none to mini.
      if (prior && (prior.alternate !== alternate || prior.spin !== 'none' || label === 'none')) continue;
      locks.set(key, { typeKey: type, x, y, rotation: r, ids, spin: label,
        path: label === 'none' ? p.path : p.turn, alternate });
    }
  }
  return locks;
}

function settle({ rows, garbage }, { ids }) {
  const field = rows.slice();
  for (const id of ids) field[Math.floor(id / 10)] |= 1 << (id % 10);
  const dug = field.slice(40 - garbage).filter(row => row === 1023).length;
  const kept = field.filter(row => row !== 1023);
  const lines = 40 - kept.length;
  return { lines, rows: Array(lines).fill(0).concat(kept), garbage: garbage - dug };
}

class Intetrigence extends Position {
  constructor(message) {
    super(message, 40);
    this.moves = new Map();
  }

  active() {
    const type = this.queue[0];
    return type && spawn(this.layout.rows, type, this.combo > 0) !== null;
  }

  legal(type) {
    if (!this.moves.has(type)) {
      this.moves.set(type, routes(this.layout.rows, type, type === this.queue[0] && this.combo > 0));
    }
    return this.moves.get(type);
  }

  find(wire, shift = 0) {
    const { type, x, y, rotation } = landing(wire);
    if (type !== this.queue[0] && type !== (this.layout.hold ?? this.queue[1])) {
      throw Error('Invalid hold or piece');
    }
    // Translate only after validating the original wire coordinates.
    // An elevated target beyond the ceiling has no matching cell set.
    return this.legal(type).get(cells(type, x, y - shift, rotation).join());
  }

  suggest(settings) {
    if (!this.active()) return [];
    const queue = this.queue.slice(0, settings.previews + 1);
    const active = queue[0];
    const wire = p => ({ location: location(p), spin: p.spin });
    const blocked = (type, { rows, lines }) => {
      const next = queue[type !== active && !this.layout.hold ? 2 : 1];
      return next && spawn(rows, next, lines > 0) === null;
    };
    // The local planner cannot spawn above a hidden stack. Ask it to
    // rank the surface with four rows of headroom and lift its targets
    // back. Only the actual board can authorize a move or predict a loss.
    const { rows, garbage } = this.layout;
    const top = rows.findIndex(Boolean);
    const shift = top >= 0 && top < 20 ? 24 - top : 0;
    const view = shift ? Object.create(this) : this;
    if (shift) {
      view.layout = { ...this.layout, rows: rows.slice(0, -shift), garbage: Math.max(0, garbage - shift) };
    }
    const ranked = config => super.suggest.call(view, config)
      .map(m => this.find(m.location, shift))
      .filter(p => p && (shift ? !blocked(p.typeKey, settle(this.layout, p)) : p.ids[0] >= 200))
      .map(wire);
    const moves = ranked(settings);
    if (moves.length) return moves;
    if (!settings.budget && settings.depth !== 1) {
      const shallow = ranked({ ...settings, depth: 1 });
      if (shallow.length) return shallow;
    }
    // The S2 buffer can still be playable after a local loss, or the
    // entire beam can miss. Prefer survival, then clears and low locks.
    let best, score = -Infinity;
    for (const type of new Set([active, this.layout.hold ?? queue[1]])) {
      if (!type) continue;
      for (const p of this.legal(type).values()) {
        const result = settle(this.layout, p);
        const value = (blocked(type, result) ? -5000 : 0) + result.lines * 400 + p.ids[0];
        if (value > score) { best = p; score = value; }
      }
    }
    return [wire(best)];
  }

  play({ location, spin }) {
    if (!this.active()) throw Error('No active piece');
    const p = this.find(location);
    if (!p) throw Error('No verified intetrigence route');
    if (spin !== p.spin) throw Error('Incorrect intetrigence spin');
    const { lines, rows, garbage } = settle(this.layout, p);
    const hold = this.queue[0] !== p.typeKey;
    const [active] = this.queue.splice(0, hold && this.layout.hold === null ? 2 : 1);
    if (hold) this.layout.hold = active;
    this.layout.rows = rows;
    this.layout.garbage = garbage;
    this.combo = lines ? this.combo + 1 : 0;
    if (lines) this.b2b = lines === 4 || spin !== 'none' || !rows.some(Boolean);
    this.moves.clear();
  }
}

module.exports = { Intetrigence };
