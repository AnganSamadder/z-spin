#!/usr/bin/env node
'use strict';
// Run a fresh process per seat. Keep invalid games and alternate seat order.
const fs = require('node:fs');
const { resolve, join } = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { parseArgs } = require('node:util');
const { gzipSync, gunzipSync } = require('node:zlib');
const assert = require('node:assert/strict');
const sha = (path) => createHash('sha256').update(fs.readFileSync(path)).digest('hex');

function schedule(seed, n) {
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    !Number.isInteger(n) ||
    n <= 0 ||
    n > 1000000 ||
    seed + n > 0x100000000
  ) {
    throw Error('Invalid seed range');
  }
  return Array.from({ length: n }, (_, i) => [
    [seed + i, !!(i % 2)],
    [seed + i, !(i % 2)],
  ]).flat();
}

function whenDone(stem) {
  if (fs.existsSync(stem + '.game.json')) {
    const { audit } = JSON.parse(fs.readFileSync(stem + '.game.json', 'utf8'));
    assert.ok(audit, 'Missing timing evidence');
    assert.equal(sha(stem + '.wire.jsonl'), audit.wireSha256, 'Changed native inputs');
    assert.equal(sha(stem + '.trace.jsonl'), audit.traceSha256, 'Changed trace');
    return true;
  }
  if (['.trace.jsonl', '.wire.jsonl', '.partial'].some((s) => fs.existsSync(stem + s))) {
    throw Error('Incomplete attempt at ' + stem + '. Preserve it and inspect before continuing.');
  }
  return false;
}

function interval(values) {
  const n = values.length;
  if (!n) return null;
  let state = 0x820b381d;
  const samples = [];
  for (let j = 0; j < 10000; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      sum += values[Math.floor(((state >>> 0) / 4294967296) * n)];
    }
    samples.push(sum / n);
  }
  samples.sort((a, b) => a - b);
  return [samples[249], samples[9749]];
}

const sum = (items, fn = (x) => x) => items.reduce((s, x) => s + fn(x), 0);
function timing(records) {
  const decisions = sum(records, (r) => r.round);
  if (!decisions) return { decisions, matched: false };
  const total = (k) => sum(records, (r) => r.audit[k]);
  const cpuRatio = total('nativeCpuMs') / total('solveCpuMs');
  const wallRatio = total('nativeMs') / total('solveMs');
  const measures = [
    'nativeCpuMs',
    'solveCpuMs',
    'solveThreadMs',
    'nativeMs',
    'solveMs',
    'stopMs',
    'bootMs',
    'bootCpuMs',
    'matchCpuMs',
    'relayCpuMs',
    ...(records[0].reuse ? ['resetMs', 'pausedMs', 'shutdownMs', 'nativeWallMs'] : []),
  ];
  return {
    decisions,
    cpuRatio,
    wallRatio,
    matched: cpuRatio >= 0.9 && cpuRatio <= 1.1 && wallRatio >= 0.85 && wallRatio <= 1.15,
    perDecision: Object.fromEntries(measures.map((k) => [k, total(k) / decisions])),
    localOver: total('localOver'),
    nativeOver: total('nativeOver'),
    localInterrupted: sum(records, (r) => r[r.swapped ? 'right' : 'left'].interrupted),
  };
}

function configuration(row) {
  const { profile, opponent, budget, limit, width, depth, quality, wasmSha256, node } = row;
  const { binarySha256, hostCpu, delayUs, gateSha256, clockSha256, arenaSha256, tbpSha256 } =
    row.audit;
  return {
    profile,
    opponent,
    budget,
    limit,
    width,
    depth,
    quality,
    wasmSha256,
    node,
    binarySha256,
    hostCpu,
    delayUs,
    gateSha256,
    clockSha256,
    arenaSha256,
    tbpSha256,
    ...(row.audit.clockMode !== undefined && { clockMode: row.audit.clockMode }),
    ...(opponent === 'Sold' && { selections: row.selections, sold: row.audit.sold }),
  };
}

