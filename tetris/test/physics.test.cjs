'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Physics } = require('../src/modules/logic/Physics.ts');
const { GameState } = require('../src/modules/state/GameState.ts');

// Bottom-aligned row masks, with bit 0 at the left wall.
function game(queue, rows = []) {
  const state = new GameState();
  state.nextTetrominoQueue = [...queue].map((typeKey) => ({ typeKey }));
  rows.forEach((mask, index) => {
    const y = state.board.length - rows.length + index;
    state.board[y] = state.board[y].map((_, x) => (mask & (1 << x) ? 1 : null));
  });
  const physics = new Physics(state);
  assert.equal(physics.spawnNewTetromino().success, true);
  return { state, physics };
}

// GameScene's debug triple requires the fifth clockwise kick under the overhang.
function groundedTriple() {
  const { state, physics } = game('T', [...Array(5).fill(63), 127, 63, 959, 831, 959]);
  physics.moveAllTheWayRight();
  physics.moveToBottom();
  physics.moveAllTheWayLeft();
  assert.deepEqual(physics.rotate('clockwise'), { success: true, landed: true });
  const { x, y, rotation } = state.currentTetromino;
  assert.deepEqual([x, y, rotation], [6, 38, 1]);
  assert.deepEqual(state.lastKickOffset, { x: -1, y: -2 });
  return { state, physics };
}

test('a zero-distance hard drop awards the same T-spin triple as a timed lock', () => {
  const direct = groundedTriple();
  const dropped = groundedTriple();
  const expected = direct.physics.lockTetromino();
  const actual = dropped.physics.performHardDrop();
  assert.equal(actual.displayInfo.clearType, 'T-SPIN TRIPLE');
  assert.equal(actual.clearedLines, 3);
  assert.deepEqual(actual, expected);
  assert.deepEqual(dropped.state.board, direct.state.board);
  assert.equal(dropped.state.score, direct.state.score);
  assert.equal(dropped.state.score, 16 + 1200);
  assert.deepEqual(actual.lock, {
    typeKey: 'T',
    x: 6,
    y: 38,
    rotation: 1,
    cells: [
      { x: 6, y: 37 },
      { x: 6, y: 38 },
      { x: 7, y: 38 },
      { x: 6, y: 39 },
    ],
    clearedRows: [37, 38, 39],
    spin: true,
    perfectClear: false,
    scoreDelta: 1200,
    dropDistance: 0,
    b2bCount: 1,
    comboCount: 1,
  });
});

function dropInRightWell(physics) {
  assert.equal(physics.rotate('clockwise').success, true);
  physics.moveAllTheWayRight();
  return physics.performHardDrop();
}

test('only repeated difficult clears earn 1.5x, then an ordinary single breaks the chain', () => {
  const { state, physics } = game('III', [...Array(8).fill(511), 1008]);
  const first = dropInRightWell(physics);
  assert.deepEqual(first.displayInfo, { clearType: 'TETRIS', b2bCount: 1, comboCount: 1 });
  assert.equal(state.score, 32 + 800);

  physics.spawnNewTetromino();
  const second = dropInRightWell(physics);
  assert.deepEqual(second.displayInfo, { clearType: 'TETRIS', b2bCount: 2, comboCount: 2 });
  assert.equal(state.score, 832 + 32 + 1200 + 50);

  physics.spawnNewTetromino();
  physics.moveAllTheWayLeft();
  const third = physics.performHardDrop();
  assert.deepEqual(third.displayInfo, { clearType: 'PERFECT CLEAR!', b2bCount: 0, comboCount: 3 });
  assert.equal(state.score, 2114 + 38 + 100 + 100 + 3500);
  assert.equal(third.lock.perfectClear, true);
  assert.equal(third.lock.scoreDelta, 3738);
  assert.equal(state.backToBackActive, false);
  assert.equal(state.totalLinesCleared, 9);
});

