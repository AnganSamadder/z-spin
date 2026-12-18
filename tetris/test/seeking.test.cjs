const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { Playback } = require('../src/modules/logic/Playback.ts');

// Deliberately put a pending duel exchange, a hold, or a grounded piece on a seek boundary.
function recording(mode, seed = 42) {
  const game = new Match(mode, seed);
  const act = (side, command) => {
    game.time += 8;
    assert.notEqual(game.act(side, command, side ? 'engine' : 'player'), 'stale');
  };
  for (let turn = 1; turn <= 8 && !game.ended; turn++) {
    while (game.actions.length < turn * 1024 - 1) {
      act(0, game.rounds[0].state.currentTetromino.x === 4 ? 'move_left' : 'move_right');
    }
    if (turn % 3 === 1) act(0, 'hold');
    if (turn % 3 === 2) act(0, 'soft_drop');
    act(0, 'hard_drop');
    if (mode === 'battle') act(1, 'hard_drop');
  }
  game.time += 125;
  return game.export();
}

test('seeking in either direction preserves RNG streams, locks, live poses and both duel boards', () => {
  for (const mode of ['burst', 'battle', 'blind', 'zen']) {
    const data = recording(mode);
    const film = Replay.read(data);
    const review = new Playback(film);
    const cuts = [film.length, 3072, 2048, 2049, 1024, 1023, 3071, 0, film.length - 1];
    for (const index of cuts) {
      const linear = new Match(mode, 42);
      film.advance(linear, index);
      review.seek(index);
      assert.deepEqual(review.position, linear, mode + ' at input ' + index);
      const branch = film.seek(index);
      for (let step = 0; step < 10 && !linear.ended; step++) {
        for (const side of [0, 1]) {
          if (!linear.canAct(side)) continue;
          for (const move of ['hold', step % 2 ? 'move_left' : 'move_right', 'hard_drop']) {
            assert.equal(branch.act(side, move, 'player'), linear.act(side, move, 'player'));
          }
        }
      }
      assert.deepEqual(branch, linear);
      assert.equal(film.seek(film.length).export(), data);
    }
    const damaged = JSON.parse(data);
    damaged.actions.find((a, i) => i > 2048 && a.length === 5)[4] ^= 1;
    assert.throws(() => Replay.read(JSON.stringify(damaged)), /diverged at input/);
  }
});

test('sequential playback and a seek share immutable verified rows but own their cursors', () => {
  const input = recording('zen', 440201);
  const film = Replay.read(input);
  const linear = film.seek(0);
  for (let i = 1; i < film.length; i += 127) film.advance(linear, i);
  film.advance(linear, film.length);
  const jumped = film.seek(film.length);
  assert.notEqual(linear.actions, jumped.actions);
  assert.ok(linear.actions.every((row, index) => row === jumped.actions[index]),
    'linear playback retained another copy of verified inputs');
  assert.equal(Reflect.set(linear.actions.at(-1), 3, 'hold'), false);
  linear.actions.pop();
  assert.equal(jumped.export(), input);
  assert.equal(film.seek(film.length).export(), input);
});

test('one backward step near the end does not execute most of the recording again', t => {
  const film = Replay.read(recording('zen'));
  const review = new Playback(film);
  review.seek(film.length);
  const calls = t.mock.method(Match.prototype, 'act');
  review.step(-1);
  assert.equal(review.cursor, film.locks.at(-2));
  const count = calls.mock.callCount();
  t.diagnostic('Rules calls for one rewind = ' + count + ' at ' + film.length + ' inputs');
  assert.ok(count < film.length / 2, 'rewind executed ' + count + ' of ' + film.length + ' inputs');
});

test('resuming a timed replay at a shared timestamp still applies later inputs', () => {
  const game = new Match('zen', 1);
  game.time = 100;
  game.act(0, 'hard_drop', 'player');
  game.act(0, 'move_left', 'player');
  const review = new Playback(Replay.read(game.export()));
  review.step(1);
  review.toggle();
  assert.equal(review.cursor, 1);
  review.update(16);
  assert.equal(review.position.export(), game.export());
});