function validate(r, config) {
  assert.deepEqual(configuration(r), config, 'Mixed builds or clock settings');
  assert.ok(
    r.mode === 'battle' && r.previews === 5 && typeof r.reuse === 'boolean' && r.meter === false,
  );
  if (r.opponent === 'Sold') require('./timing/sold.cjs').validate(r);
  else assert.equal(r.opponentMs, 0);
  assert.equal(
    config.clockMode,
    r.reuse ? 'retained-v1' : r.opponent === 'Sold' ? 'selections-v1' : undefined,
  );
  if (r.reuse) assert.ok(['CC1', 'CC2'].includes(r.opponent));
  const local = r.swapped ? 'right' : 'left',
    other = r.swapped ? 'left' : 'right';
  assert.equal(r[local].profile, r.profile);
  assert.equal(r[other].profile, r.opponent);
  if (r.fault) {
    assert.equal(r.outcome, 'invalid');
    assert.equal(r.winner, 'invalid');
    return;
  }
  assert.ok(Number.isInteger(r.round) && r.round > 0 && r.round <= r.limit);
  assert.equal(r.counts.locks, r.round * 2);
  assert.equal(r.left.locks, r.round);
  assert.equal(r.right.locks, r.round);
  assert.ok(['win', 'loss', 'draw'].includes(r.outcome));
  assert.equal(r.winner, r.outcome === 'win' ? local : r.outcome === 'loss' ? other : 'draw');
  for (const k of [
    'nativeCpuMs',
    'solveCpuMs',
    'solveThreadMs',
    'nativeMs',
    'solveMs',
    'stopMs',
    'bootMs',
    'bootCpuMs',
    'matchCpuMs',
    'relayCpuMs',
    ...(r.reuse ? ['resetMs', 'pausedMs', 'shutdownMs', 'nativeWallMs', 'startupMs'] : []),
  ]) {
    assert.ok(Number.isFinite(r.audit[k]) && r.audit[k] >= 0, 'Missing timing ' + k);
  }
  if (r.reuse) {
    const { nativeWallMs, startupMs, pausedMs, nativeMs, shutdownMs, solveMs } = r.audit;
    assert.equal(r.protocol.requests, r.round);
    assert.ok(
      Number.isInteger(r.protocol.starts) && r.protocol.starts > 0 && r.protocol.starts <= r.round,
    );
    assert.equal(r.protocol.ponderWindowMs, 0);
    assert.ok(pausedMs >= r.protocol.replyToRequestMs && r.protocol.replyToRequestMs >= solveMs);
    assert.ok(Math.abs(nativeWallMs - startupMs - pausedMs - nativeMs - shutdownMs) < 1e-5);
  }
  for (const k of ['nativeOver', 'localOver']) {
    assert.ok(
      Number.isInteger(r.audit[k]) && r.audit[k] >= 0 && r.audit[k] <= r.round,
      'Bad overrun count',
    );
  }
}

function summarize(rows) {
  assert.ok(rows.length > 0 && rows.length % 2 === 0, 'Need complete seat pairs');
  const pairs = schedule(rows[0].seed, rows.length / 2);
  const config = configuration(rows[0]);
  const valid = [],
    scores = [],
    midpoint = [],
    lower = [],
    upper = [];
  const outcomes = { win: 0, draw: 0, loss: 0, invalid: 0 };
  const failures = {};
  let caps = 0;
  for (const [i, r] of rows.entries()) {
    assert.deepEqual([r.seed, r.swapped], pairs[i], 'Unexpected seat or seed');
    validate(r, config);
    outcomes[r.outcome]++;
    if (r.fault) {
      const k = r[r.fault.side]?.profile + ' · ' + r.fault.reason;
      failures[k] = (failures[k] ?? 0) + 1;
    } else if (r.outcome === 'draw' && r.left.status === 'cap' && r.right.status === 'cap') caps++;
    if (i % 2 === 0) continue;
    const pair = [rows[i - 1], r];
    const points = sum(pair, (g) => (g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0)) / 2;
    const invalid = sum(pair, (g) => Number(!!g.fault));
    lower.push(points);
    midpoint.push(points + invalid / 4);
    upper.push(points + invalid / 2);
    if (invalid) continue;
    scores.push(points);
    valid.push(...pair);
  }
  const stats = (seat) => {
    const games = valid.map((r) => r[r.swapped === seat ? 'right' : 'left']);
    return Object.fromEntries(
      ['attack', 'sent', 'canceled', 'received', 'locks'].map((k) => [k, sum(games, (g) => g[k])]),
    );
  };
  return {
    config,
    first: rows[0].seed,
    seeds: rows.length / 2,
    complete: scores.length,
    score: scores.length ? sum(scores) / scores.length : null,
    interval95: interval(scores),
    allSeeds: {
      invalidAsDraw: sum(midpoint) / midpoint.length,
      interval95: interval(midpoint),
      validGameTiming: timing(rows.filter((r) => !r.fault)),
    },
    outcomes,
    caps,
    simultaneous: outcomes.draw - caps,
    failures,
    range: [sum(lower) / lower.length, sum(upper) / upper.length],
    lower95: interval(lower),
    upper95: interval(upper),
    timing: timing(valid),
    ...(config.opponent === 'Sold' && {
      selections: Object.fromEntries(
        ['spent', 'recycled', 'newSelections', 'retained'].map((k) => [
          k,
          sum(valid, (r) => r.protocol[k]),
        ]),
      ),
    }),
    local: stats(true),
    opponent: stats(false),
  };
}

