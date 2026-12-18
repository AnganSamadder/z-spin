/** Small regression witnesses for the pinned Z-Spin build. No renderer needed. */
'use strict';
const assert = require('node:assert/strict');
const { game, write, fromGame, diagram } = require('./replay.cjs');
const { install } = require('./ceiling.cjs');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
const { GameState } = fromGame('./src/modules/state/GameState.ts');

function project(result, snapshots) {
  const { profile, status, locks, score, lines, quads, spins, checked, different, missing, maxB2B } = result;
  return {
    profile,
    status,
    locks,
    score,
    lines,
    quads,
    spins,
    checked,
    different,
    missing,
    maxB2B,
    ...snapshots,
  };
}
async function witness(name, f, script = null, compareTimed = false) {
  const s = { name, poses: [] };
  const advisor = script ? { suggest: () => ({ seq: script, hold: false }), finish: () => ({}) } : null;
  const result = await game('Balanced', f ? 'clean' : 'tst', 52, 1, false, advisor, null, (scene) => {
    const g = scene.gameState,
      p = scene.gameLogic.physics;
    if (f) install(g, f);
    s.before = diagram(g.board);
    const place = p.performHardDrop.bind(p);
    p.performHardDrop = () => {
      const piece = g.currentTetromino;
      const grounded = p.checkCollision(piece.x, piece.y + 1, piece.shape, piece.typeKey);
      s.lastAction = g.lastAction;
      s.grounded = grounded;
      const action = compareTimed ? p.lockTetromino() : place();
      if (compareTimed) assert(grounded, 'Direct lock should never float');
      s.clear = action.displayInfo?.clearType;
      return action;
    };
    const lock = p.lockTetromino.bind(p);
    p.lockTetromino = () => {
      const a = g.currentTetromino;
      s.poses.push([a.typeKey, a.x, a.y, a.rotation]);
      const r = lock();
      s.after = diagram(g.board);
      return r;
    };
  });
  const out = project(result, s);
  write(out);
  return out;
}
function tuck() {
  const g = new GameState();
  install(g, { queue: 'JITSZO', canHold: true });
  const p = new Physics(g);
  assert(p.rotate('180').success);
  assert(p.moveAllTheWayRight().success);
  assert(!p.performHardDrop().gameOver);
  const rows = g.board.slice(-2).map((r) => r.reduce((v, c, i) => v + (c === null ? 0 : 1 << i), 0));
  assert.deepEqual(rows, [896, 512]);
  return { rows, queue: 'ITSZOL', canHold: true };
}
async function main() {
  const version = process.argv[2] || 'stock';
  assert(['stock', 'guard'].includes(version));
  const f = tuck();
  const actual = await witness('tuck', f);
  const exact = await witness('tuck-alternative', f, 'soft_drop,move_to_right,hard_drop');
  assert.deepEqual(exact.poses, [['I', 6, 39, 0]]);
  if (version === 'stock') {
    assert.deepEqual(actual.poses, [['I', 6, 37, 0]]);
    assert.equal(actual.different, 1);
  } else {
    assert.deepEqual(actual.poses, exact.poses);
    assert.equal(actual.different, 0);
  }
  const high = { rows: [767, 767, ...Array(17).fill(1022)], queue: 'IOTZJL', held: 'S', canHold: true };
  const loss = await witness('hidden-before-clear', high);
  const escape = await witness('hidden-alternative', high, 'move_to_left,hard_drop');
  assert.equal(loss.status, 'lock-out');
  assert.equal(loss.lines, 0);
  assert.equal(escape.status, 'cap');
  const blocked = { heights: [4, 4, 4, 4, 4, 4, 20, 4, 4, 0], queue: 'SIOTZJ', canHold: true };
  const hold = await witness('empty-hold', blocked);
  const noSwap = await witness(
    'empty-hold-alternative',
    blocked,
    'move_right,rotate_180,rotate_180,move_to_right,rotate,hard_drop'
  );
  assert.equal(hold.status, 'hold-out');
  assert.equal(hold.locks, 0);
  assert.equal(noSwap.status, 'cap');
  assert.equal(noSwap.lines, 1);
  const normal = await witness('hard-drop', null);
  const timed = await witness('direct-lock', null, null, true);
  assert(normal.grounded && timed.grounded);
  assert.equal(normal.lastAction, 'rotate');
  assert.deepEqual(normal.poses, timed.poses);
  assert.deepEqual(normal.after, timed.after);
  assert.equal(normal.clear, 'TRIPLE');
  assert.equal(timed.clear, 'T-SPIN TRIPLE');
  assert.equal(normal.score, 516);
  assert.equal(timed.score, 1816);
  if (version === 'stock') {
    const stale = await game('Defensive', 'clean', 203, 80);
    assert.equal(stale.status, 'double-lock');
    write(project(stale, { name: 'stale-callback' }));
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
