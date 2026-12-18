'use strict';
// Tetris Bot Protocol bridge. Opponents are separate, caller-supplied processes.
require('../test/register.cjs');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const { TETROMINOES, TETROMINO_KEYS } = require('../src/constants.ts');
const { cells } = require('../src/modules/wasm/Route.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');

const colors = new Map(TETROMINO_KEYS.map(k => [TETROMINOES[k].color, k]));
const kinds = queue => Array.from(queue, i => TETROMINO_KEYS[i]);

function start(input, board) {
  return {
    type: 'start',
    board: board.toReversed().map(row => row.map(c => c === null ? null : colors.get(c) ?? 'G')),
    hold: TETROMINO_KEYS[input.held] ?? null,
    queue: kinds(input.queue),
    combo: input.combo,
    back_to_back: input.b2b,
    randomizer: {
      type: 'seven_bag',
      bag_state: TETROMINO_KEYS.filter((_, i) => input.bag & (1 << i)).sort(),
    },
  };
}

// TBP counts up from the floor. Its I and O centers move to a different
// mino on each quarter turn. Z-Spin keeps the same anchor in the shape grid.
function landing({ type, orientation, x, y }) {
  let rotation = ['north', 'east', 'south', 'west'].indexOf(orientation);
  if (!TETROMINO_KEYS.includes(type) || rotation < 0 || ![x, y].every(Number.isInteger)) {
    throw Error('Invalid TBP location');
  }
  y = 39 - y;
  if (type === 'I') {
    if (rotation === 1 || rotation === 2) x--;
    if (rotation >= 2) y--;
  } else if (type === 'O') {
    if (rotation >= 2) x--;
    if (rotation === 0 || rotation === 3) y--;
    rotation = 0;
  }
  if (cells(type, x, y, rotation).length !== 4) throw Error('Out-of-bounds TBP location');
  return { type, x, y, rotation };
}

function select(game, input, name, moves) {
  if (!Array.isArray(moves) || !moves.length) throw Error('No suggestion');
  const first = moves[0];
  const piece = landing(first.location);
  const { type, x, y, rotation } = piece;
  const hold = first.hold === undefined && name !== 'Sold'
    ? type !== TETROMINO_KEYS[input.queue[0]] : first.hold;
  const source = hold ? (input.held < 0 ? input.queue[1] : input.held) : input.queue[0];
  if (typeof hold !== 'boolean' || (hold && !input.canHold) || TETROMINO_KEYS[source] !== type) {
    throw Error('Invalid hold or piece');
  }
  const goal = cells(type, x, y, rotation);
  const rows = input.rows.slice();
  for (const id of goal) rows[Math.floor(id / 10)] |= 1 << (id % 10);
  // Hidden locks lose before compaction. Proof checks this prediction against Physics.
  const lines = goal[0] < 200 ? 0 : rows.filter(row => row === 1023).length;
  const lemon = name === 'Lemon';
  if (lemon && moves.some(m => m.hold !== first.hold ||
    ['type', 'x', 'y', 'orientation'].some(key => m.location[key] !== first.location[key]))) {
    throw Error('Lemon offered different landings');
  }
  // Lemon lists spin labels for one placement. All other adapters bind to
  // the first suggestion. Never use another set of cells to rescue a game.
  for (const chosen of lemon ? moves : [first]) {
    if (!['none', 'mini', 'full'].includes(chosen.spin)) throw Error('Invalid spin');
    const nonT = type !== 'T' && chosen.spin !== 'none';
    if (nonT && lemon) continue;
    if (nonT && name !== 'Sold') throw Error('Unsupported spin');
    // Sold's all-spin rules also label non-T moves. Preserve its exact hold
    // and cells, count the declaration separately and give no spin credit.
    const requested = !nonT && chosen.spin !== 'none';
    const target = { ...piece, hold, lines, spin: requested && lines > 0 };
    if (requested && !lines) target.requireSpin = true;
    // A legal move that loses must still be played. Only the local search
    // knows whether it found a way to survive (positive analysis depth).
    const candidates = [target];
    // An unconstrained route may itself end with a scoring rotation. Let
    // Physics verify that credit on the same cells. Never waive a required spin.
    if (type === 'T' && lines && !target.spin) candidates.push({ ...target, spin: true });
    const proof = prove(game, input, { depth: 0, candidates });
    if (proof) return { proof, chosen, nonT };
  }
  throw Error(type === 'T' && first.spin !== 'none' && !lemon
    ? 'No verified grounded T-spin' : 'No verified route to suggestion');
}

