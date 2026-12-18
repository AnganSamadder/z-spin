const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { COMPACT_LIMIT, compact, fittingCount, pack, unpack } = require('../src/modules/logic/Compact.ts');
const { Playback } = require('../src/modules/logic/Playback.ts');

const duel = {
  game: 'z-spin', version: 3, mode: 'battle', seed: 445111, duelCap: 2, duration: 1000500,
  actions: { count: 7, packed: 'OQAAAboJHcCLckwAir4B/dSYW4r4gj2cXYIYNAE=', checksum: 3434395376 }, digest: 316368398,
};

test('compact Duel keeps the waiting seat, both digests, timestamps and input sources', () => {
  const film = Replay.read(JSON.stringify(duel));
  assert.deepEqual(film.locks, [5]);
  const end = film.seek(film.length);
  assert.deepEqual(end.actions, [
    [0, 1, 'engine', 'hold'], [1, 0, 'player', 'move_left'],
    [10, 1, 'engine', 'hard_drop', 1921761309], [10, 0, 'clock', 'gravity'],
    [200, 0, 'player', 'hard_drop', 1536742653], [1000000, 0, 'player', 'hard_drop', 411196828],
    [1000001, 1, 'engine', 'rotate'],
  ]);
  assert.equal(end.time, duel.duration);
  assert.ok(end.actions.every(Object.isFrozen));
  assert.equal(end.canAct(0), false);
  assert.equal(end.act(1, 'hard_drop', 'engine'), 'locked');
  assert.equal(end.winner, 'draw');
  assert.equal(film.seek(film.length).ended, false);
  const small = end.recording();
  assert.equal(small.data, end.export());
  assert.equal(JSON.parse(small.data).version, 3);
  assert.equal(Replay.read(small.data).seek(8).winner, 'draw');
});

test('compact input ids, clock, lengths, lock and finish digests are verified', () => {
  const read = actions => Replay.read(JSON.stringify({ ...duel, actions }));
  const { count, packed } = duel.actions;
  assert.throws(() => Replay.read(JSON.stringify({ ...duel, version: 2 })));
  assert.throws(() => read([[0, 1, 'engine', 'hold']]));
  for (const bad of [-1, 0, count - 1, count + 1, 1.5, '7', COMPACT_LIMIT + 1]) {
    assert.throws(() => read({ ...duel.actions, count: bad }));
  }
  for (const bad of [null, {}, '!', packed.slice(0, -4), packed + '\n']) {
    assert.throws(() => read({ ...duel.actions, packed: bad }));
  }
  const mutate = (at, value, recompute = true) => {
    const bytes = Buffer.from(packed, 'base64');
    bytes[at] = value;
    const changed = recompute ? compact(count, bytes.toString('latin1'), duel.mode, duel.duration)
      : { ...duel.actions, packed: bytes.toString('base64') };
    return () => read(changed);
  };
  // These edits do not change the board fingerprint.
  assert.throws(mutate(2, 32, false), /checksum/);
  assert.throws(mutate(3, 5, false), /checksum/);
  assert.throws(() => Replay.read(JSON.stringify({ ...duel, duration: 1000555 })), /checksum/);
  assert.throws(mutate(0, 15), /control/);
  assert.throws(mutate(0, 96), /control/);
  assert.throws(mutate(6, 0), /diverged at input 3/);
  assert.throws(mutate(15, 0), /diverged at input 5/);
  assert.throws(() => Replay.read(JSON.stringify({ ...duel, digest: 0 })), /diverged at finish/);
  const duration = 1000000;
  const actions = compact(count, atob(packed), duel.mode, duration);
  assert.throws(() => Replay.read(JSON.stringify({ ...duel, duration, actions })), /clock/);
});

