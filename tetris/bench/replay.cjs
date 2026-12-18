#!/usr/bin/env node
'use strict';
// Replay recorded controls. No engine is asked to reproduce a timed decision.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { gunzipSync } = require('node:zlib');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const {
  Round,
  reconcile,
  observe,
  prove,
  solve,
  wasm,
  TETROMINOES,
} = require('../test/oracle/imports.cjs');
const { kinds, forms, ids, path: oracle } = require('../test/oracle/reference.cjs');
const { Match, Replay, REPLAY_VERSION } = require('../src/modules/logic/Match.ts');
const { checkLength, fullReplay } = require('./recording.cjs');
const { select, names } = require('./tbp.cjs');
const plain = (obj) =>
  JSON.parse(JSON.stringify(obj, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)));
const colors = new Map(Object.entries(TETROMINOES).map(([k, v]) => [v.color, k]));

// Rotate north offsets around TBP's mino, including the O's bottom-left.
function footprint({ type, orientation, x, y }) {
  const turns = ['north', 'east', 'south', 'west'].indexOf(orientation);
  assert.ok(turns >= 0);
  return forms[type][0]
    .map(([dx, row]) => {
      let dy = Number(type === 'O') - row;
      for (let i = 0; i < turns; i++) [dx, dy] = [dy, -dx];
      assert.ok(x + dx >= 0 && x + dx < 10 && y + dy >= 0 && y + dy < 40);
      return 10 * (39 - y - dy) + x + dx;
    })
    .sort((a, b) => a - b);
}

function snapshot(game, input, bag) {
  return {
    type: 'start',
    board: game.state.board
      .toReversed()
      .map((row) => row.map((c) => (c === null ? null : (colors.get(c) ?? 'G')))),
    hold: kinds[input.held] ?? null,
    queue: Array.from(input.queue, (i) => kinds[i]),
    combo: input.combo,
    back_to_back: input.b2b,
    randomizer: { type: 'seven_bag', bag_state: [...bag].sort() },
  };
}

function reveal({ draws, bag }, obs) {
  for (const next of obs.queue.slice(-draws)) {
    assert.ok(bag.delete(kinds[next]));
    if (!bag.size) for (const kind of kinds) bag.add(kind);
  }
  assert.equal(
    obs.bag,
    [...bag].reduce((mask, k) => mask | (1 << kinds.indexOf(k)), 0),
  );
}

function previousLock(ref, obs, requested) {
  return {
    move: requested,
    rows: ref.after,
    queue: obs.queue.slice(ref.hold && obs.held === -1 ? 2 : 1),
    held: ref.hold ? obs.queue[0] : obs.held,
    combo: ref.lines ? obs.combo + 1 : 0,
    b2b: ref.lines ? ref.spin || ref.lines === 4 : obs.b2b,
    incidental: requested.spin === 'none' && ref.spin,
  };
}

// Derive the required refresh from the preceding oracle lock.
function verifyUpdate(seat, obs, opponent, event, turn, reply) {
  const { game, bag, previous, draws } = seat;
  if (reply) assert.deepEqual(JSON.parse(event.reply), reply);
  if (previous) {
    const rise = game.last.rise;
    assert.deepEqual(Array.from(obs.rows).slice(0, 40 - rise), previous.rows.slice(rise));
    assert.deepEqual(obs.queue.slice(0, 6 - draws), previous.queue);
    assert.deepEqual([obs.held, obs.combo, obs.b2b], [previous.held, previous.combo, previous.b2b]);
  }
  const messages = [];
  if (
    !previous ||
    game.last.rise ||
    previous.incidental ||
    (opponent === 'CC2' && previous.combo)
  ) {
    if (previous) {
      messages.push({ type: 'stop' });
      if (opponent === 'CC2') messages.push({ type: 'rules', randomizer: 'seven_bag' });
    }
    messages.push(snapshot(game, obs, bag));
  } else {
    messages.push({ type: 'play', move: previous.move });
    for (const p of obs.queue.slice(-draws)) messages.push({ type: 'new_piece', piece: kinds[p] });
  }
  messages.push({ type: 'suggest' });
  assert.deepEqual(event.messages, messages, 'Incorrect native input at turn ' + turn);
}