test('a placement without a clear resets the combo and keeps the difficult-clear chain', () => {
  const { state, physics } = game('IOI', Array(8).fill(511));
  dropInRightWell(physics);
  physics.spawnNewTetromino();
  const middle = physics.performHardDrop();
  assert.equal(middle.clearedLines, 0);
  assert.equal(middle.displayInfo, undefined);
  assert.equal(state.backToBackActive, true);
  assert.equal(state.backToBackCount, 1);
  assert.equal(state.comboCount, 0);
  assert.equal(middle.lock.b2bCount, 1);
  assert.equal(middle.lock.comboCount, 0);
  assert.equal(middle.lock.scoreDelta, 30);

  physics.spawnNewTetromino();
  const before = state.score;
  const last = dropInRightWell(physics);
  assert.deepEqual(last.displayInfo, { clearType: 'TETRIS', b2bCount: 2, comboCount: 1 });
  assert.equal(state.score - before, 34 + 1200);
});

test('a hard drop that actually moves into a three-corner slot gets a regular single', () => {
  const { state, physics } = game('T', [8, 0, 1007]);
  physics.rotate('clockwise');
  const result = physics.performHardDrop();
  assert.equal(result.displayInfo.clearType, 'SINGLE');
  assert.equal(state.score, 36 + 100);
  assert.equal(state.lastKickOffset, null);
});

test('a final rotation needs three corners before row removal to earn a T-spin double', () => {
  for (const [top, clearType, points] of [
    [1, 'DOUBLE', 300],
    [9, 'T-SPIN DOUBLE', 600],
  ]) {
    const { state, physics } = game('T', [top, 967, 1007]);
    physics.rotate('clockwise');
    physics.moveToBottom();
    assert.equal(physics.rotate('clockwise').success, true);
    const result = physics.performHardDrop();
    assert.equal(result.displayInfo.clearType, clearType);
    assert.equal(state.score, 18 + points);
  }
});

test('three corners without a line earn no spin or clear points', () => {
  const { state, physics } = game('T', [8, 0, 40]);
  physics.rotate('clockwise');
  physics.moveToBottom();
  assert.equal(physics.rotate('clockwise').success, true);
  const result = physics.lockTetromino();
  assert.equal(result.clearedLines, 0);
  assert.equal(result.lock.spin, false);
  assert.equal(result.lock.scoreDelta, 0);
  assert.equal(state.backToBackActive, false);
  assert.equal(state.score, 18);
});

test('the floor counts as two corners when kicking into a back-to-back T-spin single', () => {
  const { state, physics } = game('T', [36, 967]);
  state.backToBackActive = true;
  state.backToBackCount = 1;
  physics.rotate('clockwise');
  physics.moveBlockLeft();
  physics.moveToBottom();
  assert.equal(physics.rotate('counter-clockwise').success, true);
  assert.deepEqual(state.lastKickOffset, { x: 1, y: -1 });
  const result = physics.performHardDrop();
  assert.equal(result.lock.y, 39);
  assert.equal(result.lock.spin, true);
  assert.equal(result.lock.b2bCount, 2);
  assert.equal(result.lock.scoreDelta, 300);
  assert.equal(state.score, 18 + 300);
});

test('blocked moves and stationary drops preserve a grounded T-spin single', () => {
  const { state, physics } = game('T', [8, 0, 1007]);
  physics.moveBlockRight();
  physics.moveToBottom();
  physics.moveBlockLeft();
  assert.equal(physics.rotate('clockwise').landed, true);
  assert.equal(physics.moveBlockLeft().success, false);
  assert.equal(physics.moveAllTheWayRight().success, false);
  assert.equal(physics.moveBlockDown(true).landed, true);
  assert.equal(physics.moveToBottom().landed, true);
  assert.equal(state.lastAction, 'rotate');
  assert.deepEqual(state.lastKickOffset, { x: 0, y: 0 });
  assert.equal(physics.performHardDrop().displayInfo.clearType, 'T-SPIN SINGLE');
  assert.equal(state.score, 18 + 200);
});

test('each successful translation invalidates the previous rotation and kick', () => {
  for (const [method, soft, points] of [
    ['moveBlockLeft', false, 0],
    ['moveBlockRight', false, 0],
    ['moveAllTheWayLeft', false, 0],
    ['moveAllTheWayRight', false, 0],
    ['moveBlockDown', false, 0],
    ['moveBlockDown', true, 1],
    ['moveToBottom', false, 18],
  ]) {
    const { state, physics } = game('T');
    physics.rotate('clockwise');
    physics[method](soft);
    assert.equal(state.lastAction, 'move', method);
    assert.equal(state.lastKickOffset, null, method);
    assert.equal(state.score, points, method);
  }
});

