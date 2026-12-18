#!/usr/bin/env node
'use strict';
// One lock per seat, then the game's own attack exchange. See arena.md.
require('../test/register.cjs');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { parseArgs } = require('node:util');
const { REPLAY_VERSION } = require('../src/modules/logic/Match.ts');
const { Round, reconcile } = require('../src/modules/logic/Round.ts');
const { PROFILES, FAST, strength, Recovery, observe, solve } = require('../src/modules/wasm/Planner.ts');
const { prove, execute } = require('../src/modules/wasm/Proof.ts');
const wasm = require('../test/wasm.cjs');
const { Opponent, names, select } = require('./tbp.cjs');
const wasmSha256 = createHash('sha256')
  .update(readFileSync(require.resolve('../wasm/z_spin_engine_bg.wasm'))).digest('hex');

function options(args) {
  const { values: v } = parseArgs({ args, options: {
    ...Object.fromEntries(['profile', 'opponent', 'quality', 'seed', 'games', 'limit', 'width', 'depth',
      'budget', 'opponent-ms', 'selections', 'timeout-ms'].map(k => [k, { type: 'string' }])),
    ...Object.fromEntries(['single', 'meter', 'trace', 'reuse'].map(k => [k, { type: 'boolean' }])),
  } });
  function number(key, fallback, min, max) {
    if (v[key] === undefined) return fallback;
    const n = Number(v[key]);
    if (!v[key].trim() || !Number.isInteger(n) || n < min || n > max) throw Error('Invalid --' + key);
    return n;
  }
  const profile = v.profile ?? 'Tempo';
  const opponent = v.opponent ?? 'Survival';
  const quality = v.quality ?? 'strong';
  const external = Object.hasOwn(names, opponent);
  if (!Object.hasOwn(PROFILES, profile) || (!external && !Object.hasOwn(PROFILES, opponent)) ||
    !['fast', 'quick', 'strong', 'max'].includes(quality)) throw Error('Unknown profile, opponent or quality');
  const sold = opponent === 'Sold';
  const budget = number('budget', 0, 0, 500);
  const selections = number('selections', sold ? 2048 : undefined, 1, 2048);
  if ((!sold && selections !== undefined) ||
    (sold && (![256, 512, 2048].includes(selections) || v['opponent-ms'] !== undefined))) {
    throw Error('Sold uses --selections 256, 512 or 2048 instead of --opponent-ms');
  }
  if (v.reuse && (!external || sold)) throw Error('--reuse requires CC1, CC2 or Lemon');
  const delay = budget || (opponent === 'Lemon' ? 50 : 8);
  return {
    profile, opponent, quality, seed: number('seed', 1, 0, 0xffffffff),
    games: number('games', 1, 1, 1000000), limit: number('limit', 350, 1, 1000000),
    width: number('width', undefined, 1, 128), depth: number('depth', undefined, 1, 6),
    budget, opponentMs: sold ? undefined : number('opponent-ms', external ? delay : budget, 0, 500),
    selections, reuse: !!v.reuse, meter: !external || !!v.meter,
    timeoutMs: number('timeout-ms', 120000, 1, 2147483647), paired: !v.single, trace: !!v.trace,
  };
}

function clock(samples) {
  const count = samples.length;
  const total = samples.reduce((a, b) => a + b, 0);
  samples.sort((a, b) => a - b);
  const at = q => samples[Math.min(count - 1, Math.floor(q * count))] ?? null;
  return { count, total, mean: count ? total / count : null, p50: at(.5), p95: at(.95), max: at(1) };
}

class Seat {
  constructor(side, local, o) {
    this.side = side;
    this.profile = local ? o.profile : o.opponent;
    this.external = Object.hasOwn(names, this.profile);
    this.budget = local ? o.budget : o.opponentMs;
    this.round = new Round('battle', o.seed, side === 'right' ? o.seed ^ 0x530b2173 : o.seed, o.limit);
    this.recovery = new Recovery();
    this.hash = createHash('sha256');
    this.search = [];
    this.route = [];
    this.playback = [];
    this.holds = this.interrupted = this.expanded = this.alternatives = this.reused = 0;
  }

