'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { GameState } = require('../src/modules/state/GameState.ts');
const { Physics } = require('../src/modules/logic/Physics.ts');
const { cells, route } = require('../src/modules/wasm/Route.ts');

test.beforeEach((t) => t.mock.method(console, 'debug', () => {}));

function spawn(type) {
  const state = new GameState();
  state.nextTetrominoQueue = [{ typeKey: type }];
  assert.ok(new Physics(state).spawnNewTetromino().success);
  return state;
}

function beforeDrop(state, commands) {
  assert.ok(commands);
  assert.equal(commands.at(-1), 'hard_drop');
  const physics = new Physics(state);
  const play = {
    hold: () => physics.performHold(),
    move_left: () => physics.moveBlockLeft(),
    move_right: () => physics.moveBlockRight(),
    move_to_left: () => physics.moveAllTheWayLeft(),
    move_to_right: () => physics.moveAllTheWayRight(),
    move_down: () => physics.moveBlockDown(false),
    soft_drop: () => physics.moveToBottom(),
    rotate: () => physics.rotate('clockwise'),
    rotate_ccw: () => physics.rotate('counter-clockwise'),
    rotate_180: () => physics.rotate('180'),
  };
  for (const command of commands.slice(0, -1)) {
    const result = play[command]();
    assert.notEqual(result.success, false, command);
    assert.ok(!result.gameOver, command);
  }
  return physics;
}

test('landing IDs use the game pivot, including an I with its anchor outside the board', () => {
  assert.deepEqual(cells('I', -1, 37, 1), [360, 370, 380, 390]);
  assert.deepEqual(cells('O', 8, 38, 0), [388, 389, 398, 399]);
  assert.deepEqual(cells('T', 4, 38, 3), [374, 383, 384, 394]);
});

test('a direct hard drop also covers equivalent I orientations', () => {
  const state = spawn('I');
  const target = { type: 'I', x: 4, y: 38, rotation: 2, hold: false, spin: false };
  assert.deepEqual(route(state, target), ['hard_drop']);
  new Physics(state).performHardDrop();
  assert.deepEqual(
    state.board[39].flatMap((v, x) => (v === null ? [] : x)),
    [3, 4, 5, 6],
  );
});

const swap = { type: 'I', x: 4, y: 39, rotation: 0, hold: true, spin: false };

test('empty hold uses only the first preview, without changing the live state or consuming RNG', (t) => {
  const state = spawn('O');
  state.nextTetrominoQueue = [{ typeKey: 'I' }];
  Object.defineProperty(state, 'currentBag', {
    get: () => assert.fail('read the private bag'),
  });
  t.mock.method(Math, 'random', () => assert.fail('consumed RNG'));
  Object.freeze(state.currentTetromino);
  Object.freeze(state.nextTetrominoQueue);
  Object.freeze(state);
  assert.deepEqual(route(state, swap), ['hold', 'hard_drop']);
});

test('a held I spawns one row above the I from an empty hold', () => {
  const state = spawn('O');
  state.nextTetrominoQueue = [{ typeKey: 'I' }];
  state.board[19][6] = 1;
  assert.deepEqual(route(state, swap), ['hold', 'hard_drop']);
  state.heldTetromino = { typeKey: 'I' };
  assert.equal(route(state, swap), null);
  state.board[19][6] = null;
  assert.deepEqual(route(state, swap), ['hold', 'hard_drop']);
  state.board[20][6] = 1;
  state.heldTetromino = null;
  assert.equal(route(state, swap), null);
  state.heldTetromino = { typeKey: 'I' };
  const commands = route(state, { ...swap, x: 1 });
  assert.deepEqual(commands, ['hold', 'move_to_left', 'hard_drop']);
  const physics = beforeDrop(state, commands);
  assert.equal(state.heldTetromino.typeKey, 'O');
  assert.equal(state.currentTetromino.y, 19);
  assert.equal(physics.performHardDrop().gameOver, false);
});

