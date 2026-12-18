const test = require('node:test');
const assert = require('node:assert/strict');
const { run } = require('../bench/play.cjs');
const { Round } = require('../src/modules/logic/Round.ts');
const {
  PROFILES,
  observe,
  requestArgs,
  solve,
  strength,
  FAST,
} = require('../src/modules/wasm/Planner.ts');
const { prove, execute } = require('../src/modules/wasm/Proof.ts');
const wasm = require('./wasm.cjs');

test('Twist is an opt-in wire policy with the Spin search bounds', () => {
  const input = observe(new Round('zen', 1510002), 5);
  assert.equal(PROFILES.Twist, 'Twist');
  for (const quality of ['quick', 'strong', 'max']) {
    const options = strength('Twist', quality);
    assert.equal(requestArgs(input, 'Twist', options)[13], 19);
    assert.deepEqual(options, strength('Spin', quality));
  }
});

test('Twist builds and converts real Z and multi-line twists from an empty field', () => {
  const kinds = new Set();
  let zMulti = 0;
  const result = run({
    mode: 'zen',
    profile: 'Twist',
    seed: 1510002,
    quality: 'strong',
    previews: 5,
    budget: 0,
    limit: 140,
    trace({ commands, event: { lock } }) {
      if (!lock.twist) return;
      assert.equal(lock.spin, false);
      assert.equal(lock.dropDistance, 0);
      assert.ok(lock.clearedRows.length);
      assert.ok(commands.at(-2).startsWith('rotate'));
      assert.equal(commands.at(-1), 'hard_drop');
      kinds.add(lock.typeKey);
      if (lock.typeKey === 'Z' && lock.clearedRows.length >= 2) zMulti++;
    },
  });
  assert.equal(result.status, 'cap');
  assert.equal(result.verified, result.locks);
  assert.deepEqual(kinds, new Set('ZSJLI'));
  assert.ok(zMulti > 0);
});

test('Twist plays a regular opening without reading an unseen replacement', () => {
  const game = new Round('zen', 1510006);
  const queue = game.state.nextTetrominoQueue;
  const first = queue[0];
  Object.defineProperty(queue, 0, {
    configurable: true,
    get() {
      assert.fail('hidden preview');
    },
  });
  const input = observe(game, 0);
  const proof = prove(game, input, solve(wasm, input, 'Twist', FAST));
  assert.ok(proof && !proof.target.hold && !proof.result.lock.twist);
  Object.defineProperty(queue, 0, { configurable: true, writable: true, value: first });
  for (const i of proof.commands.keys()) {
    assert.equal(execute(game, proof, i), i + 1 === proof.commands.length ? 'locked' : 'moved');
  }
});

test('Twist leaves room for Pulse garbage without a preview', () => {
  for (const quality of ['strong', 'max']) {
    const bounds = strength('Spin', quality, 'pulse', 'Spin', 0);
    assert.deepEqual(strength('Twist', quality, 'pulse', 'Twist', 0), {
      ...bounds,
      forecast: true,
    });
  }
  const result = run({
    mode: 'pulse',
    profile: 'Twist',
    seed: 1538715,
    quality: 'strong',
    previews: 0,
    budget: 0,
    limit: 500,
  });
  assert.equal(result.status, 'cap');
  assert.equal(result.verified, 500);
  assert.ok(result.forecasted > 0);
  assert.equal(result.extended + result.widened, 0);
});

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Replay } = require('../src/modules/logic/Match.ts');
const { Playback } = require('../src/modules/logic/Playback.ts');
const playExample = (name) =>
  Replay.read(readFileSync(join(__dirname, '../public/runs', name + '.zspin'), 'utf8'));

test('one real game can retain a triple setup per piece without losing its other highlights', () => {
  const film = playExample('five');
  const review = new Playback(film);
  const triples = film.highlights.filter((c) => c.kind === 'twist').sort((a, b) => a.turn - b.turn);
  assert.deepEqual(
    triples.map((c) => [c.piece, c.turn, c.value]),
    [
      ['Z', 79, 3],
      ['L', 101, 3],
      ['S', 813, 3],
      ['J', 992, 3],
      ['I', 1894, 3],
    ],
  );
  assert.ok(film.highlights.some((c) => c.kind !== 'twist'));
  for (const clip of [...triples].reverse()) {
    review.cue(clip);
    assert.equal(review.completedTurns, clip.turn - 1);
    const before = review.position.rounds[0].technique.twists;
    const total = before.total;
    review.toggle();
    review.update(film.duration);
    assert.equal(review.playing, false);
    assert.equal(review.completedTurns, clip.turn);
    const game = review.position.rounds[0];
    assert.equal(game.technique.twists.total, total + 1);
    assert.equal(game.last.lock.typeKey, clip.piece);
    assert.ok(game.last.lock.twist);
    assert.equal(game.last.lock.spin, false);
  }
  review.seek(film.length);
  assert.deepEqual(review.position.rounds[0].technique.twists, {
    byPiece: { Z: 244, L: 44, S: 36, J: 42, I: 48 },
    total: 414,
    multi: 298,
    triples: 25,
  });
  review.seek(0);
  assert.equal(review.position.rounds[0].technique.twists.total, 0);
});
test('the roof lesson starts on the T setup and stops on the confirmed Z-spin triple', () => {
  const film = playExample('roof');
  const clip = film.highlights.find((c) => c.kind === 'twist' && c.piece === 'Z');
  assert.equal(clip.turn, 11);
  const review = new Playback(film);
  review.cue(clip, true);
  assert.equal(review.completedTurns, 9);
  review.stepInput(1);
  assert.equal(review.nextInput[3], 'move_left');
  review.toggle();
  review.update(film.duration + 100);
  const game = review.position.rounds[0];
  assert.equal(game.last.lock.typeKey, 'Z');
  assert.equal(game.last.lock.scoreDelta, 500);
  assert.equal(game.stats.spins, 0);
  assert.equal(game.technique.twists.byPiece.Z, 1);
  review.cue(clip);
  assert.equal(review.completedTurns, 10);
  assert.equal(review.position.rounds[0].last.lock.typeKey, 'T');
});
