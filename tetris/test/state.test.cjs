const test = require('node:test');
const assert = require('node:assert/strict');
const { GameState } = require('../src/modules/state/GameState.ts');
const { TETROMINO_KEYS } = require('../src/constants.ts');

const stream = (s, n) => Array.from({ length: n }, () => s.getNextFromBag()).join('');

test('seed 42 preserves the study’s piece and garbage streams independently', () => {
  const game = new GameState(42);
  const first = stream(game, 3);
  game.addCheeseLines(10);
  assert.deepEqual(game.board.slice(-10).map(row => row.indexOf(null)), [0,1,1,5,5,7,2,8,5,6]);
  assert.equal(first + stream(game, 25), 'SZIOJLTZLJOSTIZLSOITJTLISZOJ');
  game.reset(42);
  assert.equal(stream(game, 28), 'SZIOJLTZLJOSTIZLSOITJTLISZOJ');
  game.reset(0);
  assert.equal(stream(game, 28), 'OJSTZILLZOTSJIIJSLTZOSZLITOJ');
});

test('bag knowledge follows public draws, including a second draw for empty hold', () => {
  const s = new GameState(42);
  s.fillNextQueue();
  assert.equal(s.getNextTetromino().typeKey, 'S');
  const bit = key => 1 << TETROMINO_KEYS.indexOf(key);
  assert.equal(s.bagMask(0), 127 ^ bit('S'));
  assert.equal(s.bagMask(1), 127 ^ bit('S') ^ bit('Z'));
  assert.equal(s.bagMask(5), bit('T'));
  assert.equal(s.getNextTetromino().typeKey, 'Z');
  assert.equal(s.bagMask(5), 127);
  s.getNextTetromino();
  assert.equal(s.bagMask(5), 127 ^ bit('Z'));
  // A custom puzzle may start halfway through a bag.
  s.setCurrentBag(['I', 'T']);
  assert.equal(s.bagMask(5), null);
});

test('garbage follows the original cleared rows even when their colors match puzzle cells', () => {
  const s = new GameState(42);
  s.board[39][3] = 0x808080;
  s.addCheeseLines(3);
  assert.deepEqual([...s.garbage.slice(-4)], [0, 1022, 1021, 1021]);
  assert.equal(s.clearGarbage([36,38]), 1);
  assert.deepEqual([...s.garbage.slice(-3)], [0, 1022, 1021]);
  s.resetBoard();
  assert.ok(s.garbage.every(v => !v));
});

test('a rise that lifts blocks above the visible area ends the turn', () => {
  const s = new GameState(1);
  s.board[21][0] = 1;
  assert.equal(s.addCheeseLines(1), false);
  assert.equal(s.addCheeseLines(1), true);
  assert.equal(s.board[19][0], 1);
  assert.throws(() => s.addCheeseLines(-1), RangeError);
  assert.throws(() => s.addCheeseLines(21), RangeError);
  assert.throws(() => s.addCheeseLines(0.1), RangeError);
});

test('reset removes a previous turn’s spin, lock and pressure evidence', () => {
  const s = new GameState(1);
  s.lastAction = 'rotate';
  s.lastKickOffset = {x:1,y:-1};
  s.isPieceLanded = true;
  s.lockResetsCount = 14;
  s.addCheeseLines(2);
  s.reset(2);
  assert.equal(s.lastAction, 'none');
  assert.equal(s.lastKickOffset, null);
  assert.equal(s.lockResetsCount, 0);
  assert.equal(s.isPieceLanded, false);
  assert.ok(s.garbage.every(v => !v));
});