test('tucks a horizontal I under the overhang of a reversed J', () => {
  const state = spawn('I');
  state.board[38].fill(1, 7);
  state.board[39][9] = 1;
  const target = { type: 'I', x: 6, y: 39, rotation: 0, hold: false, spin: false };
  const commands = route(state, target);
  assert.deepEqual(commands, ['soft_drop', 'move_to_right', 'hard_drop']);
  const physics = beforeDrop(state, commands);
  assert.equal(physics.performHardDrop().gameOver, false);
  assert.deepEqual(
    state.board[39].flatMap((v, x) => (v === null ? [] : x)),
    [5, 6, 7, 8, 9],
  );
});

test('steps down one row to enter a gap that an instant drop would miss', () => {
  const state = spawn('O');
  state.board[19][6] = 1;
  state.board[22][9] = 1;
  const target = { type: 'O', x: 8, y: 20, rotation: 0, hold: false, spin: false };
  const commands = route(state, target);
  assert.deepEqual(commands, ['move_down', 'move_to_right', 'hard_drop']);
  beforeDrop(state, commands);
  assert.deepEqual([state.currentTetromino.x, state.currentTetromino.y], [8, 20]);
});

test('uses a single half turn and leaves the piece and action history intact', () => {
  const state = spawn('T');
  const target = { type: 'T', x: 4, y: 38, rotation: 2, hold: false, spin: false };
  const before = structuredClone(state);
  assert.deepEqual(route(state, target), ['rotate_180', 'hard_drop']);
  assert.deepEqual(structuredClone(state), before);
});

test('rejects unavailable holds and mismatches with active, held or preview piece', () => {
  const state = spawn('I');
  state.nextTetrominoQueue = [];
  assert.equal(route(state, swap), null);
  state.nextTetrominoQueue = [{ typeKey: 'T' }];
  assert.equal(route(state, swap), null);
  state.nextTetrominoQueue = [{ typeKey: 'I' }];
  state.heldTetromino = { typeKey: 'T' };
  assert.equal(route(state, swap), null);
  state.heldTetromino = { typeKey: 'I' };
  state.nextTetrominoQueue = [];
  assert.deepEqual(route(state, swap), ['hold', 'hard_drop']);
  state.canHold = false;
  assert.equal(route(state, swap), null);
  assert.equal(route(state, { ...swap, type: 'T', hold: false }), null);
});

test('requires a playable, collision-free active piece', () => {
  const state = spawn('I');
  const target = { ...swap, hold: false };
  state.canManipulatePiece = false;
  assert.equal(route(state, target), null);
  state.canManipulatePiece = true;
  state.gameOver = true;
  assert.equal(route(state, target), null);
  state.gameOver = false;
  state.board[20][4] = 1;
  assert.equal(route(state, target), null);
  state.currentTetromino = null;
  assert.equal(route(state, target), null);
});

test('a spin must end with a successful rotation at rest, even when a direct drop fits', () => {
  const state = spawn('T');
  const target = { type: 'T', x: 4, y: 39, rotation: 0, hold: false, spin: false };
  assert.deepEqual(route(state, target), ['hard_drop']);
  assert.equal(route(state, { ...target, spin: true }), null);
  assert.equal(route(spawn('O'), { ...target, type: 'O', y: 38, spin: true }), null);
});

test('the game’s T-spin triple uses a real kick and a zero-distance hard drop', () => {
  const state = spawn('T');
  for (let y = 30; y < 40; y++) state.board[y].fill(1, 0, 6);
  state.board[35][6] = 1;
  state.board[37].fill(1, 7);
  state.board[38].fill(1, 8);
  state.board[39].fill(1, 7);
  const target = { type: 'T', x: 6, y: 38, rotation: 1, hold: false, spin: true };
  const physics = beforeDrop(state, route(state, target));
  assert.equal(state.lastAction, 'rotate');
  assert.equal(state.isPieceLanded, true);
  assert.deepEqual(state.lastKickOffset, { x: -1, y: -2 });
  const { x, y, rotation } = state.currentTetromino;
  assert.deepEqual([x, y, rotation], [6, 38, 1]);
  assert.equal(physics.performHardDrop().clearedLines, 3);
});