test('compact deltas preserve safe integers and reject truncation, overlong values and overflow', () => {
  const times = [0, 127, 255, 255, 2 ** 31, 2 ** 48, Number.MAX_SAFE_INTEGER];
  const rows = times.map(at => [at, 0, 'player', 'move_right']);
  const a = pack(rows, 0, 2), b = pack(rows, 2, rows.length);
  assert.equal(a.size + b.size + 1, JSON.stringify(rows).length);
  const max = Number.MAX_SAFE_INTEGER;
  const expand = (bytes, count = 1) => [...unpack(compact(count, bytes, 'burst', max), 'burst', max)];
  assert.deepEqual(expand(a.raw + b.raw, rows.length), rows);
  for (const bytes of [[0, 128], [0, 128, 0], [0, ...Array(7).fill(128), 16], [128, 0, 1, 2, 3]]) {
    assert.throws(() => expand(String.fromCharCode(...bytes)));
  }
});

test('the compact command ids and unsigned digests are stable', () => {
  const commands = ['move_left', 'move_right', 'move_to_left', 'move_to_right', 'rotate', 'rotate_ccw',
    'rotate_180', 'soft_drop', 'move_down', 'hold', 'hard_drop', 'lock', 'gravity', 'soft_step', 'cheese'];
  const raw = String.fromCharCode(...commands.flatMap((_, id) => [id, 0]), 138, 0, 255, 255, 255, 255);
  const rows = commands.map(command => [0, 0, 'player', command]);
  rows.push([0, 0, 'player', 'hard_drop', 0xffffffff]);
  assert.equal(pack(rows, 0, rows.length).raw, raw);
  assert.deepEqual([...unpack(compact(rows.length, raw, 'zen', 0), 'zen', 0)], rows);
});

test('a large simultaneous batch jumps to a checkpoint without skipping Live duel idle time', t => {
  const game = new Match('rush', 445112);
  game.time = 30;
  for (let i = 0; i < 4096; i++) game.act(0, i % 2 ? 'move_right' : 'move_left', 'player');
  game.act(1, 'hard_drop', 'engine');
  game.time = 2000;
  const view = new Playback(Replay.read(game.export()));
  const calls = t.mock.method(Match.prototype, 'act');
  view.toggle();
  view.update(110);
  assert.ok(calls.mock.callCount() < 1024);
  assert.equal(view.cursor, game.actions.length);
  assert.equal(view.position.time, 110);
  assert.equal(view.position.rounds[0].transit.now, 110);
  assert.equal(view.playing, true);
  view.update(1890);
  assert.equal(view.position.export(), game.export());
});

test('compact imports allow four million inputs and can stop in the first batch', () => {
  const count = 4_000_000;
  const actions = compact(count, '\0\0\x01\0'.repeat(count / 2), 'burst', 0);
  const data = JSON.stringify({ game: 'z-spin', version: 3, mode: 'burst', seed: 445125, duration: 0,
    actions, digest: 461153225 });
  const check = Replay.verify(data);
  assert.deepEqual(check.next(), { done: false, value: undefined });
  assert.deepEqual(check.next(), { done: false, value: undefined });
  check.return();
  assert.equal(check.next().done, true);
});

