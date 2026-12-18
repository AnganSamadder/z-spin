/**
 * Replays Z-Spin's real WASM planner through its TypeScript scene and physics.
 * Run in a fresh Node process. No game files are written. See methods.md.
 */
'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { createRequire } = require('node:module');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const root = process.env.ZSPIN_ROOT || process.cwd();
const fromGame = createRequire(path.resolve(root, 'tetris/package.json'));
const ts = fromGame('typescript');
const wasmDir = path.resolve(process.env.ZSPIN_WASM || path.join(root, 'tetris/wasm'));

// Use the game's own classes, with just the Phaser renderer, browser, and wall clock removed.
require.extensions['.ts'] = (mod, file) => {
  let source = fs.readFileSync(file, 'utf8');
  // Lab-only rule counterfactual. A zero-distance hard drop retains the
  // previous action. Any positive descent still loses rotation evidence.
  if (process.env.ZSPIN_SPIN === 'preserve' && file.endsWith('/logic/Physics.ts')) {
    const before = "this.gameState.lastAction = 'hard_drop';";
    assert.equal(source.split(before).length, 2);
    source = source.replace(before, 'if (distance > 0) ' + before);
  }
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  });
  mod._compile(js.outputText, file);
};
const phaser = fromGame.resolve('phaser');
require.cache[phaser] = { id: phaser, filename: phaser, loaded: true, exports: { Scene: class {} } };
const { GameScene } = fromGame('./src/scenes/GameScene.ts');
const { WasmEngine } = fromGame('./src/modules/wasm/WasmEngine.ts');
const { GameLogic } = fromGame('./src/modules/logic/GameLogic.ts');
const Loader = fromGame('./src/modules/wasm/WasmLoader.ts').default;
const { DEFAULT_SETTINGS } = fromGame('./src/types.ts');
const { TETROMINOES } = fromGame('./src/constants.ts');
const { initSync, Strategy, WasmTetrisEngine } = require(path.join(wasmDir, 'z_spin_engine.js'));
const write = (x) => process.stdout.write(JSON.stringify(x) + '\n');
const none = () => {};
let capture = null;
let warnings = 0,
  desyncs = 0;
console.warn = (msg) => {
  warnings++;
  if (String(msg).includes('DESYNC')) desyncs++;
};
console.log = (msg) => {
  if (capture && typeof msg === 'string' && msg.includes('WINNER:')) {
    const match = /x=(-?\d+), y=(-?\d+), rot=(\d+)/.exec(msg);
    if (match) capture.push(match.slice(1).map(Number));
  }
};
console.debug = console.info = none;
global.document = { getElementById: () => null };
const pending = [];
global.setTimeout = (fn) => pending.push(fn);
initSync({ module: fs.readFileSync(path.join(wasmDir, 'z_spin_engine_bg.wasm')) });

