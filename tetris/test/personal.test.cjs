'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Book, matchesFinish } = require('../src/modules/state/Records.ts');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { GhostRace } = require('../src/modules/logic/GhostRace.ts');
const dig = require('./fixtures/dig.cjs');

function memory() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}
function out(seed = 2, mode = 'burst', source = 'player') {
  const game = new Match(mode, seed);
  while (!game.ended) {
    game.time += 40;
    game.act(0, seed === 29 && game.lockCount === 11 ? 'hold' : 'hard_drop', source);
    assert.ok(game.actions.length < 100);
  }
  return game;
}
function timed(step) {
  const match = new Match('dig', 42);
  for (const [, , , cmd] of dig().actions) {
    match.time += step;
    assert.notEqual(match.act(0, cmd, 'player'), 'stale');
  }
  return match;
}

test('the fastest solo finish keeps its recording after it leaves Recent runs', () => {
  const store = memory(),
    book = new Book(store);
  const real = timed(40);
  book.keep(timed(60), false);
  book.keep(real, false);
  book.keep(timed(10), true);
  book.keep(timed(70), false);
  book.keep(dig(8), false);
  const read = new Book(store);
  assert.ok(!read.recent.some((r) => r.data === real.export()));
  const [best] = read.ghosts();
  assert.equal(best.data, real.export());
  assert.equal(best.target, real.time);
  assert.equal(best.temporary, false);
  assert.ok(matchesFinish(Replay.read(best.data), best));
  assert.equal(read.best('dig'), real.time);
});

test('each survival mode follows the ending turn, including a last hold without a lock', () => {
  const store = memory();
  const modes = ['burst', 'blind', 'climb', 'flood', 'torrent', 'pulse', 'surge'];
  const book = new Book(store);
  for (const mode of modes) book.keep(out(mode === 'burst' ? 29 : 2, mode), false);
  const saved = new Book(store).ghosts();
  assert.equal(saved.length, modes.length);
  for (const entry of saved) {
    const film = Replay.read(entry.data);
    assert.ok(matchesFinish(film, entry));
    assert.equal(new GhostRace(film, 1).target, entry.target);
    if (entry.mode === 'burst') {
      assert.equal(entry.locks, 11);
      assert.equal(entry.target, 12);
    }
  }
});

test('a stale tab merges the better finish and a practice win cannot erase it', () => {
  const store = memory(),
    first = new Book(store),
    other = new Book(store);
  first.keep(out(2), false);
  other.keep(out(29), false);
  first.keep(out(2), false);
  first.keep(timed(20), false);
  other.keep(timed(80), false);
  other.keep(timed(10), true);
  assert.deepEqual(
    new Book(store)
      .ghosts()
      .map((e) => [e.mode, e.target])
      .sort(),
    [
      ['burst', 12],
      ['dig', timed(20).time],
    ],
  );
  assert.equal(first.ghosts().find((e) => e.mode === 'burst').seed, 29);
});

test('unfinished games, practice and assisted play never offer a personal ghost', () => {
  const store = memory();
  const game = new Match('surge', 13);
  game.act(0, 'hard_drop', 'player');
  const book = new Book(store);
  for (const [m, assisted] of [
    [game, false],
    [out(2), true],
    [dig(9), false],
    [out(2, 'blind', 'engine'), false],
    [out(25, 'zen'), false],
  ])
    book.keep(m, assisted);
  assert.deepEqual(book.ghosts(), []);
  assert.deepEqual(new Book(store).ghosts(), []);
});

test('a full store still saves history and retries the extra ghost without evicting an older one', () => {
  let full = false;
  const mem = memory();
  const store = {
    ...mem,
    setItem(k, v) {
      if (full && JSON.parse(v).finishes?.length > 1) throw Error('quota');
      mem.setItem(k, v);
    },
  };
  const b = new Book(store);
  b.keep(out(2), false);
  full = true;
  assert.ok(b.keep(timed(40), false));
  const disk = new Book(store);
  assert.equal(disk.best('dig'), timed(40).time);
  assert.equal(disk.recent[0].mode, 'dig');
  assert.deepEqual(
    disk.ghosts().map((e) => e.mode),
    ['burst'],
  );
  assert.equal(b.ghosts().find((e) => e.mode === 'dig').temporary, true);
  full = false;
  disk.keep(out(29), false);
  b.retry();
  const read = new Book(store);
  assert.equal(read.ghosts().length, 2);
  assert.equal(read.ghosts().find((e) => e.mode === 'burst').target, 12);
});

test('verify identity, target and solo status on the full replay before a race', () => {
  const b = new Book(memory());
  b.keep(out(2), false);
  const [entry] = b.ghosts();
  const f = Replay.read(entry.data);
  assert.equal(matchesFinish(f, entry), true);
  for (const patch of [
    { locks: 1 },
    { mode: 'blind' },
    { seed: 17 },
    { target: 1 },
    { assisted: true },
    { partial: true },
  ])
    assert.equal(matchesFinish(f, { ...entry, ...patch }), false);
  assert.equal(matchesFinish(Replay.read(out(2, 'burst', 'engine').export()), entry), false);
  const other = new Match('burst', 2);
  other.act(0, 'hard_drop', 'player');
  assert.equal(
    matchesFinish(Replay.read(other.export()), { ...entry, locks: 1, target: 1 }),
    false,
  );
});

test('only compact, complete manual finishes can use space beyond Recent runs', () => {
  const store = memory();
  const row = out(2);
  const saved = {
    mode: 'burst',
    seed: row.seed,
    assisted: false,
    data: row.export(),
    locks: row.lockCount,
    target: 7,
  };
  for (const candidate of [
    null,
    {},
    { ...saved, target: -1 },
    { ...saved, target: 8.75 },
    { ...saved, assisted: true },
    { ...saved, partial: true },
    { ...saved, mode: 'zen' },
    { ...saved, data: ' '.repeat(40001) },
  ]) {
    store.setItem('zspin.runs.v2', JSON.stringify({ finishes: [candidate] }));
    assert.deepEqual(new Book(store).ghosts(), []);
  }
  const b = new Book(store);
  const game = new Match('dig', 42);
  for (let i = 0; i < 8000; i++) {
    game.time++;
    game.act(0, i % 2 ? 'move_left' : 'move_right', 'player');
  }
  for (const [, , , cmd] of dig().actions) {
    game.time += 40;
    game.act(0, cmd, 'player');
  }
  assert.equal(game.rounds[0].status, 'cleared');
  assert.ok(game.export().length > 40000);
  b.keep(game, false);
  const [finish] = new Book(store).ghosts();
  assert.ok(finish.data.length <= 40000);
  assert.equal(Replay.read(finish.data).seek(game.actions.length).export(), game.export());
});
