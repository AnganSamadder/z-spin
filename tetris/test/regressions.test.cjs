'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Round,
  reconcile,
  route,
  observe,
  solve,
  strength,
  FAST,
  prove,
  execute,
  wasm,
  Player,
} = require('./oracle/imports.cjs');
const { enumerate, path } = require('./oracle/reference.cjs');
function play(g, commands) {
  for (const cmd of commands) assert.ok(g.apply(cmd), cmd);
}
function finish(g, p) {
  assert.ok(p, 'no proof');
  for (const i of p.commands.keys())
    assert.equal(execute(g, p, i), i === p.commands.length - 1 ? 'locked' : 'moved');
  return g.last;
}
function decision(g, n = 5, style = 'Survival', opts = FAST) {
  const o = observe(g, n);
  return prove(g, o, solve(wasm, o, style, opts));
}
// The same two-row packets are due on turns 7 and 15 in both versions.
// In battle the other player earns each with a real T-spin single.
const opponent = [
  'hold move_to_right hard_drop',
  'move_to_left hard_drop',
  'move_left hard_drop',
  'move_to_right hard_drop',
  'hold rotate_ccw hard_drop',
  'move_right rotate soft_drop rotate_ccw hard_drop',
  'hold move_left move_left hard_drop',
  'hold rotate move_to_left hard_drop',
  'move_to_right move_left hard_drop',
  'move_right move_right hard_drop',
  'move_to_left rotate hard_drop',
  'move_to_right rotate hard_drop',
  'rotate_ccw hard_drop',
  'hold move_right move_right soft_drop rotate hard_drop',
];
function pressurePosition(mode) {
  const g = new Round(mode, 6120);
  const b = mode === 'battle' ? new Round('battle', 6120, 6120 ^ 0x530b2173) : null;
  for (let turn = 1; turn <= 14; turn++) {
    if ([1, 4, 7].includes(turn)) play(g, ['move_to_left']);
    if ([3, 6].includes(turn)) play(g, ['move_to_right']);
    play(g, ['hard_drop']);
    if (b) {
      play(b, opponent[turn - 1].split(' '));
      assert.equal(b.last.sent, turn === 6 || turn === 14 ? 2 : 0);
      assert.equal(g.last.sent, 0);
      reconcile(g, b);
    }
  }
  if (b) {
    assert.equal(g.stats.received, 4);
    assert.equal(g.incoming, 2);
  } else assert.deepEqual(g.warning, { in: 1, rows: 2 });
  return g;
}
for (const mode of ['burst', 'battle'])
  test(mode + ' keeps the second spawn legal after a two-row rise', () => {
    const good = pressurePosition(mode);
    play(good, ['rotate_ccw', 'move_to_right', 'hard_drop']);
    assert.equal(good.last.rise, 2);
    play(good, ['move_right', 'move_right', 'rotate', 'soft_drop', 'rotate', 'hard_drop']);
    assert.deepEqual(good.last.lock.clearedRows, [31]);
    assert.equal(good.status, 'playing');
    assert.equal(good.state.currentTetromino.typeKey, 'I');

    const g = pressurePosition(mode);
    const p = decision(g, 5, 'Survival', strength('Survival', 'strong'));
    finish(g, p);
    assert.equal(g.last.rise, 2);
    const o = observe(g, 5);
    const all = enumerate(o);
    const distinctVisible = new Set(all.filter((x) => !x.hidden).map((x) => x.squares.join())).size;
    assert.ok(
      all.some((x) => x.guaranteed),
      p.commands.join(',') + ' leaves ' + distinctVisible + ' visible placements, all losing',
    );
  });