test('a single step reports landing immediately and a blocked step adds no points or resets', () => {
  for (const soft of [true, false]) {
    const { state, physics } = game('I');
    for (let i = 0; i < 18; i++) assert.equal(physics.moveBlockDown(soft).landed, false);
    assert.equal(physics.moveBlockDown(soft).landed, true);
    assert.equal(state.isPieceLanded, true);
    state.lockResetsCount = 3;
    assert.equal(physics.moveBlockDown(soft).landed, true);
    assert.equal(state.lockResetsCount, 3);
    assert.equal(state.score, soft ? 19 : 0);
  }
});

test('queue and filled-hold spawns keep their distinct heights and reset piece history', () => {
  for (const typeKey of 'IOTSZJL') {
    for (const source of ['queue', 'empty hold', 'filled hold']) {
      const { state, physics } = game('J' + typeKey + 'TLISO');
      physics.rotate('counter-clockwise');
      state.lockResetsCount = 15;
      const held = source === 'filled hold';
      if (held) state.heldTetromino = { typeKey };
      const result = source === 'queue' ? physics.spawnNewTetromino() : physics.performHold();
      const context = typeKey + ' from ' + source;
      assert.deepEqual(result, { success: true, landed: false, gameOver: false }, context);
      const piece = state.currentTetromino;
      assert.deepEqual(
        [piece.typeKey, piece.x, piece.y, piece.rotation],
        [typeKey, 4, held || typeKey === 'O' ? 19 : 20, 0],
        context,
      );
      assert.equal(state.lastAction, 'none', context);
      assert.equal(state.lastKickOffset, null, context);
      assert.equal(state.lockResetsCount, 0, context);
      assert.equal(state.canHold, source === 'queue', context);
      assert.equal(state.nextTetrominoQueue.length, held ? 6 : 5, context);
    }
  }
});

test('hold can only replace an active piece once per lock', () => {
  const { state, physics } = game('JIT');
  assert.equal(physics.performHold().success, true);
  assert.equal(state.heldTetromino.typeKey, 'J');
  assert.equal(state.currentTetromino.typeKey, 'I');
  physics.rotate('180');
  assert.equal(physics.performHold().success, false);
  assert.equal(state.lastAction, 'rotate');
  assert.equal(state.currentTetromino.typeKey, 'I');
  physics.performHardDrop();
  assert.equal(state.canHold, true);
  assert.equal(physics.performHold().success, false);
  assert.equal(state.heldTetromino.typeKey, 'J');
  assert.equal(state.nextTetrominoQueue[0].typeKey, 'T');
  assert.equal(physics.spawnNewTetromino().success, true);
  assert.equal(physics.performHold().success, true);
  assert.equal(state.currentTetromino.typeKey, 'J');
  assert.equal(state.heldTetromino.typeKey, 'T');
});

test('an empty hold with no replacement available leaves the active piece alone', () => {
  const { state, physics } = game('J');
  state.nextTetrominoQueue = [];
  physics.rotate('180');
  assert.equal(physics.performHold().success, false);
  assert.equal(state.canHold, true);
  assert.equal(state.currentTetromino.typeKey, 'J');
  assert.equal(state.heldTetromino, null);
  assert.equal(state.lastAction, 'rotate');
});

test('a column at row 20 blocks an empty hold into I but permits a filled-slot swap', () => {
  const high = [...Array(16).fill(64), ...Array(4).fill(511)];
  const empty = game('SIT', high);
  empty.physics.rotate('clockwise');
  const blocked = empty.physics.performHold();
  assert.equal(blocked.gameOver, true);
  assert.equal(empty.state.currentTetromino, null);
  assert.equal(empty.state.totalPiecesPlaced, 0);
  assert.equal(empty.state.lastAction, 'none');
  assert.equal(empty.state.lastKickOffset, null);

  const filled = game('SIT', high);
  filled.state.heldTetromino = { typeKey: 'I' };
  assert.deepEqual(filled.physics.performHold(), { success: true, landed: true, gameOver: false });
  assert.equal(filled.state.currentTetromino.y, 19);
  assert.equal(filled.state.nextTetrominoQueue[0].typeKey, 'I');
});