test('Retries after a storage quota error retain this tab’s newer in-memory best and runs', () => {
  const { Book } = require('../src/modules/state/Records.ts');
  let stored;
  let full = false;
  const book = new Book({
    getItem: () => stored ?? null,
    setItem: (_, value) => {
      if (full) throw Error('quota');
      stored = value;
    },
  });
  const keep = (seed, locks) => {
    const game = new Match('burst', seed);
    while (locks--) game.act(0, 'hard_drop', 'player');
    return book.keep(game, false);
  };
  assert.ok(keep(1, 1));
  full = true;
  assert.equal(keep(2, 4), false);
  assert.equal(keep(3, 2), false);
  assert.equal(book.best('burst'), 4);
  assert.deepEqual(book.recent.map(r => r.seed), [3, 2, 1]);
  full = false;
  assert.ok(keep(4, 3));
  assert.equal(JSON.parse(stored).scores.burst, 4);
  assert.deepEqual(JSON.parse(stored).recent.map(r => r.seed), [4, 3, 2]);
});

test('a large import verifies incrementally and only exposes a fully checked recording', () => {
  const data = recording('burst');
  const reader = Replay.verify(data);
  let chunks = 0;
  for (;;) {
    const result = reader.next();
    if (result.done) {
      assert.equal(result.value.seek(result.value.length).export(), data);
      break;
    }
    assert.equal(result.value, undefined);
    chunks++;
  }
  assert.ok(chunks >= 8);
  const broken = JSON.parse(data);
  broken.digest ^= 1;
  const mismatch = Replay.verify(JSON.stringify(broken));
  assert.equal(mismatch.next().done, false);
  assert.throws(() => Array.from(mismatch), /diverged at finish/);
  const film = Replay.read(data);
  const branch = film.seek(film.length - 2);
  assert.equal(Reflect.set(branch.actions[0], 3, 'hold'), false);
  branch.actions.pop();
  assert.equal(film.seek(film.length).export(), data);
});

test('local review and repeated Board lab undo reuse verified positions after takeover', t => {
  const layout = { rows: Array(20).fill(0), garbage: 0, queue: 'IZSTJ', hold: null, task: 'free' };
  const game = new Match('lab', 440101, Infinity, layout);
  const play = (target, command) => {
    target.time += 7.5;
    assert.notEqual(target.act(0, command, 'player'), 'stale');
  };
  const moves = (target, count) => {
    for (let i = 0; i < count; i++) play(target, i % 2 ? 'move_right' : 'move_left');
  };
  moves(game, 12286);
  play(game, 'hard_drop');
  play(game, 'hard_drop');
  game.time += 125;
  const original = game.export();
  const file = Replay.read(original);
  let fork = file.seek(file.length);
  moves(fork, 2048);
  play(fork, 'hard_drop');
  play(fork, 'hard_drop');
  const expected = Replay.read(fork.export());
  const before = expected.seek(expected.locks[2]).export();
  const calls = t.mock.method(Match.prototype, 'act');
  const film = Replay.capture(fork);
  fork = film.seek(film.locks.at(-2));
  assert.equal(fork.export(), before);
  play(fork, 'hold');
  const next = Replay.capture(fork);
  assert.equal(next.seek(next.locks.at(-1)).export(), before);
  const cost = calls.mock.callCount();
  t.diagnostic('Rules calls for two local reviews + two undo seeks: ' + cost);
  assert.ok(cost < 2048, 'replayed ' + cost + ' old inputs');
  assert.equal(film.seek(film.length).export(), expected.seek(expected.length).export());
  assert.equal(file.seek(file.length).export(), original);
});

test('live review preserves rounded action times, trailing idle time and independent branches', () => {
  for (const mode of ['zen', 'rush', 'battle']) {
    const match = new Match(mode, 440102);
    match.time = 0.65;
    for (let i = 0; i < 2048; i++) {
      match.time += 2.375;
      const command = (i + 1) % 1024 ? i % 2 ? 'move_right' : 'move_left' : 'hard_drop';
      const side = mode === 'battle' && i >= 1024 ? 1 : 0;
      assert.notEqual(match.act(side, command, 'player'), 'stale');
    }
    match.time += 125;
    const raw = match.export();
    const local = Replay.capture(match);
    const loaded = Replay.read(raw);
    match.act(0, 'hard_drop', 'player');
    for (const i of [1023, 1024, 1025, 2047, 2048]) {
      assert.equal(local.seek(i).export(), loaded.seek(i).export(), mode + ' at input ' + i);
    }
    const branch = loaded.seek(loaded.length);
    branch.act(0, 'hard_drop', 'player');
    const resumed = Replay.capture(branch);
    assert.equal(resumed.seek(2048).time, 4865);
    assert.equal(resumed.seek(2049).export(), branch.export());
    assert.equal(local.seek(local.length).export(), raw);
  }
});
