#!/usr/bin/env node
'use strict';
// Private subprocess for one timed game, including a fresh JS runtime.
const fs = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { match } = require('../arena.cjs');

const cpu = (usage) => (usage.user + usage.system) / 1000;
const bootMs = performance.now(),
  bootCpuMs = cpu(process.cpuUsage());
const sha = (path) => createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const json = (obj) => JSON.stringify(obj, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v));
const lines = (path) =>
  fs.readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const total = (rows, fn) => rows.reduce((sum, r) => sum + fn(r), 0);

async function main() {
  const [stem, path, number, side] = process.argv.slice(2);
  const {
    native,
    delayUs,
    cpu: hostCpu,
    wasm,
    code,
    sold,
    ...options
  } = JSON.parse(fs.readFileSync(path, 'utf8'));
  const seed = Number(number),
    swapped = side === 'true';
  assert.ok(Number.isInteger(seed) && seed >= options.seed && seed < options.seed + options.games);
  assert.ok(['true', 'false'].includes(side));
  assert.equal(sha(process.env.ZSPIN_NATIVE), native);
  const retained = options.reuse;
  assert.ok(
    (retained ? ['CC1', 'CC2'] : ['CC1', 'CC2', 'Lemon', 'Sold']).includes(options.opponent),
  );
  delete process.env.GATE_S2_SRC;
  if (options.opponent === 'Sold') {
    const { digests, mounts } = require('./sold.cjs').inputs(sha);
    assert.deepEqual(digests, sold);
    Object.assign(process.env, mounts);
  } else assert.equal(sold, undefined);
  const gate = join(__dirname, retained ? 'retained.sh' : 'gate.py');
  const clock = join(__dirname, retained ? 'retained.py' : 'clock.sh');
  assert.deepEqual([sha(gate), sha(clock)], code.slice(5));
  const wire = stem + '.wire.jsonl';
  fs.closeSync(fs.openSync(wire, 'wx'));
  process.env['ZSPIN_' + options.opponent.toUpperCase()] = gate;
  Object.assign(process.env, {
    GATE_BIN: process.env.ZSPIN_NATIVE,
    GATE_US: String(delayUs),
    GATE_LOG: wire,
  });
  const file = stem + '.trace.jsonl';
  const stream = fs.openSync(file, 'wx');
  const begin = process.cpuUsage();
  const r = await match({ ...options, seed }, swapped, (t) =>
    fs.writeSync(stream, json({ seed, swapped, ...t }) + '\n'),
  );
  const matchCpuMs = cpu(process.cpuUsage(begin));
  fs.closeSync(stream);
  assert.equal(wasm, r.wasmSha256);
  const records = lines(file),
    events = lines(wire);
  const local = records.filter((t) => t.side === (swapped ? 'right' : 'left'));
  const turns = events.filter((t) => t.event === 'turn');
  const exit = events.at(-1)?.event === 'exit' ? events.at(-1) : undefined;
  // Retained workers can still think until wait4 acknowledges the stop.
  const nativeMs = (t) => t.delayMs + t.replyMs + (retained ? t.stopMs + t.resetMs : 0);
  if (retained && r.protocol) {
    // The ordinary arena has no knowledge of the gate's pauses.
    r.protocol.replyToRequestMs = r.protocol.ponderWindowMs;
    r.protocol.ponderWindowMs = 0;
  }
  if (!r.fault) {
    assert.equal(exit?.code, 0);
    assert.equal(turns.length, r.round);
    assert.equal(local.length, r.round);
    if (!retained) assert.equal(r.protocol.starts, r.round);
    assert.equal(r.protocol.ponderWindowMs, 0);
  }
  const audit = {
    hostCpu,
    delayUs,
    binarySha256: native,
    arenaSha256: code[0],
    tbpSha256: code[3],
    gateSha256: sha(gate),
    clockSha256: sha(clock),
    traceSha256: sha(file),
    wireSha256: sha(wire),
    bootMs,
    bootCpuMs,
    matchCpuMs,
    relayCpuMs: exit?.relayCpuMs,
    nativeCpuMs: exit ? exit.userMs + exit.systemMs : null,
    nativeWallMs: exit?.nativeWallMs,
    ...(sold && { clockMode: 'selections-v1', sold, startupMs: events[0]?.startupMs }),
    ...(retained && {
      clockMode: 'retained-v1',
      ...(r.fault && { nativeExitCode: exit?.code ?? null }),
      startupMs: events[0]?.startupMs,
      resetMs: total(turns, (t) => t.resetMs),
      pausedMs: total(turns, (t) => t.pausedMs) + (exit?.pausedMs ?? 0),
      shutdownMs: exit?.shutdownMs,
    }),
    nativeMs: total(turns, nativeMs),
    stopMs: total(turns, (t) => t.stopMs),
    nativeOver: turns.filter((t) => nativeMs(t) > r.budget).length,
    solveCpuMs: total(local, (t) => t.solveCpuMs),
    solveThreadMs: total(local, (t) => t.solveThreadMs),
    solveMs: total(local, (t) => t.searchMs),
    localOver: local.filter((t) => t.searchMs > r.budget).length,
  };
  const { referee, recording } = require('../replay.cjs');
  const checked = referee(JSON.parse(json({ ...r, audit })), records, events);
  r.counts = checked.counts;
  if (!r.fault) {
    recording(r, checked.turns);
    r.turns = checked.turns;
  }
  r.audit = audit;
  fs.writeFileSync(stem + '.partial', json(r) + '\n', { flag: 'wx' });
  fs.renameSync(stem + '.partial', stem + '.game.json');
}
process.once('SIGINT', () => process.exit(130));
process.once('SIGTERM', () => process.exit(143));
main().catch((e) => {
  console.error(e);
  process.exitCode = 2;
});