  async prepare(o, api, record) {
    const game = this.round;
    const input = record.input = observe(game, 5);
    let analysis;
    const begin = performance.now();
    if (this.external) {
      record.reply = await api.suggest(game, input, record.turn);
    } else {
      const active = this.recovery.select(game, this.profile);
      const config = { ...(o.quality === 'fast' ? FAST : strength(active, o.quality)) };
      if (o.width) config.width = o.width;
      if (o.depth) config.depth = o.depth;
      // Keep the internal control independent of which seat moved first.
      // A fresh external search is also compared against fresh local work.
      config.reuse = o.reuse;
      // TBP has no pending-row meter. Keep the original observation for
      // proof execution, but withhold the count from search in blind duels.
      record.config = config;
      const cpu = o.trace && process.cpuUsage();
      const thread = o.trace && process.threadCpuUsage();
      analysis = record.analysis = solve(wasm, o.meter ? input : { ...input, incoming: 0 },
        active, config, this.budget);
      if (o.trace) {
        const active = process.threadCpuUsage(thread);
        const total = process.cpuUsage(cpu);
        record.solveThreadMs = (active.user + active.system) / 1000;
        record.solveCpuMs = (total.user + total.system) / 1000;
      }
      this.expanded += analysis.expanded;
      this.reused += analysis.reused;
      this.interrupted += Number(analysis.interrupted);
    }
    const routed = performance.now();
    this.search.push(record.searchMs = routed - begin);
    let proof;
    if (this.external) {
      const choice = select(game, input, this.profile, record.reply.moves);
      api.accept(choice, input);
      proof = choice.proof;
    } else {
      // A veto based on a hidden rise would leak that rise into the choice.
      proof = prove(game, input, o.meter ? analysis : { ...analysis, depth: 0 });
      if (!proof) throw Error('No verified WASM route');
      this.alternatives += Number(proof.target !== analysis.candidates[0]);
    }
    record.commands = proof.commands;
    record.target = proof.target;
    this.route.push(record.routeMs = performance.now() - routed);
    return proof;
  }

  play(proof, record) {
    const begin = performance.now();
    const game = this.round;
    for (const i of proof.commands.keys()) {
      const result = execute(game, proof, i);
      if (result !== (i === proof.commands.length - 1 ? 'locked' : 'moved')) {
        throw Error('Playback ' + result + ' at input ' + i);
      }
    }
    const event = record.event = game.last;
    if (game.state.totalPiecesPlaced !== record.turn || event.index !== record.turn) {
      throw Error('Expected one lock per turn');
    }
    if (event.lock.spin && (event.lock.dropDistance || !proof.commands.at(-2)?.startsWith('rotate'))) {
      throw Error('Spin without grounded final rotation');
    }
    this.playback.push(record.playbackMs = performance.now() - begin);
    this.holds += Number(proof.target.hold);
    // Same fingerprint as bench/play.cjs for deterministic control matches.
    this.hash.update(proof.commands.join(',') + ';' + event.lock.clearedRows.join(',') + ';' + event.rise + '|');
  }

  check(other) {
    const { stats: s, incoming, remaining, state } = this.round;
    if (s.attack !== s.sent + s.canceled || s.sent !== other.round.stats.received ||
      s.received !== s.canceled + s.risen + incoming || s.risen !== s.dug + remaining) {
      throw Error('Garbage conservation failed');
    }
    let blocks = 0;
    for (const row of state.board) for (const cell of row) blocks += Number(cell !== null);
    if (blocks !== 4 * state.totalPiecesPlaced + 9 * s.risen - 10 * state.totalLinesCleared) {
      throw Error('Board mass changed');
    }
  }

  result(capped) {
    const { status, incoming, state, stats } = this.round;
    return {
      profile: this.profile, status: capped && status === 'playing' ? 'cap' : status,
      locks: state.totalPiecesPlaced, lines: state.totalLinesCleared, score: state.score, holds: this.holds,
      ...stats, incoming, ...(!this.external && { interrupted: this.interrupted, expanded: this.expanded,
        alternatives: this.alternatives, reused: this.reused }),
      searchMs: clock(this.search), routeMs: clock(this.route), playbackMs: clock(this.playback),
      digest: this.hash.digest('hex').slice(0, 24),
    };
  }
}

