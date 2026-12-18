'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Match } = require('../src/modules/logic/Match.ts');
const { GameState } = require('../src/modules/state/GameState.ts');

test('an analysis checkpoint never deals and then discards a fresh opening', (t) => {
  const match = new Match('climb', 1283046);
  const reset = t.mock.method(GameState.prototype, 'reset');
  const copy = match.checkpoint();
  assert.equal(reset.mock.callCount(), 0);
  assert.equal(copy.fingerprint(), match.fingerprint());
});

test('checkpoint forks isolate mutable inputs, movement history, technique and field state', () => {
  for (const mode of ['climb', 'battle', 'rush', 'blind', 'dig', 'rescue']) {
    const parent = new Match(mode, mode === 'rescue' ? 1 : 1283046);
    parent.time = 500;
    if (mode !== 'rescue') {
      assert.equal(parent.act(0, 'hold', 'player'), 'moved');
      assert.equal(parent.act(0, 'hard_drop', 'player'), 'locked');
    }
    const before = parent.export();
    const history = parent.actions.slice();
    const fork = parent.checkpoint(history);
    assert.equal(fork.export(), before);
    assert.deepEqual(fork.highlights, parent.highlights);
    assert.equal(fork.rounds.length, parent.rounds.length);
    assert.equal(fork instanceof Match, true);
    for (let i = 0; i < parent.rounds.length; i++) {
      const a = parent.rounds[i];
      const b = fork.rounds[i];
      assert.deepEqual(a, b);
      assert.ok(b.state instanceof GameState);
      assert.notEqual(a, b);
      assert.notEqual(a.physics, b.physics);
      assert.notEqual(a.state, b.state);
      assert.notEqual(a.pressure, b.pressure);
      assert.notEqual(a.state.board[39], b.state.board[39]);
      assert.notEqual(a.state.nextTetrominoQueue[0], b.state.nextTetrominoQueue[0]);
      assert.notEqual(a.state.currentTetromino.shape[0], b.state.currentTetromino.shape[0]);
      if (a.state.heldTetromino) assert.notEqual(a.state.heldTetromino, b.state.heldTetromino);
      if (a.last) assert.notEqual(a.last.lock.cells[0], b.last.lock.cells[0]);
      b.state.garbage[36] ^= 1;
      b.state.currentTetromino.shape[0][0] ^= 1;
      b.technique.twists.byPiece.L++;
      assert.notEqual(a.technique.twists.byPiece.L, b.technique.twists.byPiece.L);
    }
    assert.equal(parent.export(), before);
  }
});