const names = { CC1: 'Cold Clear', CC2: 'Cold Clear 2', Lemon: 'Lemon Tea', Sold: 'Sold Slear' };

class Opponent {
  constructor(options, deadline) {
    this.options = options;
    this.deadline = deadline;
    this.name = options.opponent;
    this.sold = this.name === 'Sold';
    const key = 'ZSPIN_' + this.name.toUpperCase();
    if (!process.env[key]) throw Error('Set ' + key + ' to an executable path');
    this.stats = { starts: 0, requests: 0, delayMs: 0, replyMs: 0, ponderWindowMs: 0,
      declaredSpins: 0, nonT: 0, incidentalSpins: 0 };
    const env = { ...process.env, RAYON_NUM_THREADS: '1' };
    if (this.sold) env.ZSPIN_SELECTIONS = String(options.selections);
    this.stderr = '';
    const group = process.platform !== 'win32';
    this.launched = performance.now();
    const child = this.child = spawn(process.env[key], [], { env, detached: group });
    this.kill = () => {
      if (!child.pid) return;
      try {
        if (group) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch (e) {
        if (e.code !== 'ESRCH') throw e;
      }
    };
    process.once('exit', this.kill);
    const fail = e => {
      this.error ??= e;
      this.waiter?.reject(e);
    };
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stderr.on('data', chunk => { this.stderr = (this.stderr + chunk).slice(-2048); });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('error', fail);
    lines.on('line', line => {
      if (!this.waiter) return fail(Error('Unsolicited TBP output: ' + line.slice(0, 200)));
      this.waiter.resolve(line);
      this.waiter = null;
    });
    lines.on('close', () => {
      if (!this.quitting) fail(Error('Opponent closed its output'));
    });
    this.closed = new Promise(resolve => child.once('close', (code, signal) => {
      if (code !== 0) fail(Error('Opponent exit ' + (signal ?? code)));
      resolve();
    }));
  }

  async wait(promise, phase) {
    const remaining = this.deadline - performance.now();
    let timer;
    try {
      const result = await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error((remaining <= 5000 ? 'Game' : 'Protocol') +
          ' timeout at ' + phase)), Math.min(5000, remaining));
      })]);
      if (this.error) throw this.error;
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  async read(type) {
    if (this.error) throw this.error;
    this.waiter = Promise.withResolvers();
    const line = await this.wait(this.waiter.promise, type);
    let msg;
    try { msg = JSON.parse(line); } catch { throw Error('Malformed ' + type + ': ' + line.slice(0, 200)); }
    if (msg?.type !== type) throw Error('Expected ' + type + ', got ' + line.slice(0, 200));
    return msg;
  }

  send(msg) {
    if (this.error) throw this.error;
    this.child.stdin.write(JSON.stringify(msg) + '\n');
  }

  async ready() {
    const info = await this.read('info');
    this.stats.name = info.name;
    this.stats.version = info.version;
    if (info.name !== names[this.name]) throw Error('Wrong opponent: ' + info.name);
    if (typeof info.version !== 'string') throw Error('Missing opponent version');
    if (this.sold && info.selections !== this.options.selections) throw Error('Wrong selection budget');
    this.send({ type: 'rules', randomizer: 'seven_bag' });
    await this.read('ready');
    this.stats.startupMs = performance.now() - this.launched;
  }

  endPonder() {
    if (this.lastAnswer === undefined) return;
    this.stats.ponderWindowMs += performance.now() - this.lastAnswer;
    this.lastAnswer = undefined;
  }

  async suggest(game, input, turn) {
    const s = this.stats;
    const { reuse, opponentMs, selections } = this.options;
    this.endPonder();
    // A locally credited spin can change the chain the bot would infer from play.
    // The pinned CC2 advance resets combo on misses but never increments it.
    const refreshCombo = this.name === 'CC2' && input.combo > 0;
    if (!this.running || game.last.rise || this.incidental || refreshCombo) {
      if (this.running) this.send({ type: 'stop' });
      const message = start(input, game.state.board);
      if (this.sold) message.turn = turn;
      this.send(message);
      this.running = true;
      s.starts++;
    } else {
      const play = { type: 'play', move: this.previous };
      // Lemon buffers new_piece until play. Cold Clear consumes play first.
      if (this.name !== 'Lemon') this.send(play);
      for (const piece of kinds(input.queue.slice(-this.draws))) this.send({ type: 'new_piece', piece });
      if (this.name === 'Lemon') this.send(play);
    }
    const before = performance.now();
    if (opponentMs) await this.wait(delay(opponentMs, undefined, { ref: false }), 'delay');
    const requested = performance.now();
    if (opponentMs) s.delayMs += requested - before;
    this.send({ type: 'suggest' });
    s.requests++;
    const reply = await this.read('suggestion');
    const answered = performance.now();
    s.replyMs += answered - requested;
    if (reuse) this.lastAnswer = answered;
    else {
      this.send({ type: 'stop' });
      this.running = false;
    }
    const info = reply.move_info;
    if (Number.isFinite(info?.nodes)) s.nodes = (s.nodes ?? 0) + info.nodes;
    if (this.sold) {
      if (info?.limit !== selections) throw Error('Wrong selection budget');
      // F14 actualSelections includes credited work from a previous tree.
      if (![info.spent, info.recycled].every(n => Number.isInteger(n) && n >= 0) ||
        info.spent > selections || (reply.moves?.length && info.spent !== selections) ||
        info.recycled > info.spent || (info.recycled > 0 && !info.reused) ||
        typeof info.reused !== 'boolean') throw Error('Invalid Sold counters');
      s.newSelections = (s.newSelections ?? 0) + info.spent - info.recycled;
      s.spent = (s.spent ?? 0) + info.spent;
      s.recycled = (s.recycled ?? 0) + info.recycled;
      s.retained = (s.retained ?? 0) + Number(info.reused);
    }
    return reply;
  }

  accept({ chosen, proof, nonT }, input) {
    this.previous = chosen;
    this.draws = proof.target.hold && input.held < 0 ? 2 : 1;
    this.incidental = chosen.spin === 'none' && proof.target.spin;
    this.stats.incidentalSpins += Number(this.incidental);
    this.stats.declaredSpins += Number(chosen.spin !== 'none');
    this.stats.nonT += Number(nonT);
  }

  async quit() {
    this.endPonder();
    if (this.running) this.send({ type: 'stop' });
    this.quitting = true;
    this.send({ type: 'quit' });
    this.child.stdin.end();
    await this.wait(this.closed, 'quit');
  }

  async close() {
    this.endPonder();
    // A legal protocol reply can still contain no playable move. Give a
    // responsive clock the normal stop/quit handshake so its final CPU
    // sample is on disk before the arena reads and hashes the transcript.
    if (!this.quitting && !this.error && !this.waiter && this.stats.requests &&
        performance.now() < this.deadline) {
      try { await this.quit(); } catch (error) { this.error ??= error; }
    }
    process.removeListener('exit', this.kill);
    try {
      this.kill();
    } catch (error) {
      // macOS can reject a group signal while the leader is exiting.
      // Give Node time to reap it, then retry once for any descendants.
      if (process.platform !== 'darwin' || error.code !== 'EPERM') throw error;
      await Promise.race([this.closed, delay(100, undefined, { ref: false })]);
      this.kill();
    }
    this.child.stdin.destroy();
    // A launcher can exit while its descendants still have the pipes
    // open. Let them drain normally, bounding cleanup for a stuck child.
    const cleanup = setTimeout(() => {
      this.child.stdout.destroy();
      this.child.stderr.destroy();
    }, 1000);
    try { await this.closed; } finally { clearTimeout(cleanup); }
  }
}

module.exports = { landing, start, select, names, Opponent };
