'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { options, play, review } = require('./solo.cjs');
const { observe, strength, wasm, prove, solve } = require('../test/oracle/imports.cjs');
const { Replay } = require('../src/modules/logic/Match.ts');
const { spin, location } = require('./tbp-position.cjs');
const { record } = require('./play.cjs');

function player() {
  wasm.reset_planner_cache();
  return {
    async ready() {},
    async quit() {
      this.stopped = true;
    },
    async close() {
      this.closed = true;
    },
    accept() {},
    async suggest(game, input) {
      assert.equal(input.queue.length, 6);
      assert.equal(input.warning, null);
      assert.equal(input.incoming, 0);
      assert.deepEqual(input, observe(game, 5));
      const config = strength('Survival', 'quick', game.mode, 'Survival', 5);
      const proof = prove(game, input, solve(wasm, input, 'Survival', config));
      return {
        type: 'suggestion',
        moves: [
          { location: location(proof.result.lock), spin: spin(proof), hold: proof.target.hold },
        ],
      };
    },
  };
}

test('the solo referee accepts only modes without a visible packet and supported opponents', () => {
  const o = options(['--opponent', 'CC1', '--reuse']);
  assert.equal(o.mode, 'blind');
  assert.equal(o.reuse, true);
  for (const args of [
    [],
    ['--opponent', 'Survival'],
    ['--opponent', 'unknown'],
    ['--opponent', 'CC2', '--mode', 'burst'],
    ['--opponent', 'CC2', '--mode', 'battle'],
    ['--opponent', 'CC2', '--meter'],
    ['--opponent', 'CC1', '--seed', '-1'],
    ['--opponent', 'Lemon', '--limit', '0'],
    ['--opponent', 'Sold', '--reuse'],
    ['--opponent', 'CC1', '--replay', 'a', '--games', '2'],
    ['--opponent', 'CC1', '--seed', '4294967295', '--games', '2'],
  ])
    assert.throws(() => options(args));
});

for (const mode of ['blind', 'dig', 'deep']) {
  test('a round trip through TBP matches ordinary play and replays in ' + mode, async () => {
    const o = options(['--opponent', 'CC1', '--mode', mode, '--seed', '1275004', '--limit', '125']);
    const opponent = player();
    const turns = [];
    const { result, replay } = await play(o, (t) => turns.push(t), opponent);
    assert.equal(opponent.closed, true);
    assert.equal(opponent.stopped, true);
    assert.equal(result.verified, result.locks);
    assert.equal(turns.length, result.locks);
    const original = record({
      mode,
      seed: o.seed,
      limit: o.limit,
      previews: 5,
      profile: 'Survival',
      quality: 'quick',
      budget: 0,
      reuse: true,
    });
    assert.equal(result.status, original.result.status);
    assert.equal(result.score, original.result.score);
    assert.equal(result.dug, original.result.dug);
    assert.equal(replay, original.replay);
    const again = await review(
      o,
      turns.map((t) => t.reply),
    );
    assert.equal(again.replay, replay);
    assert.equal(again.result.digest, result.digest);
    if (mode === 'blind') assert.ok(result.risen > 0);
    else assert.equal(result.status, 'cleared');
  });
}

test('a refused landing is separate from a legal loss and cannot consume a second suggestion', async () => {
  const o = options(['--opponent', 'CC2', '--seed', '509']);
  const bot = player();
  const good = bot.suggest;
  bot.suggest = async (game, input, turn) => {
    const reply = await good(game, input);
    if (turn === 6)
      reply.moves.unshift({
        location: { type: 'O', x: -1, y: 0, orientation: 'north' },
        spin: 'none',
      });
    return reply;
  };
  const turns = [];
  const { result, replay } = await play(o, (t) => turns.push(t), bot);
  assert.equal(result.status, 'invalid');
  assert.match(result.invalid, /location/);
  assert.equal(result.verified, 5);
  assert.equal(result.locks, 5);
  assert.equal(turns.length, 6);
  assert.equal(Replay.read(replay).ended, false);
  const replies = turns.map((t) => t.reply);
  assert.equal((await review(o, replies)).result.status, 'invalid');
  await assert.rejects(review(o, replies.slice(0, 5)));
  await assert.rejects(review(o, [...replies, replies[5]]));
});

test('a missing process or stalled request is a failed measurement', async () => {
  const bot = player();
  bot.suggest = async () => {
    throw Error('timeout');
  };
  await assert.rejects(play(options(['--opponent', 'CC2']), undefined, bot), /timeout/);
  assert.equal(bot.closed, true);
});

test('review checks the last public snapshot and the exact retained suggestion even on a forfeit', async () => {
  const { start } = require('./tbp.cjs');
  const { Round } = require('../test/oracle/imports.cjs');
  const o = options(['--opponent', 'CC2', '--seed', '508', '--reuse']);
  const game = new Round(o.mode, o.seed);
  const position = start(observe(game, 5), game.state.board);
  const lost = { type: 'suggestion', moves: [] };
  const event = {
    event: 'turn',
    turn: 1,
    messages: [position, { type: 'suggest' }],
    reply: JSON.stringify(lost),
  };
  const checked = await review(o, [lost], [event]);
  assert.equal(checked.result.status, 'invalid');
  assert.equal(checked.result.locks, 0);
  await assert.rejects(review(o, [lost], []));
  await assert.rejects(review(o, [lost], [{ ...event, reply: '{}' }]));
  position.queue[5] = 'Z';
  position.queue.push('S');
  await assert.rejects(review(o, [lost], [event]));
});

test('fresh clock snapshots advance the public bag by one or two draws', async () => {
  const { start } = require('./tbp.cjs');
  const o = options([
    '--opponent',
    'Lemon',
    '--mode',
    'deep',
    '--seed',
    '1275801',
    '--limit',
    '35',
  ]);
  const bot = player(),
    wire = [],
    answers = [];
  const suggest = bot.suggest;
  bot.suggest = async (game, input, turn) => {
    wire.push({ event: 'turn', turn, start: start(input, game.state.board) });
    return suggest(game, input);
  };
  const first = await play(o, (t) => answers.push(t.reply), bot);
  assert.ok(wire.length > 7);
  const checked = await review(o, answers, wire);
  assert.equal(first.replay, checked.replay);
  wire.at(-1).start.combo++;
  await assert.rejects(review(o, answers, wire));
});