function main(args) {
  const { positionals, values: v } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      retained: { type: 'boolean' },
      ...Object.fromEntries(
        [
          'seed',
          'games',
          'opponent',
          'limit',
          'budget',
          'delay-us',
          'profile',
          'width',
          'selections',
        ].map((k) => [k, { type: 'string' }]),
      ),
    },
  });
  if (positionals.length !== 1)
    throw Error(
      'Use node bench/timed.cjs OUTPUT_DIR --opponent CC2 --seed 1 --games 2 --limit 350 --budget 2 --delay-us 1650 [--retained]',
    );
  if (positionals[0].endsWith('.gz')) {
    const data = gunzipSync(fs.readFileSync(positionals[0]))
      .toString()
      .trim()
      .split('\n')
      .map(JSON.parse);
    console.log(JSON.stringify(summarize(data), null, 2));
    return;
  }
  const output = resolve(positionals[0]);
  const sold = v.opponent === 'Sold';
  if (sold && v['delay-us'] !== undefined)
    throw Error('Sold uses --selections instead of --delay-us');
  if (!sold && !process.env.ZSPIN_NATIVE)
    throw Error('Set ZSPIN_NATIVE to the opponent executable');
  const native = fs.realpathSync(sold ? process.execPath : process.env.ZSPIN_NATIVE);
  const { options } = require('./arena.cjs');
  const o = options([
    '--profile',
    v.profile ?? 'Tempo',
    '--opponent',
    v.opponent ?? 'CC2',
    '--quality',
    'max',
    '--width',
    v.width ?? '128',
    '--depth',
    '6',
    '--limit',
    v.limit ?? '350',
    '--budget',
    v.budget ?? '2',
    '--seed',
    v.seed ?? '1',
    '--games',
    v.games ?? '1',
    ...(sold ? [] : ['--opponent-ms', '0']),
    ...(v.selections !== undefined ? ['--selections', v.selections] : []),
    '--trace',
    '--single',
    ...(v.retained ? ['--reuse'] : []),
  ]);
  const delayUs = sold ? 0 : Number(v['delay-us']);
  assert.ok(
    (o.reuse ? ['CC1', 'CC2'] : ['CC1', 'CC2', 'Lemon', 'Sold']).includes(o.opponent) &&
      o.budget > 0 &&
      Number.isInteger(delayUs) &&
      delayUs >= 0 &&
      delayUs <= 500000,
  );
  const cpu = fs.readFileSync('/proc/self/status', 'utf8').match(/^Cpus_allowed_list:\s*(.+)$/m)[1];
  assert.match(cpu, /^\d+$/, 'Choose one logical CPU with taskset -c');
  const jobs = schedule(o.seed, o.games);
  fs.mkdirSync(output, { recursive: true });
  const manifest = join(output, 'schedule.json');
  const settings = {
    ...o,
    delayUs,
    ...(sold && { sold: require('./timing/sold.cjs').inputs(sha).digests }),
    native: sha(native),
    cpu,
    wasm: sha(join(__dirname, '../wasm/z_spin_engine_bg.wasm')),
    code: [
      'arena.cjs',
      'replay.cjs',
      'timed.cjs',
      'tbp.cjs',
      'timing/game.cjs',
      ...(o.reuse
        ? ['timing/retained.sh', 'timing/retained.py']
        : ['timing/gate.py', 'timing/clock.sh']),
    ].map((p) => sha(join(__dirname, p))),
  };
  // Compare the same serialized settings on resume. Undefined options (e.g.
  // selections for native engines) do not survive the JSON round trip.
  const serialized = JSON.stringify(settings, null, 2) + '\n';
  if (fs.existsSync(manifest))
    assert.deepEqual(JSON.parse(fs.readFileSync(manifest, 'utf8')), JSON.parse(serialized));
  else fs.writeFileSync(manifest, serialized, { flag: 'wx' });
  const records = [];
  const archive = join(output, 'games.jsonl.gz');
  for (const [seed, swapped] of jobs) {
    const stem = join(output, seed + (swapped ? '-right' : '-left'));
    if (!whenDone(stem)) {
      if (fs.existsSync(archive)) throw Error('Missing seat in completed run at ' + stem);
      const child = spawnSync(
        process.execPath,
        [join(__dirname, 'timing/game.cjs'), stem, manifest, String(seed), String(swapped)],
        {
          stdio: 'inherit',
          env: { ...process.env, ZSPIN_NATIVE: native },
        },
      );
      if (child.error) throw child.error;
      if (child.status !== 0) throw Error('Verification or launcher failed at ' + stem);
      assert.ok(whenDone(stem), 'Missing completed game at ' + stem);
    }
    const row = JSON.parse(fs.readFileSync(stem + '.game.json', 'utf8'));
    assert.equal(row.reuse, o.reuse);
    assert.deepEqual([row.audit.gateSha256, row.audit.clockSha256], settings.code.slice(5));
    records.push(row);
    console.error(
      records.length + '/' + jobs.length,
      seed,
      swapped ? 'right' : 'left',
      row.outcome,
      row.round,
    );
  }
  const summary = summarize(records);
  const data = records.map((row) => JSON.stringify(row) + '\n').join('');
  if (fs.existsSync(archive)) assert.equal(gunzipSync(fs.readFileSync(archive)).toString(), data);
  else fs.writeFileSync(archive, gzipSync(data, { level: 9 }), { flag: 'wx' });
  console.log(JSON.stringify(summary, null, 2));
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { summarize, schedule, whenDone, interval };