function verifySnapshots(result, wire) {
  const { audit, protocol, round, opponent } = result;
  assert.equal(result.meter, false);
  assert.equal(audit.clockMode, opponent === 'Sold' ? 'selections-v1' : undefined);
  assert.equal(protocol.starts, round);
  assert.equal(protocol.requests, round);
  assert.equal(protocol.ponderWindowMs, 0);
  assert.ok(Number.isInteger(audit.delayUs) && audit.delayUs >= 0 && audit.delayUs <= 500000);
  if (opponent === 'Sold') {
    assert.equal(audit.delayUs, 0);
    assert.equal(audit.startupMs, wire[0].startupMs);
  }
  let active = 0,
    stops = 0,
    over = 0;
  for (const t of wire.slice(1, -1)) {
    assert.equal(t.event, 'turn');
    assert.ok([t.delayMs, t.replyMs, t.stopMs].every((n) => Number.isFinite(n) && n >= 0));
    assert.ok(t.delayMs >= audit.delayUs / 1000);
    active += t.delayMs + t.replyMs;
    stops += t.stopMs;
    over += Number(t.delayMs + t.replyMs > result.budget);
  }
  assert.equal(audit.nativeMs, active);
  assert.equal(audit.nativeOver, over);
  assert.equal(audit.stopMs, stops);
  const exit = wire.at(-1);
  assert.equal(exit.code, 0);
  assert.equal(audit.nativeCpuMs, exit.userMs + exit.systemMs);
  assert.equal(audit.nativeWallMs, exit.nativeWallMs);
  assert.equal(audit.relayCpuMs, exit.relayCpuMs);
}

function verifyClock(result, wire) {
  const { audit, protocol, round, fault } = result;
  assert.ok(['CC1', 'CC2'].includes(result.opponent));
  assert.equal(audit.clockMode, 'retained-v1');
  assert.equal(result.meter, false);
  if (!wire.length || wire[0].event !== 'ready') {
    assert.ok(fault && !round && fault.phase === 'startup');
    return;
  }
  const ready = wire[0];
  assert.ok(Number.isFinite(ready.cpuMs) && ready.cpuMs >= 0);
  assert.deepEqual(ready.rules, { type: 'rules', randomizer: 'seven_bag' });
  const exit = wire.at(-1).event === 'exit' ? wire.at(-1) : null;
  const turns = wire.slice(1, exit ? -1 : undefined);
  assert.ok(turns.length === round || (fault && turns.length === round + 1));
  let cpu = ready.cpuMs,
    paused = 0,
    active = 0,
    resets = 0,
    stops = 0,
    starts = 0,
    over = 0;
  for (const [i, t] of turns.entries()) {
    assert.equal(t.event, 'turn');
    assert.equal(t.turn, i + 1);
    assert.ok(
      [t.cpuMs, t.pausedMs, t.resetMs, t.delayMs, t.replyMs, t.stopMs].every(
        (n) => Number.isFinite(n) && n >= 0,
      ),
    );
    assert.ok(t.delayMs >= audit.delayUs / 1000 && t.cpuMs >= cpu);
    cpu = t.cpuMs;
    paused += t.pausedMs;
    assert.equal(t.resetMs > 0, result.opponent === 'CC2' && t.messages[0].type === 'stop');
    resets += t.resetMs;
    const window = t.delayMs + t.replyMs + (t.stopMs + t.resetMs);
    active += window;
    over += Number(window > result.budget);
    stops += t.stopMs;
    starts += Number(t.messages.some((m) => m.type === 'start'));
  }
  assert.equal(audit.nativeMs, active);
  assert.equal(audit.nativeOver, over);
  assert.equal(audit.stopMs, stops);
  assert.equal(audit.resetMs, resets);
  assert.equal(audit.pausedMs, paused + (exit?.pausedMs ?? 0));
  assert.equal(audit.startupMs, ready.startupMs);
  if (exit) {
    assert.equal(audit.shutdownMs, exit.shutdownMs);
    assert.equal(audit.nativeWallMs, exit.nativeWallMs);
    assert.equal(audit.nativeCpuMs, exit.userMs + exit.systemMs);
    assert.ok(audit.nativeCpuMs >= cpu);
    if (exit.shutdownMs !== null)
      assert.deepEqual(exit.messages, [{ type: 'stop' }, { type: 'quit' }]);
  } else assert.equal(audit.nativeCpuMs, null);
  if (fault) {
    assert.equal(audit.nativeExitCode, exit?.code ?? null);
    return;
  }
  assert.equal(protocol.starts, starts);
  assert.equal(protocol.requests, turns.length);
  assert.equal(exit.code, 0);
  assert.ok(Number.isFinite(exit.shutdownMs) && exit.shutdownMs >= 0);
}