test('locking a hidden cell ends the game before clearing either complete row and counts once', () => {
  const { state, physics } = game('IOT', [767, 767, ...Array(17).fill(1022)]);
  physics.moveAllTheWayRight();
  assert.equal(physics.rotate('clockwise').landed, true);
  const result = physics.performHardDrop();
  assert.equal(result.gameOver, true);
  assert.equal(result.clearedLines, 0);
  assert.equal(result.displayInfo, undefined);
  assert.equal(state.totalLinesCleared, 0);
  assert.equal(state.score, 0);
  assert.notEqual(state.board[19][8], null);
  assert.ok(state.board[21].every((cell) => cell !== null));
  assert.ok(state.board[22].every((cell) => cell !== null));
  assert.equal(state.currentTetromino, null);
  assert.equal(state.isPieceLanded, false);
  assert.equal(physics.lockTetromino().gameOver, true);
  assert.equal(physics.performHardDrop().gameOver, true);
  assert.equal(physics.moveBlockDown(true).gameOver, true);
  assert.equal(physics.spawnNewTetromino().success, false);
  assert.equal(state.nextTetrominoQueue[0].typeKey, 'O');
  assert.equal(state.totalPiecesPlaced, 1);
  assert.deepEqual(result.lock.clearedRows, []);
  assert.deepEqual(
    result.lock.cells.map((cell) => cell.y),
    [19, 20, 21, 22],
  );
  assert.equal(result.lock.scoreDelta, 0);
  assert.equal(result.lock.spin, false);
});

test('a premature lock cannot place a falling piece, even with a stale landed flag', () => {
  const { state, physics } = game('I');
  state.isPieceLanded = true;
  const premature = physics.lockTetromino();
  assert.equal(state.totalPiecesPlaced, 0);
  assert.equal(premature.lock, undefined);
  assert.equal(state.currentTetromino.typeKey, 'I');
  assert.equal(state.board[20][4], null);
  physics.moveToBottom();
  physics.lockTetromino();
  assert.equal(state.currentTetromino, null);
  assert.equal(state.isPieceLanded, false);
  assert.equal(physics.lockTetromino().lock, undefined);
  assert.equal(state.totalPiecesPlaced, 1);
});

test('a lock reports original nonadjacent rows and just the points earned by that call', () => {
  const { state, physics } = game('IT', [511, 7, 511, 5]);
  physics.moveBlockDown(true);
  const result = dropInRightWell(physics);
  assert.equal(result.displayInfo.clearType, 'DOUBLE');
  assert.equal(result.clearedLines, 2);
  assert.equal(state.score, 1 + 32 + 300);
  assert.deepEqual(result.lock.clearedRows, [36, 38]);
  assert.equal(result.lock.dropDistance, 16);
  assert.equal(result.lock.scoreDelta, 332);
  assert.equal(result.lock.spin, false);
  assert.equal(state.board[38][1], 1);
  assert.equal(state.board[39][1], null);
  assert.equal(state.board.length, 40);
});

test('if the board changes under an active piece, a stale lock cannot overwrite it', () => {
  for (const method of ['lockTetromino', 'performHardDrop']) {
    const { state, physics } = game('I');
    if (method === 'lockTetromino') physics.moveToBottom();
    const { x, y } = state.currentTetromino;
    const before = state.score;
    state.board[y][x] = 0x808080;
    assert.equal(physics[method]().lock, undefined, method);
    assert.equal(state.board[y][x], 0x808080, method);
    assert.equal(state.totalPiecesPlaced, 0, method);
    assert.equal(state.score, before, method);
  }
});

test('game over freezes the active piece even if a late input arrives before cleanup', () => {
  const { state, physics } = game('T');
  state.gameOver = true;
  assert.equal(physics.rotate('clockwise').success, false);
  assert.equal(physics.moveBlockRight().success, false);
  assert.equal(physics.moveToBottom().landed, false);
  assert.equal(physics.performHold().success, false);
  assert.equal(physics.performHardDrop().lock, undefined);
  assert.equal(state.currentTetromino.rotation, 0);
  assert.equal(state.score, 0);
  assert.equal(state.totalPiecesPlaced, 0);
});