async function match(o, swapped = false, trace) {
  const begin = performance.now();
  const deadline = begin + o.timeoutMs;
  function checkTime() {
    if (performance.now() >= deadline) throw Error('Game timeout');
  }
  const left = new Seat('left', !swapped, o);
  const right = new Seat('right', swapped, o);
  const seats = [left, right];
  const opponent = swapped ? left : right;
  const local = swapped ? right : left;
  const order = opponent.external ? [opponent, local] : seats;
  let api, fault, record;
  let round = 0;
  let winner = 'invalid';
  try {
    if (o.reuse) wasm.reset_planner_cache();
    if (opponent.external) {
      record = { side: opponent.side, turn: 1, phase: 'startup' };
      api = new Opponent(o, deadline);
      await api.ready();
    }
    while (round < o.limit) {
      const plans = [];
      for (const seat of order) {
        record = { side: seat.side, profile: seat.profile, turn: round + 1 };
        const proof = await seat.prepare(o, api, record);
        checkTime();
        plans.push({ seat, proof, record });
      }
      for (const plan of plans) {
        record = plan.record;
        plan.seat.play(plan.proof, record);
        trace?.(record);
      }
      reconcile(left.round, right.round);
      round++;
      left.check(right);
      right.check(left);
      checkTime();
      if (seats.some(s => s.round.status !== 'playing')) break;
    }
    if (api) {
      record = { side: opponent.side, turn: round, phase: 'shutdown' };
      await api.quit();
    }
    checkTime();
    const a = left.round.status === 'playing', b = right.round.status === 'playing';
    winner = a === b ? 'draw' : a ? 'left' : 'right';
  } catch (e) {
    fault = { ...record, reason: e.message, stderr: api?.stderr || undefined };
    trace?.({ fault });
  } finally {
    await api?.close();
  }
  const { games, trace: verbose, ...settings } = o;
  return {
    ...settings, mode: 'battle', rulesVersion: REPLAY_VERSION, previews: 5, node: process.version, wasmSha256,
    swapped, round, winner, outcome: winner === 'invalid' || winner === 'draw' ? winner :
      winner === local.side ? 'win' : 'loss',
    left: left.result(round === o.limit), right: right.result(round === o.limit),
    protocol: api?.stats, elapsedMs: performance.now() - begin, fault,
  };
}

const json = data => JSON.stringify(data, (_, v) => ArrayBuffer.isView(v) ? Array.from(v) : v);
async function main() {
  if (process.argv.includes('--help')) {
    console.log(`node bench/arena.cjs [--profile Tempo] [--opponent Survival|CC1|CC2|Lemon|Sold]
  --seed N --games N --limit N    First seed, seed pairs, turns per game (1, 1, 350)
  --single                       Play only the first seating of each pair
  --quality fast|quick|strong|max --width N --depth N --budget N
                                 Local search cap in ms (0 for fixed layers)
  --opponent-ms N                Native request delay or local opponent cap
  --reuse                        Retain native search between board resets
  --selections 256|512|2048       Sold search budget
  --meter                        Show waiting rows to Z-Spin against an external bot
  --timeout-ms N                 Whole-game deadline (120000)
  --trace                        Write inputs, replies and lock events to stderr
Set ZSPIN_CC1, ZSPIN_CC2, ZSPIN_LEMON or ZSPIN_SOLD to the matching executable.
Results are JSON Lines on stdout. See bench/arena.md for protocol and clocks.`);
    return;
  }
  // Node's default signal termination skips the exit hook that reaps the bot group.
  process.once('SIGINT', () => process.exit(130));
  process.once('SIGTERM', () => process.exit(143));
  const config = options(process.argv.slice(2));
  for (let i = 0; i < config.games; i++) {
    const seed = (config.seed + i) >>> 0;
    for (const swapped of config.paired ? [false, true] : [false]) {
      const trace = config.trace ? row => console.error(json({ seed, swapped, ...row })) : null;
      const result = await match({ ...config, seed }, swapped, trace);
      console.log(json(result));
      if (result.fault) process.exitCode = 1;
    }
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 2; });
module.exports = { match, options };