function verifyLocalTime(result, records) {
  const { audit } = result;
  const local = records.filter((t) => t.side === (result.swapped ? 'right' : 'left'));
  for (const k of ['solveMs', 'solveCpuMs', 'solveThreadMs']) {
    const field = k === 'solveMs' ? 'searchMs' : k;
    assert.equal(
      audit[k],
      local.reduce((sum, t) => sum + t[field], 0),
    );
  }
  assert.equal(audit.localOver, local.filter((t) => t.searchMs > result.budget).length);
}

// Before v3 there was no rule marker. Keep historical command proofs,
// including the adapter’s independently selected route, on those tables.
function historical(result) {
  if (result.rulesVersion === undefined || result.rulesVersion === 2) return true;
  assert.equal(result.rulesVersion, REPLAY_VERSION, 'unknown arena rules');
  return false;
}

function referee(result, records, wire) {
  const { seed, swapped, round, limit, opponent } = result;
  const sides = ['left', 'right'];
  const external = Object.hasOwn(names, opponent);
  const retained = wire && result.reuse;
  const sold = opponent === 'Sold';
  let recycled = 0,
    reused = 0;
  const ext = swapped ? 'left' : 'right';
  const turns = [];
  assert.equal(result.mode, 'battle');
  assert.ok(Number.isInteger(round) && round >= 0 && round <= limit);
  const local = swapped ? 'right' : 'left';
  assert.equal(result[ext].profile, opponent);
  assert.equal(result[local].profile, result.profile);
  const seats = Object.fromEntries(
    sides.map((side) => [
      side,
      {
        game: new Round('battle', seed, side === 'right' ? seed ^ 0x530b2173 : seed, limit),
        hash: createHash('sha256'),
        bag: new Set(kinds),
        draws: 6,
        holds: 0,
        score: 0,
      },
    ]),
  );
  const legacy = historical(result);
  for (const seat of Object.values(seats)) seat.game.legacyKicks = legacy;
  const counts = {
    locks: 0,
    attacks: 0,
    rises: 0,
    blockedRises: 0,
    cappedRises: 0,
    simultaneousSends: 0,
    hiddenMeter: 0,
    paidSpins: 0,
    holds: 0,
    emptyHolds: 0,
    meterTrials: 0,
    meterChanges: 0,
    firstChanges: 0,
  };
  assert.ok(records.length >= round * 2);
  if (!result.fault) {
    assert.equal(records.length, round * 2);
    if (wire) {
      assert.ok(external);
      assert.equal(wire.length, round + 2);
      assert.equal(wire[0].event, 'ready');
      assert.equal(wire.at(-1).event, 'exit');
    }
  } else assert.deepEqual(records.at(-1).fault, result.fault);
  if (retained) verifyClock(result, wire);
  else if (wire && result.audit && !result.fault) verifySnapshots(result, wire);
  if (wire && result.audit && !result.fault) verifyLocalTime(result, records);
  for (let i = 1; i <= round; i++) {
    const pair = records.slice(2 * i - 2, 2 * i);
    assert.deepEqual(
      pair.map((t) => t.side),
      external ? [ext, local] : sides,
    );
    turns.push(sides.map((s) => pair.find((t) => t.side === s).commands));
    for (const t of pair) {
      const seat = seats[t.side],
        { game, bag } = seat;
      assert.deepEqual(
        [t.seed, t.swapped, t.turn, t.profile],
        [seed, swapped, i, result[t.side].profile],
      );
      const obs = observe(game, 5);
      assert.deepEqual(t.input, plain(obs));
      reveal(seat, obs);
      const ref = oracle(t.input, t.commands, legacy);
      assert.deepEqual(ids(t.target), ref.squares);
      let proof;
      if (external && t.side === ext) {
        if (retained) {
          verifyUpdate(seat, obs, opponent, wire[i], i, t.reply);
        } else if (wire) {
          assert.equal(wire[i].turn, i);
          const position = snapshot(game, obs, bag);
          if (sold) position.turn = i;
          assert.deepEqual(wire[i].start, position);
        }

        const requested = t.reply.moves[0];
        assert.deepEqual(footprint(requested.location), ref.squares);
        if (sold) {
          assert.equal(requested.hold, ref.hold);
          const info = t.reply.move_info;
          assert.equal(info.limit, result.selections);
          assert.equal(info.spent, result.selections);
          assert.equal(typeof info.reused, 'boolean');
          assert.ok(
            Number.isInteger(info.recycled) &&
              info.recycled >= 0 &&
              info.recycled <= (info.reused ? info.spent : 0),
          );
          recycled += info.recycled;
          reused += Number(info.reused);
        }
        if (retained) {
          const inferred = requested.location.type !== kinds[obs.queue[0]];
          assert.equal(requested.hold === undefined ? inferred : requested.hold, ref.hold);
          assert.equal(t.target.hold, ref.hold);
          seat.previous = previousLock(ref, obs, requested);
        }
        proof = select(game, obs, opponent, t.reply.moves).proof;
      } else {
        if (retained) {
          assert.equal(t.config.reuse, true);
          // Each pause ends just before the next update or final shutdown.
          if (!result.fault || i < round) assert.ok(wire[i + 1].pausedMs >= t.searchMs);
        }
        if (!result.meter && obs.incoming) counts.hiddenMeter++;
        if (!(t.side === local ? result.budget : result.opponentMs)) {
          const seen = result.meter ? obs : { ...obs, incoming: 0 };
          const check = solve(wasm, seen, t.analysis.profile, t.config, 0);
          assert.deepEqual(check.candidates, t.analysis.candidates);
          if (!result.meter && obs.incoming) {
            // Offline counterfactual with the documented --meter observation.
            const visible = solve(wasm, obs, t.analysis.profile, t.config, 0).candidates;
            counts.meterTrials++;
            counts.meterChanges += Number(
              JSON.stringify(visible) !== JSON.stringify(check.candidates),
            );
            counts.firstChanges += Number(
              JSON.stringify(visible[0]) !== JSON.stringify(check.candidates[0]),
            );
          }
        }
        proof = prove(game, obs, result.meter ? t.analysis : { ...t.analysis, depth: 0 });
      }
      assert.ok(proof);
      assert.deepEqual(proof.commands, t.commands);
      assert.deepEqual(proof.target, t.target);
      for (const cmd of t.commands) assert.ok(game.apply(cmd, 'engine'));
      assert.deepEqual(game.last, t.event);
      const { lock, attack, rise, sent, canceled } = t.event;
      assert.deepEqual(
        lock.cells.map((c) => 10 * c.y + c.x),
        ref.squares,
      );
      assert.deepEqual(lock.clearedRows, ref.clears);
      assert.deepEqual(
        [lock.spin, lock.perfectClear, lock.scoreDelta, lock.dropDistance, attack],
        [ref.spin, ref.perfect, ref.scoreDelta, ref.distance, ref.attack],
      );
      assert.equal(canceled, Math.min(obs.incoming, attack));
      assert.equal(sent, attack - canceled);
      assert.equal(rise, i === limit ? 0 : ref.rise);
      assert.equal(game.incoming, obs.incoming - canceled - rise);
      seat.hash.update(t.commands.join(',') + ';' + lock.clearedRows.join(',') + ';' + rise + '|');
      seat.score += ref.points;
      assert.equal(game.state.score, seat.score);
      seat.holds += Number(ref.hold);
      seat.draws = ref.hold && obs.held === -1 ? 2 : 1;
      counts.locks++;
      counts.attacks += attack;
      counts.rises += rise;
      counts.blockedRises += Number(ref.lines > 0 && obs.incoming > canceled);
      counts.cappedRises += Number(i === limit && ref.rise > 0);
      counts.paidSpins += Number(lock.spin);
      counts.holds += Number(ref.hold);
      counts.emptyHolds += Number(seat.draws === 2);
    }
    const { left, right } = seats;
    const a = left.game,
      b = right.game;
    const before = [a.incoming + b.last.sent, b.incoming + a.last.sent];
    counts.simultaneousSends += Number(a.last.sent > 0 && b.last.sent > 0);
    reconcile(a, b);
    assert.deepEqual([a.incoming, b.incoming], before);
    if (i < round) assert.ok(a.status === 'playing' && b.status === 'playing');
  }
  if (!result.fault) {
    if (sold) {
      const p = result.protocol;
      assert.equal(p.spent, round * result.selections);
      assert.equal(p.recycled, recycled);
      assert.equal(p.newSelections, p.spent - recycled);
      assert.equal(p.retained, reused);
    }
    for (const side of sides) {
      const { game, hash, holds } = seats[side],
        summary = result[side];
      assert.equal(summary.digest, hash.digest('hex').slice(0, 24));
      assert.equal(
        summary.status,
        game.status === 'playing' && round === limit ? 'cap' : game.status,
      );
      for (const [k, v] of Object.entries({
        ...game.stats,
        score: game.state.score,
        lines: game.state.totalLinesCleared,
        locks: round,
        holds,
        incoming: game.incoming,
      }))
        assert.equal(summary[k], v);
    }
    const alive = sides.filter((s) => seats[s].game.status === 'playing');
    assert.ok(alive.length < 2 || round === limit);
    assert.equal(result.winner, alive.length === 1 ? alive[0] : 'draw');
    assert.equal(
      result.outcome,
      result.winner === 'draw' ? 'draw' : result.winner === local ? 'win' : 'loss',
    );
  } else {
    assert.equal(result.outcome, 'invalid');
    assert.equal(result.winner, 'invalid');
    const { fault } = result;
    const attempt = wire?.[round + 1];
    if (
      retained &&
      !fault.phase &&
      fault.turn > round &&
      (attempt?.messages?.length || fault.reply)
    ) {
      const seat = seats[ext];
      const obs = observe(seat.game, 5);
      reveal(seat, obs);
      verifyUpdate(seat, obs, opponent, attempt, round + 1, fault.reply);
    }
    if (fault.turn === round + 1 && fault.input && records.length === round * 2 + 1) {
      const game = seats[fault.side].game;
      const obs = observe(game, 5);
      assert.deepEqual(fault.input, plain(obs));
      if (
        fault.side === ext &&
        external &&
        fault.reply &&
        !fault.commands &&
        fault.reason !== 'Game timeout'
      ) {
        assert.throws(
          () => select(game, obs, opponent, fault.reply.moves),
          (e) => e.message === fault.reason,
        );
      }
    }
  }
  return { counts, turns };
}