// xorshift32 with independent streams for pieces and holes.
function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
function cells(key, x, y, rot) {
  const { shapes, pivot } = TETROMINOES[key];
  const shape = shapes[rot] || shapes[0];
  const result = [];
  shape.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v) result.push((y + r - pivot.r) * 10 + x + c - pivot.c);
    })
  );
  return result.join('.');
}
function fieldStats(board) {
  const heights = Array(10).fill(0);
  let holes = 0,
    gray = 0,
    blocks = 0;
  for (let y = 0; y < 40; y++) {
    let cheese = false;
    for (let x = 0; x < 10; x++) {
      const v = board[y][x];
      if (v !== null) {
        if (v === 0x808080) cheese = true;
        if (!heights[x]) heights[x] = 40 - y;
        blocks++;
      } else if (heights[x]) holes++;
    }
    if (cheese) gray++;
  }
  return { max: Math.max(...heights), holes, gray, blocks, wellOpen: heights[9] === 0 };
}
function diagram(board) {
  return board
    .slice(-20)
    .map((row) => row.map((v) => (v === null ? '.' : v === 0x808080 ? 'g' : '#')).join(''));
}
const scenarios = {
  clean: { start: 0 },
  dig10: { start: 10, dig: true },
  dig16: { start: 16, dig: true },
  pulse: { start: 0, every: 10, add: 2 },
  storm: { start: 0, every: 12, add: 4 },
  surge: { start: 0, every: 10, add: 4 },
  flood: { start: 0, every: 8, add: 4 },
  aligned: { start: 0, every: 10, add: 4, sameGap: true },
  irregular: { start: 0, irregular: true },
  tst: { start: 0, tst: true },
};
const profiles = ['Balanced', 'Aggressive', 'Defensive', 'NineZero', 'Cheese', 'RustCheese', 'Adaptive90'];
async function* steps(
  profile,
  scenario,
  seed,
  limit,
  trace = false,
  advisor = null,
  seat = null,
  fixture = null
) {
  warnings = desyncs = 0;
  const spec = scenarios[scenario];
  assert(spec && profiles.includes(profile) && Number.isInteger(seed) && limit > 0);
  const settings = {
    ...DEFAULT_SETTINGS,
    aiStrategy: profile === 'RustCheese' ? 'Cheese' : profile === 'Adaptive90' ? 'NineZero' : profile,
  };
  // The constructor shuffles a throwaway bag. Keep those six draws off the
  // other seat’s piece stream. resetGame installs its own stream below.
  Math.random = random(seed);
  const scene = new GameScene(),
    state = scene.gameState;
  const timer = () => ({ remove: none, paused: false });
  scene.time = { delayedCall: timer, addEvent: timer };
  scene.scene = { isPaused: () => false };
  scene.registry = new Map([['gameSettings', settings]]);
  scene.gameRenderer = new Proxy({}, { get: () => none });
  scene.gameLogic = new GameLogic(scene, state, scene.gameRenderer);
  scene.wasmEngine = new WasmEngine(scene);
  const ai = scene.wasmEngine;
  const engine = new WasmTetrisEngine();
  assert(await ai.initialize({ isLoaded: () => true, createEngine: () => engine }));
  scene.isWasmActive = true;
  ai.activate();
  const pieceRng = random(Math.imul(seed, 0x9e3779b1) ^ 0x631ff22d);
  const garbageRng = random(Math.imul(seat?.holeSeed ?? seed, 0x85ebca6b) ^ 0xb97ee57b);
  Math.random = pieceRng;
  scene.resetGame();
  const arrivalRng = random(Math.imul(seed, 0x741d25f9) ^ 0xcef06cf7);
  let nextArrival = 5 + Math.floor(arrivalRng() * 11);
  function incoming(turn) {
    if (turn >= limit) return 0;
    if (spec.irregular && turn === nextArrival) {
      nextArrival += 5 + Math.floor(arrivalRng() * 11);
      return 1 + Math.floor(arrivalRng() * 7);
    }
    return spec.every && turn % spec.every === 0 ? spec.add : 0;
  }
  let injected = 0;
  function inject(n) {
    const gap = spec.sameGap ? garbageRng() : null;
    Math.random = seat?.columnHoles ? seat.columnHoles(garbageRng, n) : gap === null ? garbageRng : () => gap;
    state.addCheeseLines(n);
    Math.random = pieceRng;
    injected += n;
  }
  if (spec.start) inject(spec.start);
  if (spec.tst) scene.setupTstDebugScenario();
  if (fixture) fixture(scene);
  const initial = fieldStats(state.board);
  const digest = createHash('sha256');
  if (spec.tst) injected = initial.gray;
  const initialQueue =
    state.currentTetromino.typeKey + state.nextTetrominoQueue.map((p) => p.typeKey).join('');
  assert.equal(initialQueue.length, 6);
  const out = {
    profile,
    scenario,
    seed,
    limit,
    initialQueue,
    initialGray: initial.gray,
    status: 'cap',
    locks: 0,
    lines: 0,
    quads: 0,
    spins: 0,
    perfect: 0,
    score: 0,
    holds: 0,
    calls: 0,
    checked: 0,
    different: 0,
    missing: 0,
    rightOpen: 0,
    sumHeight: 0,
    peak: initial.max,
    sumHoles: 0,
    worstHoles: initial.holes,
    grayIn: 0,
    grayOut: 0,
    firstDig: 0,
    first40: 0,
    maxCombo: 0,
    maxB2B: 0,
    planMs: 0,
  };
  // Optional policy overlay. Count turns once even if the engine replans after hold.
  const recovery = { active: false, clean: 0, dwell: 0 };
  function switchPolicy() {
    const b = fieldStats(state.board);
    let need = b.max >= 14;
    for (let x = 0; x < 9 && !need; x++) {
      let covered = false;
      for (let y = 20; y < 40; y++) {
        if (state.board[y][x] !== null) covered = true;
        else if (covered) {
          need = true;
          break;
        }
      }
    }
    if (recovery.active) {
      recovery.dwell++;
      recovery.clean = need ? 0 : recovery.clean + 1;
      if (recovery.clean >= 3 && recovery.dwell >= 4) recovery.active = false;
    } else if (need) {
      recovery.active = true;
      recovery.clean = recovery.dwell = 0;
    }
    out.recoveryTurns = (out.recoveryTurns || 0) + Number(recovery.active);
  }
  const physics = scene.gameLogic.physics;
  const originalSearch = engine.getFullMoveSequenceWithPositionAndHold.bind(engine);
  class PlaybackFault extends Error {}
  let turnCalls = 0,
    advice = null;
  let target,
    plans,
    actual,
    result,
    overflow = false;
  engine.getFullMoveSequenceWithPositionAndHold = (...args) => {
    out.calls++;
    if (++turnCalls > 8) throw new PlaybackFault('replan-loop');
    if (profile === 'RustCheese') args[8] = Strategy.Cheese;
    if (profile === 'Adaptive90') {
      assert.equal(args[8], Strategy.NineZero);
      if (turnCalls === 1) switchPolicy();
      if (recovery.active) args[8] = Strategy.NineZeroRecovery;
    } else assert.equal(args[8], profiles.indexOf(profile));
    capture = [];
    const t = performance.now();
    let seq;
    if (advisor) {
      assert(advice, 'Expected an external plan');
      const holding = turnCalls === 1 && advice.hold;
      if (turnCalls > 1 + Number(advice.hold)) throw new PlaybackFault('replan');
      seq = (holding ? 'hold,' : '') + advice.seq;
      if (!holding) capture.push(advice.target);
    } else {
      seq = originalSearch(...args);
    }
    out.planMs += performance.now() - t;
    digest.update(JSON.stringify([args.slice(1, 8), seq]));
    target = capture[0];
    if (trace) plans.push({ start: args.slice(1), seq, winners: capture });
    capture = null;
    if (seq === 'hold' || seq.startsWith('hold,')) out.holds++;
    return seq;
  };
  const lock = physics.lockTetromino.bind(physics);
  physics.lockTetromino = () => {
    if (actual !== null) throw new PlaybackFault('double-lock');
    const p = state.currentTetromino;
    actual = [p.typeKey, p.x, p.y, p.rotation];
    if (target) {
      out.checked++;
      if (cells(p.typeKey, ...target) !== cells(...actual)) out.different++;
    } else out.missing++;
    const inspectSpin = process.env.ZSPIN_SPIN && p.typeKey === 'T';
    const rotation = inspectSpin && physics.detectSpin().isSpin;
    result = lock();
    if (process.env.ZSPIN_SPIN) {
      const cleared = result.clearedLines;
      const counted = !!result.displayInfo?.clearType.includes('SPIN');
      if (counted) {
        assert(rotation);
        out['spin' + cleared] = (out['spin' + cleared] || 0) + 1;
      }
      if (advice?.move?.spin === 'full') {
        out.spinAttempts = (out.spinAttempts || 0) + 1;
        if (!rotation || !cleared) out.withoutRotation = (out.withoutRotation || 0) + 1;
        if (rotation && cleared && !counted) out.uncredited = (out.uncredited || 0) + 1;
      }
    }
    out.locks++;
    if (result.clearedLines === 4) out.quads++;
    if (result.displayInfo?.clearType.includes('SPIN')) out.spins++;
    if (result.displayInfo?.clearType.includes('PERFECT')) out.perfect++;
    const added = seat ? seat.resolve(result, out.locks, limit) : incoming(out.locks);
    if (!state.gameOver && added) {
      inject(added);
      // Defined for these hypothetical pressure scenarios only. Stop before
      // another plan if the rise pushes any occupied cell into a hidden row.
      overflow = state.board.slice(0, 20).some((row) => row.some((v) => v !== null));
    }
    return result;
  };
  for (let turn = 1; turn <= limit; turn++) {
    assert(!state.gameOver && state.currentTetromino && pending.length === 0);
    if (seat) {
      // The referee resumes one board at a time. Keep all mutable streams local
      // to its seat, including diagnostics and the game's piece RNG.
      const saved = [warnings, desyncs];
      const stop = yield turn;
      [warnings, desyncs] = saved;
      Math.random = pieceRng;
      if (stop) {
        out.status = 'survived';
        break;
      }
    }
    const before = trace && diagram(state.board);
    const next = trace && state.nextTetrominoQueue.map((p) => p.typeKey).join('');
    const held = state.heldTetromino?.typeKey || '-';
    plans = [];
    target = actual = result = null;
    turnCalls = 0;
    let fault;
    if (advisor) {
      const started = performance.now();
      advice = await advisor.suggest(state, turn, injected, profile);
      out.planMs += performance.now() - started;
      if (advice.fault) {
        out.status = advice.fault;
        if (trace) write({ turn, profile, scenario, seed, before, next, held, advice });
        break;
      }
    }
    try {
      scene.update(turn * 101, 101);
      let n = 0;
      while (pending.length) {
        if (++n >= 256) throw new PlaybackFault('timeout');
        pending.shift()();
      }
    } catch (e) {
      if (!(e instanceof PlaybackFault)) throw e;
      fault = e.message;
      pending.length = 0;
    }
    // The UI only reads these strings for diagnostics. Bound storage in long runs.
    ai.currentMoveLogs.length = 0;
    const b = fieldStats(state.board);
    if (trace)
      write({
        turn,
        profile,
        scenario,
        seed,
        before,
        fault,
        advice: advice || undefined,
        next,
        held,
        plans,
        actual,
        result,
        after: diagram(state.board),
        ...b,
        score: state.score,
        over: state.gameOver,
      });
    if (out.locks !== turn) {
      assert.equal(out.locks, turn - 1);
      out.status = fault || (state.gameOver ? 'hold-out' : 'stalled');
      break;
    }
    assert.equal(out.locks, state.totalPiecesPlaced);
    assert.equal(
      b.blocks,
      initial.blocks + (injected - initial.gray) * 9 + 4 * out.locks - 10 * state.totalLinesCleared,
      'Block mass changed'
    );
    out.peak = Math.max(out.peak, b.max);
    out.sumHeight += b.max;
    out.sumHoles += b.holes;
    out.worstHoles = Math.max(out.worstHoles, b.holes);
    out.rightOpen += Number(b.wellOpen);
    out.open6 = (out.open6 || 0) + Number(state.board.every((row) => row[6] === null));
    out.maxCombo = Math.max(out.maxCombo, state.comboCount);
    out.maxB2B = Math.max(out.maxB2B, state.backToBackCount);
    digest.update(JSON.stringify([actual, b, state.totalLinesCleared]));
    if (!out.firstDig && b.gray < injected) out.firstDig = turn;
    if (!out.first40 && state.totalLinesCleared >= 40) out.first40 = turn;
    if (fault) {
      out.status = fault;
      break;
    }
    if (overflow) {
      out.status = 'rise-out';
      break;
    }
    if (state.gameOver) {
      out.status = result.gameOver ? 'lock-out' : 'block-out';
      break;
    }
    if (spec.dig && b.gray === 0) {
      out.status = 'dug';
      break;
    }
  }
  out.warnings = warnings;
  out.desyncs = desyncs;
  out.lines = state.totalLinesCleared;
  out.grayIn = injected;
  out.grayOut = injected - fieldStats(state.board).gray;
  out.score = state.score;
  out.digest = digest.digest('hex').slice(0, 24);
  out.planMs = +out.planMs.toFixed(3);
  if (advisor) Object.assign(out, await advisor.finish());
  engine.free();
  return out;
}
async function game(...args) {
  const r = await steps(...args).next();
  assert(r.done, 'A two-board run requires the referee');
  return r.value;
}
async function main() {
  const [profile = 'Balanced', scenario = 'clean', first = '1', count = '1', limit = '100', mode = ''] =
    process.argv.slice(2);
  for (let seed = +first; seed < +first + +count; seed++) {
    write(await game(profile, scenario, seed, +limit, mode === 'trace'));
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = {
  game,
  steps,
  random,
  fieldStats,
  diagram,
  profiles,
  scenarios,
  Strategy,
  Loader,
  fromGame,
  cells,
  TETROMINOES,
  write,
};
