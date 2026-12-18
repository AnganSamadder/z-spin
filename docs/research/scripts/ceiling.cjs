/**
 * Independent ceiling test. The reachability check uses Physics directly,
 * with a lower bound on y to keep the abstract input graph finite.
 */
'use strict';
const assert = require('node:assert/strict');
const { game, fromGame, write } = require('./replay.cjs');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
const { GameState } = fromGame('./src/modules/state/GameState.ts');
const ids = [...'IOTSZJL'];

function* skyline() {
  let r = 0x5eedn;
  function take(n) {
    r = BigInt.asUintN(64, r * 6364136223846793005n + 1442695040888963407n);
    return Number(r >> 32n) % n;
  }
  for (let k = 0; k < 1000; k++) {
    const heights = Array.from({ length: 9 }, () => 15 + take(5)).concat(0);
    const selected = [];
    while (selected.length < 3) {
      const p = ids[take(7)];
      if (!selected.includes(p)) selected.push(p);
    }
    const [active, next, held] = selected;
    const rest = ids.filter((t) => !selected.includes(t));
    const third = rest.splice(k % 4, 1)[0];
    yield { k, heights, held, queue: [active, next, third, ...rest].join('') };
  }
}
function install(g, f) {
  g.initBoard();
  if (f.heights)
    f.heights.forEach((h, x) => {
      for (let y = 40 - h; y < 40; y++) g.board[y][x] = 1;
    });
  if (f.rows)
    f.rows.forEach((mask, i) => {
      for (let x = 0; x < 10; x++) if (mask & (1 << x)) g.board[40 - f.rows.length + i][x] = 1;
    });
  g.heldTetromino = f.held ? { typeKey: f.held } : null;
  g.nextTetrominoQueue = [...f.queue].map((typeKey) => ({ typeKey }));
  g.currentTetromino = null;
  const physics = new Physics(g);
  assert(physics.spawnNewTetromino().success);
  g.canHold = !!f.canHold;
}
function clone(g) {
  const copy = Object.assign(Object.create(Object.getPrototypeOf(g)), g);
  copy.board = g.board.map((row) => row.slice());
  copy.currentTetromino = { ...g.currentTetromino };
  copy.nextTetrominoQueue = g.nextTetrominoQueue.slice();
  copy.currentBag = g.currentBag.slice();
  return copy;
}
function* locks(g, minY) {
  const h = clone(g),
    p = new Physics(h),
    q = [],
    seen = new Set();
  function add(o) {
    const key = (o.y * 16 + o.x + 2) * 4 + o.rotation;
    if (o.y >= minY && !seen.has(key)) {
      seen.add(key);
      q.push(o);
    }
  }
  add(h.currentTetromino);
  for (let i = 0; i < q.length; i++) {
    const a = q[i],
      { x, y, shape, typeKey } = a;
    if (p.checkCollision(x, y + 1, shape, typeKey)) yield a;
    else add({ ...a, y: y + 1 });
    for (const dx of [-1, 1]) if (!p.checkCollision(x + dx, y, shape, typeKey)) add({ ...a, x: x + dx });
    for (const dir of ['clockwise', 'counter-clockwise', '180']) {
      h.currentTetromino = { ...a };
      if (p.rotate(dir).success) add(h.currentTetromino);
    }
  }
}
function lockSpawn(g, pose) {
  const h = clone(g),
    p = new Physics(h);
  h.currentTetromino = { ...pose };
  if (p.lockTetromino().gameOver || !p.spawnNewTetromino().success) return null;
  return h;
}
function possible(f, minY) {
  const g = new GameState();
  install(g, f);
  for (const a of locks(g, minY)) {
    const h = lockSpawn(g, a);
    if (!h) continue;
    for (const swap of [false, true]) {
      const k = clone(h);
      if (swap && new Physics(k).performHold().gameOver) continue;
      for (const b of locks(k, minY)) if (lockSpawn(k, b)) return true;
    }
  }
  return false;
}
async function main() {
  const [mode = 'main'] = process.argv.slice(2);
  assert(['main', 'cavity', 'rows', 'beam'].includes(mode));
  const list = [...skyline()];
  const viable = list.map((f) => possible(f, 0));
  const bounded = list.map((f) => possible(f, 14));
  assert.deepEqual(viable, bounded);
  const feasible = viable.filter(Boolean).length;
  assert.equal(feasible, 991);
  const variants =
    mode === 'main'
      ? ['Balanced', 'Aggressive', 'Defensive', 'NineZero', 'Cheese']
      : mode === 'beam'
        ? [1, 2, 3, 4, 5, 6, 12]
        : ['Defensive'];
  for (const choice of variants) {
    const outcomes = {},
      fail = [],
      miss = [];
    let successes = 0;
    for (const f of list) {
      if (!viable[f.k]) continue;
      let advisor = null;
      if (mode === 'beam') {
        const { policy } = require('./beam.cjs');
        // The second action cannot look beyond the next spawn.
        const actors = [2, 1].map((d) => policy('Survival', choice, d, true));
        advisor = { suggest: (s, t) => actors[t - 1].suggest(s), finish: () => ({}) };
      }
      const r = await game(
        advisor ? 'Balanced' : choice,
        'clean',
        f.k + 1,
        advisor ? 2 : 1,
        false,
        advisor,
        null,
        (scene) => install(scene.gameState, f)
      );
      outcomes[r.status] = (outcomes[r.status] || 0) + 1;
      if (r.status !== 'cap') fail.push(f.k);
      else successes++;
      if (r.different || r.missing) miss.push(f.k);
    }
    write({ mode, choice, feasible, successes, outcomes, miss, failed: fail });
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { skyline, install, possible, clone, locks };