// Timestamp both controls on the same piece clock. The referee has no
// movement delays, so timing is illustrative and never enters adjudication.
function recording(result, turns, pps = 4) {
  if (!Number.isFinite(pps) || pps < 1 || pps > 30)
    throw Error('Choose a speed between 1 and 30 PPS');
  if (result.fault || result.outcome === 'invalid') throw Error('Cannot export an invalid result');
  assert.equal(turns.length, result.round);
  const game = new Match('battle', result.seed, result.limit);
  for (const seat of game.rounds) seat.legacyKicks = historical(result);
  const hashes = [createHash('sha256'), createHash('sha256')];
  for (const [i, pair] of turns.entries()) {
    assert.equal(pair.length, 2);
    const inputs = pair.flatMap((commands, side) => {
      assert.ok(commands.length > 0 && commands.at(-1) === 'hard_drop');
      return commands.map((cmd, j) => ({ cmd, side, t: (j + 1) / commands.length }));
    });
    for (const { cmd, side, t } of inputs.sort((a, b) => a.t - b.t)) {
      game.time = ((i + t) * 1000) / pps;
      assert.equal(game.act(side, cmd, 'engine'), t === 1 ? 'locked' : 'moved');
    }
    checkLength(game);
    for (const side of [0, 1]) {
      const e = game.rounds[side].last;
      assert.equal(e.index, i + 1);
      hashes[side].update(
        pair[side].join(',') + ';' + e.lock.clearedRows.join(',') + ';' + e.rise + '|',
      );
    }
  }
  for (const [side, key] of ['left', 'right'].entries()) {
    assert.equal(result[key].digest, hashes[side].digest('hex').slice(0, 24));
    const seat = game.rounds[side];
    for (const [field, value] of Object.entries({
      ...seat.stats,
      score: seat.state.score,
      lines: seat.state.totalLinesCleared,
      incoming: seat.incoming,
    })) {
      assert.equal(result[key][field], value, key + '.' + field);
    }
  }
  assert.ok(game.ended);
  assert.equal(game.winner, result.winner);
  const local = result.swapped ? 'right' : 'left';
  assert.equal(
    result.outcome,
    game.winner === 'draw' ? 'draw' : game.winner === local ? 'win' : 'loss',
  );
  const data = fullReplay(game);
  const film = Replay.read(data);
  assert.equal(fullReplay(film.seek(film.length)), data);
  return data;
}