test('can revisit a grounded pose with a rotation as the last command', () => {
  const state = spawn('T');
  const physics = new Physics(state);
  physics.rotate('180');
  physics.moveToBottom();
  state.board[37][3] = state.board[39][3] = state.board[39][5] = 1;
  const target = { type: 'T', x: 4, y: 38, rotation: 2, hold: false, spin: true };
  beforeDrop(state, route(state, target));
  assert.equal(state.lastAction, 'rotate');
  assert.equal(state.isPieceLanded, true);
  const { x, y, rotation } = state.currentTetromino;
  assert.deepEqual([x, y, rotation], [4, 38, 2]);
});

test('search starts at the live pose and cannot cross an obstruction or a sealed roof', () => {
  const state = spawn('O');
  const target = { type: 'O', x: 0, y: 38, rotation: 0, hold: false, spin: false };
  state.board[37][0] = state.board[37][1] = state.board[38][2] = 1;
  assert.equal(route(state, target), null);
  state.resetBoard();
  const physics = new Physics(state);
  physics.moveAllTheWayRight();
  physics.moveToBottom();
  state.board[38][7] = 1;
  assert.equal(route(state, target), null);
  state.board[38][7] = null;
  assert.deepEqual(route(state, target), ['move_to_left', 'hard_drop']);
});

test('rejects malformed, floating, overlapping and off-board targets', () => {
  const state = spawn('I');
  const target = { ...swap, hold: false };
  for (const change of [
    { type: 'unknown' },
    { x: 14, y: 38 }, // Would alias the valid cells in row 39.
    { x: 4.5 },
    { y: NaN },
    { y: 40 },
    { y: 38 },
    { rotation: '0' },
    { rotation: { toString: null } },
    { rotation: 4 },
    { hold: 0 },
    { spin: 'false' },
  ]) {
    assert.equal(route(state, { ...target, ...change }), null);
  }
  assert.equal(route(state, null), null);
  state.board[39][4] = 1;
  assert.equal(route(state, target), null);
});

test('a one-tap landing ends the search before unrelated rotations', t => {
  const state = spawn('T');
  const turns = t.mock.method(Physics.prototype, 'rotate');
  const target = { type: 'T', x: 3, y: 39, rotation: 0, hold: false, spin: false };
  assert.deepEqual(route(state, target), ['move_left', 'hard_drop']);
  assert.equal(turns.mock.callCount(), 0);
});

test('a wall route does not scan the drop under a tap that never gets expanded', t => {
  const state = spawn('T');
  const checks = t.mock.method(Physics.prototype, 'checkCollision');
  const target = { type: 'T', x: 1, y: 39, rotation: 0, hold: false, spin: false };
  assert.deepEqual(route(state, target), ['move_to_left', 'hard_drop']);
  assert.ok(!checks.mock.calls.some(({ arguments: [x, y] }) => x === 3 && y === 39));
});

test('opposite I, S and Z rotations keep the shortest route across shifted pivots', () => {
  for (const type of ['I', 'S', 'Z']) {
    const state = spawn(type);
    const target = { type, x: 4, y: 38, rotation: 2, hold: false, spin: false };
    assert.deepEqual(route(state, target), ['hard_drop']);
    const vertical = { ...target, x: 5, y: type === 'I' ? 37 : 38, rotation: 3 };
    assert.deepEqual(route(state, vertical), ['rotate', 'hard_drop']);
  }
});

test('a vertical I stops at the first occupied row above a sealed pocket', () => {
  const state = spawn('I');
  state.board[25].fill(1);
  state.board[26].fill(1);
  const target = { type: 'I', x: 4, y: 22, rotation: 1, hold: false, spin: false };
  assert.deepEqual(route(state, target), ['rotate', 'hard_drop']);
  assert.equal(route(state, { ...target, y: 37 }), null);
});
