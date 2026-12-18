/** Extract one reproducible late-game decision and test both actions through
 * the local lock, rise and spawn functions for all possible packet sizes. */
'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { policy } = require('./beam.cjs');
const { clone, locks } = require('./ceiling.cjs');
const { game, write, diagram, fromGame, random, cells } = require('./replay.cjs');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');
const { route } = require('./cc2.cjs');
const read = (name) => readFileSync(resolve(__dirname, '../evidence', name), 'utf8');
const seed = 160048;
const saved = read('rescues.jsonl')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .find((r) => r.seed === seed);
assert.equal(saved.moves.length, 1);
const choice = saved.moves[0];
process.env.ZSPIN_TAIL = 'bag';

function analyze(snapshot, injected, move) {
  const [hold, kind, label] = move.split('/');
  const g = clone(snapshot);
  const physics = new Physics(g);
  if (hold === 'true') assert(physics.performHold().success);
  const p = Array.from(locks(g, 0)).find(
    (p) => p.typeKey === kind && cells(kind, p.x, p.y, p.rotation) === label
  );
  assert(p);
  const advice = route(snapshot, {
    location: { type: kind },
    localTarget: [p.x, p.y, p.rotation],
    hold: hold === 'true',
    spin: 'none',
  });
  assert(!advice.fault);
  g.currentTetromino = p;
  const result = physics.lockTetromino();
  assert(!result.gameOver);
  const afterClear = diagram(g.board),
    checks = [];
  for (let lift = 0; lift <= 7; lift++) {
    const k = clone(g);
    k.currentTetromino = null;
    const holeStream = random(Math.imul(seed, 0x85ebca6b) ^ 0xb97ee57b);
    for (let i = 0; i < injected; i++) holeStream();
    Math.random = holeStream;
    if (lift) k.addCheeseLines(lift);
    const over = k.board.slice(0, 20).some((row) => row.some((v) => v !== null));
    const empty = clone(k);
    empty.initBoard();
    empty.currentTetromino = null;
    assert(new Physics(empty).spawnNewTetromino().success);
    const next = empty.currentTetromino;
    const footprint = cells(next.typeKey, next.x, next.y, next.rotation).split('.').map(Number);
    const conflicts = footprint.filter((n) => k.board[Math.floor(n / 10)][n % 10] !== null);
    const survives = !over && new Physics(k).spawnNewTetromino().success;
    assert.equal(survives, !over && !conflicts.length);
    checks.push({ lift, over, survives, footprint, conflicts, after: diagram(k.board) });
  }
  return {
    move,
    seq: (advice.hold ? 'hold,' : '') + advice.seq,
    clears: result.clearedLines,
    afterClear,
    checks,
  };
}

async function main() {
  let before, received;
  const planner = policy('Survival', 24, 6, false, false, JSON.parse(read('chosen.json')));
  const control = await game('Balanced', 'irregular', seed, 5000, false, {
    suggest(s, turn, injected) {
      if (turn === choice.turn) {
        before = clone(s);
        received = injected;
      }
      return planner.suggest(s);
    },
    finish: planner.finish,
  });
  assert.equal(control.digest, saved.original);
  assert.equal(control.grayIn - received, 7);
  const original = analyze(before, received, choice.normal);
  const rescue = analyze(before, received, choice.choice);
  assert.equal(rescue.seq, choice.seq);
  assert(!original.checks[7].survives && rescue.checks[7].survives);
  write({
    seed,
    turn: choice.turn,
    active: before.currentTetromino.typeKey,
    held: before.heldTetromino.typeKey,
    queue: before.nextTetrominoQueue.map((p) => p.typeKey).join(''),
    injected: received,
    before: diagram(before.board),
    original,
    rescue,
  });
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