function rows(file, digest) {
  const bytes = fs.readFileSync(file);
  const data = file.endsWith('.gz') ? gunzipSync(bytes) : bytes;
  if (digest !== undefined) {
    assert.equal(
      createHash('sha256').update(data).digest('hex'),
      digest,
      'Changed evidence ' + file,
    );
  }
  return data.toString().trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      ['trace', 'wire', 'save', 'seed', 'seat', 'pps'].map((key) => [key, { type: 'string' }]),
    ),
  });
  if (positionals.length !== 1 || (values.seat && !['left', 'right'].includes(values.seat))) {
    throw Error(
      'Use node bench/replay.cjs results.jsonl [--trace turns.jsonl [--wire inputs.jsonl]] [--seed N --seat left|right --save game.zspin --pps 4]',
    );
  }
  const chosen = (r) =>
    (values.seed === undefined || r.seed === Number(values.seed)) &&
    (!values.seat || r.swapped === (values.seat === 'right'));
  const games = rows(positionals[0]).filter(chosen);
  if (!games.length || (values.save && games.length !== 1))
    throw Error('Select exactly one game for export using --seed and --seat');
  const audit = games[0].audit;
  if (
    values.wire &&
    (!values.trace || games.length !== 1 || !audit?.wireSha256 || !audit.traceSha256)
  )
    throw Error('Use --wire with --trace and select one timed game');
  const wire = values.wire ? rows(values.wire, audit.wireSha256) : null;
  const events = values.trace
    ? rows(values.trace, wire ? audit.traceSha256 : undefined).filter(chosen)
    : null;
  const key = (r) => r.seed + '/' + r.swapped;
  const traces = new Map();
  for (const e of events ?? []) {
    if (!traces.has(key(e))) traces.set(key(e), []);
    traces.get(key(e)).push(e);
  }
  const seen = new Set();
  for (const r of games) {
    assert.ok(!seen.has(key(r)), 'Duplicate game');
    seen.add(key(r));
    const { counts, turns } = events ? referee(r, traces.get(key(r)) ?? [], wire) : r;
    if (wire) {
      assert.deepEqual(r.counts, counts);
      if (!r.fault) assert.deepEqual(r.turns, turns);
    }
    traces.delete(key(r));
    if (!events && !turns && !r.fault) throw Error('Supply the original --trace file');
    const data = r.fault ? null : recording(r, turns, Number(values.pps ?? 4));
    if (values.save) {
      if (!data) throw Error('Cannot export an invalid game');
      fs.writeFileSync(values.save, data, { flag: 'wx' });
    }
    console.log(
      JSON.stringify({
        seed: r.seed,
        swapped: r.swapped,
        outcome: r.outcome,
        round: r.round,
        ...counts,
        recorded: !!data,
      }),
    );
  }
  assert.equal(traces.size, 0, 'Trace contains unmatched games');
}
if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { referee, recording, snapshot, footprint, reveal, previousLock, verifyUpdate };
