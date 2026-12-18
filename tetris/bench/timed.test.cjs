'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { summarize, schedule, whenDone } = require('./timed.cjs');

const sample = (seed, swapped, outcome = 'win') => {
  const local = swapped ? 'right' : 'left',
    other = swapped ? 'left' : 'right';
  const profile = 'Tempo',
    opponent = 'CC2',
    limit = 200;
  return {
    seed,
    swapped,
    profile,
    opponent,
    limit,
    outcome,
    mode: 'battle',
    quality: 'max',
    budget: 2,
    width: 128,
    depth: 6,
    previews: 5,
    node: 'test',
    wasmSha256: 'build',
    meter: false,
    reuse: false,
    opponentMs: 0,
    round: limit,
    winner: outcome === 'win' ? local : outcome === 'loss' ? other : outcome,
    elapsedMs: 1000,
    counts: { locks: 400, paidSpins: 30, holds: 120, rises: 7, attacks: 14 },
    audit: {
      delayUs: 1650,
      binarySha256: 'opponent',
      hostCpu: '19',
      nativeCpuMs: 398,
      solveCpuMs: 400,
      nativeMs: 395,
      solveMs: 411,
      solveThreadMs: 399,
      nativeOver: 40,
      localOver: 184,
      stopMs: 1,
      bootMs: 120,
      matchCpuMs: 800,
      bootCpuMs: 155,
      relayCpuMs: 41,
    },
    [local]: {
      profile,
      status: 'cap',
      locks: limit,
      interrupted: 23,
      sent: 9,
      attack: 11,
      canceled: 2,
      received: 1,
    },
    [other]: {
      profile: opponent,
      status: 'cap',
      locks: limit,
      sent: 1,
      attack: 3,
      canceled: 2,
      received: 9,
    },
    ...(outcome === 'invalid' ? { fault: { turn: 200, reason: 'No proposal', side: other } } : {}),
  };
};

test('seat order alternates, exactly two games per seed and both games stay in the same block', () => {
  assert.deepEqual(schedule(20, 3), [
    [20, false],
    [20, true],
    [21, true],
    [21, false],
    [22, false],
    [22, true],
  ]);
  for (const [start, n] of [
    [1, 0],
    [1, 0.5],
    [-1, 1],
    [4294967295, 2],
  ])
    assert.throws(() => schedule(start, n));
});

test('keep invalids in both bounds and score only complete pairs in the primary estimate', () => {
  const games = [
    sample(20, false),
    sample(20, true, 'loss'),
    sample(21, true, 'win'),
    sample(21, false, 'draw'),
    sample(22, false, 'invalid'),
    sample(22, true, 'loss'),
  ];
  const r = summarize(games);
  assert.equal(r.seeds, 3);
  assert.equal(r.complete, 2);
  assert.equal(r.score, 0.625);
  assert.deepEqual(r.interval95, [0.5, 0.75]);
  assert.deepEqual(r.outcomes, { win: 2, draw: 1, loss: 2, invalid: 1 });
  assert.equal(r.range[0], 2.5 / 6);
  assert.equal(r.range[1], 3.5 / 6);
  assert.equal(r.timing.decisions, 800);
  assert.ok(r.timing.matched);
  assert.equal(r.timing.cpuRatio, 398 / 400);
  assert.equal(r.timing.wallRatio, 395 / 411);
  assert.equal(r.allSeeds.invalidAsDraw, 0.5);
  assert.deepEqual(r.allSeeds.interval95, [0.25, 0.75]);
  assert.equal(r.allSeeds.validGameTiming.decisions, 1000);
  assert.equal(r.allSeeds.validGameTiming.cpuRatio, 398 / 400);
  games[0].audit.nativeCpuMs = 1;
  assert.equal(summarize(games).timing.matched, false);
  const allBad = summarize([sample(1, false, 'invalid'), sample(1, true, 'invalid')]);
  assert.equal(allBad.score, null);
  assert.deepEqual(allBad.range, [0, 1]);
  assert.equal(allBad.timing.matched, false);
  assert.equal(allBad.allSeeds.invalidAsDraw, 0.5);
  assert.deepEqual(allBad.allSeeds.interval95, [0.5, 0.5]);
  assert.deepEqual(allBad.allSeeds.validGameTiming, { decisions: 0, matched: false });
});

