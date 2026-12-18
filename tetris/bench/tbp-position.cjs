'use strict';
// Only the referee owns the queue. Keep the public field between turns, never
// a Round's automatically refilled previews or the dummy generator behind them.
require('../test/register.cjs');
const { TETROMINO_KEYS, KICK_DATA_JLSTZ } = require('../src/constants.ts');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, solve, strength, FAST } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const { select } = require('./tbp.cjs');
const wasm = require('../test/wasm.cjs');

const piece = k => TETROMINO_KEYS.includes(k);
const bit = k => 1 << TETROMINO_KEYS.indexOf(k);
const full = (1 << TETROMINO_KEYS.length) - 1;

function field(board, height) {
  if (!Array.isArray(board) || board.length !== 40) throw Error('Expected 40 rows');
  let garbage = 0;
  const rows = board.map((row, y) => {
    if (!Array.isArray(row) || row.length !== 10 ||
        !row.every(c => c === null || c === 'G' || piece(c))) throw Error('Invalid board cell or width');
    const mask = row.reduce((m, cell, x) => cell === null ? m : m | (1 << x), 0);
    if (mask === 1023 || (y >= height && mask)) throw Error('Complete or hidden row');
    // Some hosts encode the entire stack as G. Only a bottom run of
    // one-gap garbage rows can carry the engine's extra garbage marker.
    if (y === garbage && row.filter(c => c === 'G').length === 9) garbage++;
    return mask;
  });
  return { rows: rows.slice(0, height).reverse(), garbage };
}

// Convert the actual lock, since the route can use an equivalent I/S/Z pose.
function location({ typeKey: type, rotation, x, y }) {
  if (type === 'I') {
    if (rotation === 1 || rotation === 2) x++;
    if (rotation >= 2) y++;
  } else if (type === 'O') y++;
  return { type, orientation: ['north', 'east', 'south', 'west'][rotation], x, y: 39 - y };
}

// Physics awards points only on clears and has a single T-spin class.
// Label the proved rotation on the wire, including a zero-line spin.
function spin(proof) {
  const { typeKey, x, y, rotation, dropDistance } = proof.result.lock;
  const turn = proof.commands.at(-2);
  if (typeKey !== 'T' || dropDistance || !turn?.startsWith('rotate')) return 'none';
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) =>
    proof.game.state.board[y + dy]?.[x + dx] !== null);
  if (corners.filter(Boolean).length < 3) return 'none';
  if (corners[rotation] && corners[(rotation + 1) % 4]) return 'full';
  if (turn === 'rotate_180') return 'mini';
  const from = proof.before.at(-2);
  const [dx, dy] = KICK_DATA_JLSTZ[from.rotation + '->' + rotation][4];
  return from.x + dx === x && from.y - dy === y ? 'full' : 'mini';
}

class Position {
  constructor({ board, queue, hold, combo, back_to_back, randomizer }, height = 20) {
    if (!Array.isArray(queue) || !queue.every(piece) || !(hold === null || piece(hold)) ||
        !Number.isInteger(combo) || combo < 0 || combo > 0x7fffffff ||
        typeof back_to_back !== 'boolean') throw Error('Invalid queue, hold or chain');
    this.layout = { ...field(board, height), hold, task: 'free' };
    this.queue = queue.slice();
    this.combo = combo;
    this.b2b = back_to_back;
    if (randomizer !== undefined && (typeof randomizer?.type !== 'string' ||
        ['uniform', 'general_bag'].includes(randomizer.type))) throw Error('Invalid randomizer');
    if (randomizer?.type === 'seven_bag') {
      const bag = randomizer.bag_state;
      if (!Array.isArray(bag) || !bag.length ||
          !bag.every(piece) || new Set(bag).size !== bag.length) throw Error('Invalid bag');
      this.bag = bag.reduce((mask, k) => mask | bit(k), 0);
    }
  }

  append(k) {
    if (!piece(k) || (this.bag && !(this.bag & bit(k)))) throw Error('Invalid new piece');
    if (this.bag) this.bag = (this.bag ^ bit(k)) || full;
    this.queue.push(k);
  }

  snapshot(previews) {
    if (!this.queue.length || this.over) return null;
    const queue = this.queue.slice(0, previews + 1).join('');
    const game = new Round('battle', 0, undefined, Infinity, { ...this.layout, queue });
    if (game.status !== 'playing') return null;
    const s = game.state;
    s.comboCount = this.combo;
    s.backToBackActive = this.b2b;
    s.backToBackCount = Number(this.b2b);
    // A same-type swap cannot be expressed in MVP. Empty hold needs a
    // visible replacement, even if a later reveal would make it legal.
    const replacement = this.layout.hold ?? queue[1];
    s.canHold = !!replacement && replacement !== queue[0];
    const input = observe(game, queue.length - 1);
    // 0001 describes the bag AFTER the entire queue. Never let an unseen
    // suffix leak through this mask or infer a preview at a zero cap.
    const known = queue.length > 1 && queue.length === this.queue.length && !!this.bag;
    input.bag = known ? this.bag : full;
    return { game, input, known };
  }

  suggest({ profile, quality, previews, width, depth, budget }) {
    const current = this.snapshot(previews);
    if (!current) return [];
    const { game, input, known } = current;
    const search = { ...(quality === 'fast' ? FAST : strength(profile, quality)), reuse: false };
    if (width) search.width = width;
    if (depth) search.depth = depth;
    if (!known) search.forecast = false;
    function choices(config) {
      const analysis = solve(wasm, input, profile, config, budget);
      return analysis.candidates.map(candidate =>
        prove(game, input, { ...analysis, candidates: [candidate] })).filter(Boolean);
    }
    const proofs = choices(search);
    // A deep beam may converge on one kick that another host lacks.
    // In fixed-work mode only, offer one more engine choice after that beam.
    const half = proof => proof.commands.includes('rotate_180');
    if (!budget && search.depth > 1 && proofs.length && proofs.every(half)) {
      const extra = choices({ ...search, depth: 1 }).find(p => !half(p));
      if (extra) proofs.push(extra);
    }
    return proofs.map(p => ({ location: location(p.result.lock), spin: spin(p) }));
  }

  play({ location, spin }) {
    // Re-prove the referee's move. It need not be our last suggestion.
    const current = this.snapshot(5);
    if (!current) throw Error('No active piece');
    const { game, input } = current;
    const { proof } = select(game, input, 'Z-Spin', [{ location, spin }]);
    const { lock, dug, status } = proof.result;
    this.queue.splice(0, proof.target.hold && this.layout.hold === null ? 2 : 1);
    this.layout.hold = proof.held ?? null;
    this.layout.rows = Array.from(proof.rows.slice(20));
    this.layout.garbage -= dug;
    this.combo = lock.comboCount;
    this.b2b = lock.b2bCount > 0;
    this.over = status === 'blocked' || status === 'hidden';
  }
}

module.exports = { Position, location, spin };