test('a fast T candidate agrees with spin credit, including cancellation', () => {
  const g = new Round('battle', 1);
  const s = g.state;
  s.board[37][1] = s.board[38][1] = 1;
  s.board[39].fill(1);
  s.board[39][2] = null;
  s.garbage[39] = 1019;
  g.incoming = 2;
  const o = observe(g, 0);
  const a = solve(wasm, o, 'Tempo', FAST);
  const p = prove(g, o, a);
  assert.ok(p);
  const check = path(o, p.commands);
  const turn = finish(g, p);
  assert.equal(turn.lock.spin, check.spin);
  assert.equal(turn.canceled, check.attack);
  assert.equal(
    p.target.spin,
    turn.lock.spin,
    'planner spin disagrees with the actual credited lock',
  );
});
test('a delayed response for another public queue is powerless before the first command', () => {
  const old = new Round('zen', 1);
  const input = observe(old, 1);
  assert.deepEqual([...input.queue], [2, 1]);
  const a = solve(wasm, input, 'Survival', FAST);
  const g = new Round('zen', 15);
  assert.deepEqual([...observe(g, 1).queue], [2, 3]);
  const p = prove(g, input, a);
  if (p) assert.equal(execute(g, p, 0), 'stale');
  assert.equal(g.revision, 0);
});
test('a visible preview replacement after proof cannot spend a hold', () => {
  const g = new Round('zen', 1);
  const p = decision(g);
  assert.equal(p.commands[0], 'hold');
  g.state.nextTetrominoQueue[0] = { typeKey: 'S' };
  const outcome = execute(g, p, 0);
  assert.deepEqual([outcome, g.revision, g.state.heldTetromino], ['stale', 0, null]);
});
test('a guard cannot bless a stale observation after intervening player commands restore the pose', () => {
  const g = new Round('zen', 1);
  const input = observe(g, 0);
  const a = solve(wasm, input, 'Survival', FAST);
  play(g, ['move_left', 'move_right']);
  const p = prove(g, input, a);
  if (p) assert.equal(execute(g, p, 0), 'stale');
  assert.equal(g.revision, 2);
});
test('a proof with zero previews does not report a fictitious loss on an empty board', () => {
  const g = new Round('zen', 1);
  const p = decision(g, 0);
  finish(g, p);
  assert.equal(g.status, 'playing');
  assert.notEqual(p.result.status, 'blocked');
});
test('the proof does not attribute a later lock to turn one', () => {
  const g = new Round('zen', 42);
  play(g, ['hard_drop']);
  const p = decision(g, 5);
  const turn = finish(g, p);
  assert.equal(p.result.index, turn.index);
});
test('a grounded T in a one-way kick slot can bank the existing double without rotating away', () => {
  function prepare() {
    const g = new Round('zen', 1);
    const rows = [64, 0, 959, 831, 32, 64];
    rows.forEach((mask, i) => {
      for (let x = 0; x < 10; x++) if (mask & (1 << x)) g.state.board[34 + i][x] = 1;
    });
    play(g, ['soft_drop', 'move_right', 'rotate_180', 'rotate_ccw']);
    return g;
  }
  const control = prepare();
  play(control, ['hard_drop']);
  assert.deepEqual(control.last.lock.clearedRows, [36, 37]);
  assert.ok(control.last.lock.spin);
  for (const n of [5, 0]) {
    const g = prepare();
    const p = decision(g, n, 'Spin', strength('Spin', 'strong'));
    assert.ok(p, 'lost the existing T-spin double with ' + n + ' previews');
    assert.deepEqual(p.commands, ['hard_drop']);
    assert.deepEqual(finish(g, p).lock, control.last.lock);
  }
});
test('the study cap stops the last rise, while live duels finish the exchange', () => {
  // Recreate the last right-side input of the original seed 46 duel.
  // Do not require the new engine to make the same first 47 decisions.
  for (const limit of [48, 49, Infinity]) {
    const { round: g } = new Player('Balanced',{mode:'battle',seed:46,limit},true);
    const rows = [520,543,1019,767,767,959,1019,511,959,1015,991,1021,1022,1022,1022,1021];
    rows.forEach((mask,i)=>{
      for(let x=0;x<10;x++)if(mask & (1<<x))g.state.board[24+i][x]=1;
      if(i>=2)g.state.garbage[24+i]=mask;
    });
    g.state.nextTetrominoQueue=[{typeKey:'J'},{typeKey:'I'}];
    g.physics.spawnNewTetromino();
    g.state.heldTetromino={typeKey:'Z'};
    g.incoming=4;
    g.state.totalPiecesPlaced=47;
    play(g,['hard_drop']);
    assert.equal(g.last.headroom,2);
    assert.equal(g.last.rise,limit===48?0:4);
    assert.equal(g.status,limit===48?'playing':'overflow');
    assert.equal(g.incoming+g.last.rise,4);
  }
});
test('a claimed live route cannot pass proof when the known wave blocks the known spawn', () => {
  const g = new Round('rescue', 160048);
  const o = observe(g, 5);
  assert.deepEqual(o.warning, { in: 1, rows: 7 });
  const a = solve(wasm, o, 'Survival', FAST);
  assert.ok(a.depth > 0);
  const original = { type: 'S', hold: true, x: 5, y: 28, rotation: 1, lines: 0, spin: false };
  const losing = prove(g, o, { ...a, candidates: [original] });
  const control = new Round('rescue', 160048);
  play(control, ['hold', 'move_right', 'rotate', 'hard_drop']);
  assert.equal(control.status, 'blocked');
  assert.ok(!losing, 'proof accepts the old losing move even though the T spawn is known');
});

// Control for both search regressions. Replay all distinct lock footprints and
// vary every as-yet-unrevealed hole pair. Neither verdict depends on the RNG.
for (const mode of ['burst', 'battle'])
  test(mode + ' seed 6120 has no escape after the v1 decision', () => {
    function replay() {
      const g = pressurePosition(mode);
      play(
        g,
        mode === 'burst'
          ? ['move_right', 'move_right', 'rotate', 'soft_drop', 'rotate_180', 'hard_drop']
          // Reach the v1 losing J footprint under the corrected 2 -> L kicks.
          : ['move_to_left', 'soft_drop', 'rotate_ccw', 'rotate', 'rotate_180', 'rotate', 'move_right', 'hard_drop'],
      );
      if (mode === 'battle') assert.deepEqual(
        g.last.lock.cells.map(({x,y}) => 10*y+x), [283,293,302,303]
      );
      return g;
    }
    const g = replay();
    const input = observe(g, 5);
    play(g, ['hold']);
    assert.equal(g.status, 'blocked');
    const locks = new Map(enumerate(input).map((t) => [t.squares.join(), t]));
    const endings = { blocked: 0, hidden: 0 };
    for (const [key, t] of locks) {
      const h = replay();
      play(h, route(h.state, { ...t.p, hold: false, spin: false }));
      assert.equal(h.last.lock.cells.map(({ x, y }) => 10 * y + x).join(), key);
      assert.equal(h.status, t.hidden ? 'hidden' : 'blocked');
      endings[h.status]++;
    }
    assert.deepEqual(endings, { blocked: 16, hidden: 8 });
    for (let a = 0; a < 10; a++)
      for (let b = 0; b < 10; b++) {
        input.rows[38] = 1023 ^ (1 << a);
        input.rows[39] = 1023 ^ (1 << b);
        assert.ok(enumerate(input).every((t) => t.lives === ''));
      }
  });
