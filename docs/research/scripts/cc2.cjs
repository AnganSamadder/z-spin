/**
 * Replay an independently installed reference engine through a JSON command stream. No upstream
 * source is included. Match its four requested cells with legal local inputs.
 */
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const timers = require('node:timers');
const { setTimeout: delay } = require('node:timers/promises');
const { game, fromGame, cells, TETROMINOES, write } = require('./replay.cjs');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
const colors = new Map(Object.entries(TETROMINOES).map(([key, t]) => [t.color, key]));
const names = {
  CC1: 'Cold Clear',
  CC2: 'Cold Clear 2',
  Clys: 'clys',
  Lemon: 'Lemon Tea',
  Sold: 'Sold Slear',
};
const orientations = ['north', 'east', 'south', 'west'];

// TBP uses true rotation pivots and bottom-up rows. Compare occupied cells,
// since the local I and O anchors do not coincide with those pivots.
function footprint({ type, orientation, x, y }) {
  const { shapes, pivot } = TETROMINOES[type];
  const rot = orientations.indexOf(orientation);
  assert(rot >= 0);
  const occupied = [];
  shapes[0].forEach((row, r) =>
    row.forEach((v, c) => {
      if (!v) return;
      let dx = c - pivot.c,
        dy = (type === 'O' ? 2 : pivot.r) - r;
      for (let i = 0; i < rot; i++) [dx, dy] = [dy, -dx];
      assert(x + dx >= 0 && x + dx < 10 && y + dy >= 0 && y + dy < 40);
      occupied.push((39 - y - dy) * 10 + x + dx);
    })
  );
  return occupied.sort((a, b) => a - b).join('.');
}
function route(state, move, allow180 = false, lift = 0) {
  const type = move.location.type;
  const hold = move.hold ?? state.currentTetromino.typeKey !== type;
  const sim = Object.create(state);
  sim.currentTetromino = { ...state.currentTetromino };
  sim.nextTetrominoQueue = state.nextTetrominoQueue.slice();
  sim.currentBag = [];
  sim.getNextFromBag = () => {
    throw Error('No unrevealed bag reads');
  };
  const physics = new Physics(sim);
  if (hold) {
    if ((state.heldTetromino || state.nextTetrominoQueue[0])?.typeKey !== type || !state.canHold) {
      return { fault: 'bad-reserve', move };
    }
    // Spawn exactly as in the app. A temporary sentinel avoids a random draw
    // to refill the queue on an empty hold. The board and pose are unchanged.
    sim.nextTetrominoQueue.push({ typeKey: 'T' });
    if (physics.performHold().gameOver) return { fault: 'hold-out', move };
  }
  // The compatibility diagnostic can ask a separate counterfactual about spawn height.
  // No scored match changes the starting pose.
  if (lift) sim.currentTetromino.y -= lift;
  const goal = move.localTarget ? cells(type, ...move.localTarget) : footprint(move.location);
  const needsRotation = move.spin !== 'none';
  const piece = sim.currentTetromino;
  const seen = new Set(),
    queue = [];
  function add(p, parent, action) {
    const { x, y, rotation: r, shape } = p;
    if (y < 0 || y >= 40 || physics.checkCollision(x, y, shape, type)) return;
    const spin = needsRotation && action.startsWith('rotate');
    const key = (y * 16 + x + 2) * 8 + r * 2 + Number(spin);
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ p, parent, action, spin });
  }
  add(piece, -1, '');
  for (let i = 0; i < queue.length; i++) {
    const { p, spin } = queue[i];
    let y = p.y;
    while (!physics.checkCollision(p.x, y + 1, p.shape, type)) y++;
    if ((!needsRotation || (spin && y === p.y)) && cells(type, p.x, y, p.rotation) === goal) {
      const seq = ['hard_drop'];
      for (let j = i; j !== 0; j = queue[j].parent) seq.push(queue[j].action);
      return { hold, seq: seq.reverse().join(','), target: [p.x, y, p.rotation], move };
    }
    if (y > p.y) add({ ...p, y }, i, 'soft_drop');
    for (const dx of [-1, 1]) {
      add({ ...p, x: p.x + dx }, i, dx < 0 ? 'move_left' : 'move_right');
      let x = p.x;
      while (!physics.checkCollision(x + dx, p.y, p.shape, type)) x += dx;
      if (x !== p.x) add({ ...p, x }, i, dx < 0 ? 'move_to_left' : 'move_to_right');
    }
    const dirs =
      move.localTarget || allow180
        ? ['clockwise', 'counter-clockwise', '180']
        : ['clockwise', 'counter-clockwise'];
    if (type !== 'O')
      for (const dir of dirs) {
        sim.currentTetromino = { ...p };
        if (physics.rotate(dir).success)
          add(
            sim.currentTetromino,
            i,
            dir === 'clockwise' ? 'rotate' : dir === '180' ? 'rotate_180' : 'rotate_ccw'
          );
      }
    if (y > p.y) add({ ...p, y: p.y + 1 }, i, 'move_down');
  }
  return { fault: 'unreachable', move };
}
class Protocol {
  constructor(exe, expected = 'Cold Clear 2') {
    this.expected = expected;
    this.exe = exe;
    this.closed = false;
    this.proc = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.lines = createInterface({ input: this.proc.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  }
  send(msg) {
    this.proc.stdin.write(JSON.stringify(msg) + '\n');
  }
  async read(type) {
    let timer;
    try {
      const { value, done } = await Promise.race([
        this.lines.next(),
        new Promise((_, reject) => {
          timer = timers.setTimeout(() => reject(Error('Protocol timeout at ' + type)), 5000);
        }),
      ]);
      // Some TBP drivers terminate when unable to deliver a suggestion.
      // Record the game as invalid. The next game will use a fresh process.
      if (done && type === 'suggestion') {
        this.closed = true;
        return { moves: [] };
      }
      assert(!done, 'Reference engine closed its output');
      const msg = JSON.parse(value);
      assert.equal(msg.type, type);
      return msg;
    } finally {
      timers.clearTimeout(timer);
    }
  }
  async ready() {
    const info = await this.read('info');
    assert.equal(info.name, this.expected);
    this.send({ type: 'rules', randomizer: 'seven_bag' });
    await this.read('ready');
    return info;
  }
  close() {
    if (!this.closed) {
      this.send({ type: 'quit' });
      this.proc.stdin.end();
    }
  }
}
function reference(api, ms, reuse, allow180 = false) {
  const label = Object.keys(names).find((k) => names[k] === api.expected);
  assert(label);
  const sold = label === 'Sold';
  const diagnostics = sold
    ? {
        selections: Number(process.env.ZSPIN_SELECTIONS || 2048),
        spent: 0,
        recycled: 0,
        retained: 0,
        nonT: 0,
      }
    : {};
  if (sold) assert(ms === 0 && !reuse, 'Use a fresh public snapshot with no request delay for Sold Slear');
  const buffered = label === 'Clys' || label === 'Lemon';
  const all = Object.keys(TETROMINOES);
  const bag = new Set(all);
  let previous,
    previousHold = false,
    previousRise = 0,
    requests = 0,
    starts = 0,
    nodes = 0,
    declaredSpins = 0;
  return {
    async suggest(state, turn, rise) {
      const current = state.currentTetromino.typeKey;
      const queue = [current, ...state.nextTetrominoQueue.map((t) => t.typeKey)];
      // Reconstruct the unordered set strictly from visible reveals.
      const observed = turn === 1 ? queue : queue.slice(previousHold ? -2 : -1);
      for (const p of observed) {
        assert(bag.delete(p), 'Inconsistent observed seven-bag stream');
        if (!bag.size) for (const key of all) bag.add(key);
      }
      if (turn === 1 || rise !== previousRise || !reuse) {
        if (turn > 1) api.send({ type: 'stop' });
        const board = state.board
          .slice()
          .reverse()
          .map((row) => row.map((v) => (v === null ? null : colors.get(v) || 'G')));
        api.send({
          type: 'start',
          ...(sold ? { turn } : {}),
          board,
          hold: state.heldTetromino?.typeKey ?? null,
          queue,
          combo: state.comboCount,
          back_to_back: state.backToBackActive,
          randomizer: { type: 'seven_bag', bag_state: [...bag].sort() },
        });
        starts++;
      } else {
        // Clys and Lemon Tea buffer new_piece and consume it in play.
        const advance = () => api.send({ type: 'play', move: previous });
        if (!buffered) advance();
        for (const piece of observed) api.send({ type: 'new_piece', piece });
        if (buffered) advance();
      }
      previousRise = rise;
      if (!sold) await delay(ms);
      api.send({ type: 'suggest' });
      const reply = await api.read('suggestion');
      if (sold && !api.closed)
        assert.equal(reply.move_info.limit, Number(process.env.ZSPIN_SELECTIONS || 2048));
      requests++;
      nodes += reply.move_info?.nodes || 0;
      if (!reply.moves.length) return { fault: 'no-suggestion', info: reply.move_info };
      previous = reply.moves[0];
      if (sold) {
        assert.equal(typeof previous.hold, 'boolean');
        diagnostics.spent += reply.move_info.spent;
        diagnostics.recycled += reply.move_info.recycled;
        diagnostics.retained += Number(reply.move_info.reused);
        // S2 has non-T spins. This referee scores only T. Keep the exact
        // selected landing and the hold bit, but omit a non-scoring rotation.
        if (previous.location.type !== 'T' && previous.spin !== 'none') {
          diagnostics.nonT++;
          previous = { ...previous, spin: 'none' };
        }
      }
      if (buffered) {
        // Both C++ adapters return full, none and mini for one and the
        // same landing. Choose the first locally supported interpretation.
        for (const m of reply.moves) assert.deepEqual(m.location, previous.location);
        const ordinary = reply.moves.find((m) => m.spin === 'none');
        assert(ordinary);
        let full = false;
        if (previous.location.type === 'T' && previous.spin === 'full') {
          const plan = route(state, previous, allow180);
          if (!plan.fault) {
            const shadow = Object.create(state);
            const [x, y, rotation] = plan.target;
            shadow.currentTetromino = { typeKey: 'T', x, y, rotation };
            shadow.lastAction = 'rotate';
            full = new Physics(shadow).detectSpin().isSpin;
          }
        }
        if (!full) previous = ordinary;
      }
      previousHold = !state.heldTetromino && previous.location.type !== current;
      if (previous.spin !== 'none') declaredSpins++;
      const plan = route(state, previous, allow180);
      if (plan.fault === 'unreachable') api.onUnreachable?.(state, previous);
      return plan;
    },
    finish() {
      if (!api.closed) api.send({ type: 'stop' });
      return {
        profile: label,
        requestedMs: ms,
        reuse,
        requests,
        starts,
        nodes,
        declaredSpins,
        ...diagnostics,
      };
    },
  };
}
async function main() {
  const [scenario = 'clean', first = '1', count = '1', limit = '100', ms = '8', mode = 'cold', trace = ''] =
    process.argv.slice(2);
  const api = process.env.ZSPIN_CC1
    ? new Protocol(process.env.ZSPIN_CC1, 'Cold Clear')
    : new Protocol(process.env.ZSPIN_CC2 || 'cold-clear-2');
  try {
    const info = await api.ready();
    for (let seed = +first; seed < +first + +count; seed++) {
      const row = await game(
        'Balanced',
        scenario,
        seed,
        +limit,
        trace === 'trace',
        reference(api, +ms, mode === 'reuse')
      );
      write({ ...row, version: info.version });
    }
    api.close();
  } catch (e) {
    api.proc.kill();
    throw e;
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { Protocol, reference, route, footprint, names };