test('a missing seat, a mixed batch or a bad clock cannot pass the cost checks', () => {
  for (const edit of [
    (rows) => rows.pop(),
    (rows) => rows.reverse(),
    (rows) => rows[1].seed++,
    (rows) => (rows[2].swapped = false),
    (rows) => (rows[2].opponent = 'CC1'),
    (rows) => (rows[0].audit.hostCpu = '12'),
    (rows) => (rows[0].audit.binarySha256 = 'abc'),
    (rows) => (rows[2].reuse = true),
    (rows) => rows[0].audit.delayUs++,
    (rows) => (rows[0].quality = 'fast'),
    (rows) => (rows[3].wasmSha256 = 'other'),
    (rows) => rows[0].counts.locks--,
    (rows) => (rows[0].audit.nativeMs = Infinity),
    (rows) => (rows[0].audit.solveCpuMs = -0.1),
    (rows) => (rows[2].audit.nativeOver = 201),
  ]) {
    const rows = schedule(1, 2).map(([seed, swapped]) => sample(seed, swapped));
    edit(rows);
    assert.throws(() => summarize(rows), String(edit));
  }
});

test('finished results retain immutable per-seat files and incomplete attempts do not replay silently', () => {
  const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zspin-round-'));
  try {
    const stem = path.join(dir, 'start');
    assert.equal(whenDone(stem), false);
    fs.writeFileSync(stem + '.wire.jsonl', '');
    assert.throws(() => whenDone(stem), /incomplete/i);
    fs.writeFileSync(stem + '.trace.jsonl', '');
    const empty = require('node:crypto').createHash('sha256').digest('hex');
    fs.writeFileSync(
      stem + '.game.json',
      JSON.stringify({ audit: { traceSha256: empty, wireSha256: empty } }),
    );
    assert.equal(whenDone(stem), true);
    fs.writeFileSync(stem + '.trace.jsonl', 'replacement');
    assert.throws(() => whenDone(stem), /Changed trace/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('paired build comparisons use all four games together and retain invalid sensitivity', () => {
  const { pairedChange } = require('./change.cjs');
  const a = schedule(59, 3).map(([seed, side]) =>
    sample(seed, side, seed === 61 && !side ? 'invalid' : seed === 59 ? 'loss' : 'win'),
  );
  const b = schedule(59, 3).map(([seed, side]) => ({
    ...sample(seed, side, seed === 61 && side ? 'invalid' : seed === 60 ? 'draw' : 'win'),
    wasmSha256: 'new',
  }));
  const report = pairedChange(a, b);
  assert.equal(report.complete, 2);
  assert.equal(report.change, 0.25);
  assert.deepEqual(report.interval95, [-0.5, 1]);
  assert.deepEqual(report.range, [0, 1 / 3]);
  assert.throws(() => pairedChange(a, b.slice(2)));
  assert.throws(() =>
    pairedChange(
      a,
      b.map((row) => ({ ...row, quality: 'strong' })),
    ),
  );
  assert.throws(() =>
    pairedChange(
      a,
      b.map((row) => ({ ...row, seed: row.seed + 1 })),
    ),
  );
  const faults = b.slice(4);
  const unknown = pairedChange(faults, faults);
  assert.equal(unknown.change, null);
  assert.equal(unknown.interval95, null);
  assert.deepEqual(unknown.range, [-0.5, 0.5]);
});

test('comparing timed widths is explicit and still binds both clocks, builds and seats', () => {
  const { pairedChange } = require('./change.cjs');
  const before = schedule(13, 2).map(([seed, side]) => sample(seed, side, 'loss'));
  const after = before.map(({ seed, swapped }) => ({
    ...sample(seed, swapped, seed === 13 && !swapped ? 'invalid' : 'win'),
    wasmSha256: 'trial',
    width: 80,
  }));
  assert.throws(() => pairedChange(before, after), /Unmatched settings/);
  const allow = { allowWidth: true };
  const report = pairedChange(before, after, allow);
  assert.deepEqual(report.widths, { before: 128, after: 80 });
  assert.equal(report.complete, 1);
  assert.equal(report.change, 1);
  assert.deepEqual(report.allSeeds, { invalidAsDraw: 0.875, interval95: [0.75, 1] });
  assert.deepEqual(report.range, [0.75, 1]);
  for (const width of [0, -1, 129, 1.5, undefined]) {
    assert.throws(() =>
      pairedChange(
        before,
        after.map((r) => ({ ...r, width })),
        allow,
      ),
    );
  }
  assert.throws(() =>
    pairedChange(
      before,
      after.map((r) => ({ ...r, budget: 3 })),
      allow,
    ),
  );
  assert.throws(() =>
    pairedChange(
      before,
      after.map((r) => ({ ...r, depth: 5 })),
      allow,
    ),
  );
  assert.throws(() =>
    pairedChange(
      before,
      after.map((r) => ({ ...r, audit: { ...r.audit, delayUs: 1900 } })),
      allow,
    ),
  );
  assert.throws(() =>
    pairedChange(
      before,
      after.map((r, i) => (i ? r : { ...r, width: 127 })),
      allow,
    ),
  );
  assert.throws(() =>
    pairedChange(
      before,
      after.map((r) => ({ ...r, seed: r.seed + 1 })),
      allow,
    ),
  );
});