test('long recordings keep clocks, positions and branches across a sealed interval', () => {
  const g = new Match('zen', 41);
  const n = 40 * 1024;
  for (let i = 0; i < n; i++) {
    g.time = 2 ** 42 + Math.floor(i / 2);
    g.act(0, i % 2 ? 'move_right' : 'move_left', i % 2 ? 'player' : 'engine');
  }
  g.act(0, 'hard_drop', 'player');
  g.time += 123;
  const saved = g.recording(1);
  const a = Replay.capture(g);
  const b = Replay.read(saved.data);
  assert.equal(a.firstDifferentPiece(b), null);
  assert.deepEqual(b.locks, [n + 1]);
  assert.equal(b.positionAt(2 ** 42 + 513), 1028);
  assert.deepEqual(b.inputAt(1023), [2 ** 42 + 511, 0, 'player', 'move_right']);
  assert.ok(Object.isFrozen(b.inputAt(1024)));
  assert.equal(b.inputAt(-1), undefined);
  assert.equal(b.inputAt(1.25), undefined);
  const branch = b.seek(n - 1);
  assert.deepEqual(branch.actions.slice(1023, 1025), [b.inputAt(1023), b.inputAt(1024)]);
  assert.equal(branch.actions.at(-1)[3], 'move_left');
  assert.equal(branch.act(0, 'move_right', 'clock'), 'moved');
  assert.equal(branch.act(0, 'hard_drop', 'player'), 'locked');
  assert.equal(a.firstDifferentPiece(Replay.capture(branch)), null);
  assert.equal(b.seek(n + 1).recording(1).data, saved.data);
  const changed = b.seek(n - 1);
  changed.act(0, 'hard_drop', 'player');
  assert.equal(a.firstDifferentPiece(Replay.capture(changed)), 1);
  const plain = g.export();
  assert.equal(g.recording(plain.length).data, plain);
  assert.equal(g.recording(plain.length - 1).data, saved.data);
  const original = JSON.parse(plain);
  const v2 = JSON.stringify({ ...original, version: 2 });
  assert.equal(Replay.read(v2).seek(n + 1).recording().data, v2);
  assert.deepEqual(original.actions.slice(-2), [b.inputAt(n - 1), b.inputAt(n)]);
  assert.equal(Replay.read(g.export()).seek(n + 1).export(), g.export());
  for (const row of original.actions) row[0] -= 2 ** 42;
  original.duration -= 2 ** 42;
  assert.equal(a.firstDifferentPiece(Replay.read(JSON.stringify(original))), null);
});

test('compact prefixes reserve whole base64 groups and stop between variable-width rows', () => {
  const rows = [[0, 0, 'engine', 'rotate'], [128, 0, 'player', 'hard_drop', 42],
    [129, 0, 'engine', 'move_left'], [132, 1, 'clock', 'hard_drop', 0xffffffff]];
  const blocks = [pack(rows, 0, 2), pack(rows, 2, 4)];
  // Cumulative payloads of 2, 9, 11 and 17 bytes need 4, 12, 16 and 24 base64 characters.
  for (const [room, n] of [[3, 0], [4, 1], [11, 1], [12, 2], [15, 2], [16, 3], [23, 3], [24, 4]]) {
    assert.equal(fittingCount(blocks, room), n);
  }
});

test('long action arrays can be copied without sharing the replay cursor', () => {
  const m = new Match('zen', 42);
  for (let i = 0; i < 33000; i++) m.act(0, i % 2 ? 'move_right' : 'move_left', 'player');
  const film = Replay.capture(m);
  const branch = film.seek(33000);
  assert.equal(branch.actions.length, 33000);
  assert.ok(Array.isArray(branch.actions));
  assert.equal(Object.keys(branch.actions).length, 33000);
  const copy = structuredClone(branch.actions.slice());
  copy[32899][3] = 'hold';
  assert.equal(branch.actions[32899][3], 'move_right');
  branch.act(0, 'hard_drop', 'player');
  assert.equal(branch.actions.length, 33001);
  assert.equal(film.length, 33000);
});

test('a blocked hold at the end of a packed interval adds a turn without a lock', () => {
  const game = new Match('burst', 29);
  const n = 33 * 1024;
  for (let i = 0; i < n - 12; i++) game.act(0, i % 2 ? 'move_right' : 'move_left', 'player');
  for (let i = 0; i < 11; i++) game.act(0, 'hard_drop', 'player');
  game.act(0, 'hold', 'player');
  for (const film of [Replay.capture(game), Replay.read(game.recording(1).data)]) {
    assert.equal(film.length, n);
    assert.equal(film.locks.at(-1), n - 1);
    assert.equal(film.turnCount, 12);
    assert.equal(film.seek(n).rounds[0].status, 'blocked');
  }
});
