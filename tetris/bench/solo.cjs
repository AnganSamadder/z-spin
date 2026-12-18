#!/usr/bin/env node
'use strict';
// Play an external bot on the same blind or fixed Dig field as bench/play.cjs.
// Every public suggestion can be judged again without a live bot or a clock.
const assert = require('node:assert/strict');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { options: arenaOptions } = require('./arena.cjs');
const { Opponent, select, names } = require('./tbp.cjs');
const { verifyUpdate, snapshot, reveal, previousLock, footprint } = require('./replay.cjs');
const { fullReplay } = require('./recording.cjs');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { observe } = require('../src/modules/wasm/Planner.ts');
const grid = require('../test/oracle/reference.cjs');

function options(args) {
  const keys = ['opponent', 'seed', 'games', 'limit', 'opponent-ms', 'selections', 'timeout-ms'];
  const { values: v } = parseArgs({
    args,
    options: {
      ...Object.fromEntries([...keys, 'mode', 'replay'].map((k) => [k, { type: 'string' }])),
      reuse: { type: 'boolean' },
      trace: { type: 'boolean' },
    },
  });
  const mode = v.mode ?? 'blind';
  if (!['blind', 'dig', 'deep'].includes(mode)) throw Error('Use blind, dig or deep');
  if (!Object.hasOwn(names, v.opponent)) throw Error('Choose an external --opponent');
  const flags = keys.flatMap((key) => (v[key] === undefined ? [] : ['--' + key, v[key]]));
  if (v.reuse) flags.push('--reuse');
  const { opponent, seed, games, limit, opponentMs, selections, reuse, timeoutMs } =
    arenaOptions(flags);
  if (v.replay !== undefined && (!v.replay || games > 1))
    throw Error('--replay needs one game and a path');
  if (seed + games - 1 > 0xffffffff) throw Error('Seed range would wrap');
  return {
    mode,
    opponent,
    seed,
    games,
    limit,
    opponentMs,
    selections,
    reuse,
    timeoutMs,
    trace: !!v.trace,
    replay: v.replay,
  };
}

function verify(input, commands, event, requested) {
  const expected = grid.path(input, commands);
  const { lock } = event;
  assert.deepEqual(footprint(requested.location), expected.squares);
  assert.deepEqual(
    lock.cells.map((p) => p.y * 10 + p.x),
    expected.squares,
  );
  assert.deepEqual(lock.clearedRows, expected.clears);
  assert.equal(lock.spin, expected.spin);
  assert.equal(lock.perfectClear, expected.perfect);
  assert.equal(lock.scoreDelta, expected.scoreDelta);
  assert.equal(event.attack, expected.attack);
}

async function play(o, trace, bot = new Opponent(o, performance.now() + o.timeoutMs)) {
  const match = new Match(o.mode, o.seed);
  const game = match.rounds[0];
  const digest = createHash('sha256');
  let invalid;
  try {
    await bot.ready();
    for (let turn = 1; turn <= o.limit && !match.ended; turn++) {
      const input = observe(game, 5);
      assert.equal(input.warning, null);
      const reply = await bot.suggest(game, input, turn);
      let choice;
      try {
        choice = select(game, input, o.opponent, reply.moves);
      } catch (error) {
        invalid = error.message;
        trace?.({ turn, reply, invalid });
        break;
      }
      bot.accept(choice, input);
      const { proof } = choice;
      const { commands } = proof;
      for (const [i, key] of commands.entries()) {
        match.time = (turn - 1 + (i + 1) / commands.length) * 250;
        assert.equal(
          match.act(0, key, 'engine', proof, i),
          i + 1 === commands.length ? 'locked' : 'moved',
        );
      }
      const event = game.last;
      assert.equal(event.index, turn);
      verify(input, commands, event, reply.moves[0]);
      digest.update(
        commands.join(',') + ';' + event.lock.clearedRows.join(',') + ';' + event.rise + '|',
      );
      trace?.({ turn, reply, commands, event });
    }
    await bot.quit();
  } finally {
    await bot.close();
  }
  if (bot.error) throw bot.error;
  const replay = fullReplay(match);
  const film = Replay.read(replay);
  assert.equal(film.seek(film.length).fingerprint(), match.fingerprint());
  assert.equal(film.locks.length, match.lockCount);
  const result = {
    profile: o.opponent,
    mode: o.mode,
    seed: match.seed,
    limit: o.limit,
    previews: 5,
    status: invalid ? 'invalid' : match.ended ? game.status : 'cap',
    invalid,
    locks: match.lockCount,
    verified: film.locks.length,
    commands: match.actions.length,
    lines: game.state.totalLinesCleared,
    score: game.state.score,
    ...game.stats,
    digest: digest.digest('hex').slice(0, 24),
    playbackPps: 4,
    reuse: o.reuse,
    opponentMs: o.opponentMs,
    selections: o.selections,
    protocol: bot.stats,
  };
  return { result, replay };
}

async function review(o, replies, turns) {
  const seat = { bag: new Set(grid.kinds), draws: 6 };
  if (turns) assert.equal(replies.length, turns.length);
  let used = 0;
  const game = await play(o, undefined, {
    async ready() {},
    accept({ proof }, obs) {
      if (!turns) return;
      const ref = grid.path(obs, proof.commands);
      seat.previous = previousLock(ref, obs, replies[used - 1].moves[0]);
      seat.draws = ref.hold && obs.held === -1 ? 2 : 1;
    },
    async quit() {},
    async close() {},
    async suggest(round, obs, turn) {
      assert.ok(used < replies.length, 'Missing suggestion');
      const reply = replies[used++];
      assert.equal(reply.type, 'suggestion');
      if (turns) {
        const event = turns[used - 1];
        assert.equal(event.event, 'turn');
        assert.equal(event.turn, turn);
        seat.game = round;
        reveal(seat, obs);
        if (o.reuse) {
          assert.ok(['CC1', 'CC2'].includes(o.opponent));
          verifyUpdate(seat, obs, o.opponent, event, turn, reply);
        } else {
          const message = snapshot(round, obs, seat.bag);
          if (o.opponent === 'Sold') message.turn = turn;
          assert.deepEqual(event.start, message);
        }
      }
      return reply;
    },
  });
  assert.equal(used, replies.length, 'Unused suggestions');
  return game;
}

async function main() {
  const o = options(process.argv.slice(2));
  for (let i = 0; i < o.games; i++) {
    const seed = o.seed + i;
    const { result, replay } = await play(
      { ...o, seed },
      o.trace ? (t) => console.error(JSON.stringify({ seed, ...t })) : undefined,
    );
    if (o.replay) writeFileSync(o.replay, replay, { flag: 'wx' });
    console.log(JSON.stringify(result));
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = { options, play, review };
