/** Compare the research WASM transitions with the actual TypeScript rules.
 * This exercises anchors, kick reachability, losing locks and the next spawn.
 * It deliberately excludes spin labels, scoring, input timing and garbage rises.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { random, fromGame, cells, write } = require('./replay.cjs');
const { skyline, locks, clone } = require('./ceiling.cjs');
const { GameState } = fromGame('./src/modules/state/GameState.ts');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
const { reachable, verify_spawn, verify_lock } = require(
  path.resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js')
);
const kinds = [...'IOTSZJL'];
const boardMasks = (b) => b.map((row) => row.reduce((m, v, i) => m | (Number(v !== null) << i), 0));
const history = createHash('sha256');
const totals = {};
const failures = [];
function trial(name, index, board) {
  const stats = (totals[name] ??= {
    boards: 0,
    spawns: 0,
    blocked: 0,
    poses: 0,
    footprints: 0,
    lost: 0,
    lines: 0,
    nextSpawns: 0,
    missing: 0,
    extra: 0,
    wrong: 0,
  });
  stats.boards++;
  for (const [id, typeKey] of kinds.entries())
    for (const held of [false, true]) {
      stats.spawns++;
      const game = new GameState();
      game.board = Array.from(board, (row) =>
        Array.from({ length: 10 }, (_, x) => (row & (1 << x) ? 1 : null))
      );
      const physics = new Physics(game);
      game.nextTetrominoQueue = [{ typeKey }, ...kinds.map((typeKey) => ({ typeKey }))];
      const s = held ? physics.spawnHeld(typeKey) : physics.spawnNewTetromino();
      const [x, y, r, ok] = verify_spawn(board, id, held);
      assert.equal(!s.gameOver, !!ok);
      if (!ok) {
        stats.blocked++;
        continue;
      }
      const start = game.currentTetromino;
      assert.deepEqual([x, y, r], [start.x, start.y, start.rotation]);
      const result = reachable(board, id, x, y, r);
      const poses = new Map(),
        byCells = new Set();
      for (let i = 0; i < result.length; i += 3) {
        const a = Array.from(result.subarray(i, i + 3));
        poses.set(a.join(','), a);
        byCells.add(cells(typeKey, ...a));
      }
      assert.equal(poses.size * 3, result.length);
      stats.poses += poses.size;
      stats.footprints += byCells.size;
      const tsCells = new Set();
      const expected = new Set();
      for (const p of locks(game, 0)) {
        const code = [p.x, p.y, p.rotation].join(',');
        const footprint = cells(typeKey, p.x, p.y, p.rotation);
        tsCells.add(footprint);
        expected.add(code);
        if (!poses.has(code)) continue;
        const child = clone(game);
        child.currentTetromino = { ...p };
        const engine = new Physics(child);
        const verdict = engine.lockTetromino();
        const after = boardMasks(child.board);
        const actual = verify_lock(board, id, p.x, p.y, p.rotation);
        const lost = verdict.gameOver;
        let mask = 0;
        if (lost) stats.lost++;
        else {
          stats.lines += verdict.clearedLines;
          child.nextTetrominoQueue = kinds
            .map((typeKey) => ({ typeKey }))
            .concat(kinds.map((typeKey) => ({ typeKey })));
          for (let j = 0; j < 7; j++) {
            child.gameOver = false;
            child.currentTetromino = null;
            if (engine.spawnNewTetromino().success) mask |= 1 << j;
            stats.nextSpawns++;
          }
        }
        if (
          actual[0] !== Number(lost) ||
          actual[1] !== verdict.clearedLines ||
          actual[2] !== mask ||
          !after.every((v, j) => actual[j + 3] === v)
        ) {
          stats.wrong++;
          if (failures.length < 4)
            failures.push({
              name,
              index,
              typeKey,
              held,
              code,
              board: Array.from(board),
              after,
              mask,
              actual: Array.from(actual),
            });
        }
        history.update(JSON.stringify([name, index, id, held, code, mask, after]));
      }
      const missing = [...expected].filter((p) => !poses.has(p));
      const extra = [...poses.keys()].filter((p) => !expected.has(p));
      stats.missing += missing.length;
      stats.extra += extra.length;
      if ((missing.length || extra.length) && failures.length < 4)
        failures.push({
          name,
          index,
          typeKey,
          held,
          missing,
          extra,
          board: Array.from(board),
          ts: tsCells.size,
          wasm: byCells.size,
        });
    }
}
function main() {
  Math.random = random(0x319aa);
  const board = new Uint32Array(40);
  for (const f of skyline()) {
    board.fill(0);
    f.heights.forEach((n, x) => {
      for (let i = 0; i < n; i++) board[39 - i] |= 1 << x;
    });
    trial('high', f.k, board);
  }
  const draw = random(0x7e1502),
    take = (n) => Math.floor(draw() * n);
  for (let i = 0; i < 512; i++) {
    board.fill(0);
    const n = take(21);
    for (let y = 0; y < n; y++) board[39 - y] = take(1023);
    trial('arbitrary', i, board);
  }
  write({ totals, failures, digest: history.digest('hex') });
  assert.equal(failures.length, 0);
}
main();
