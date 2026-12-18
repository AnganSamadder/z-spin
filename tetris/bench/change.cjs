#!/usr/bin/env node
// Estimate a change on identical seeds. Each seed contains two seats in
// each condition. Report complete groups and the effect of including failures.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { gunzipSync } = require('node:zlib');
const { interval, summarize } = require('./timed.cjs');

function blocks(rows, allowWidth) {
  const timed = rows[0]?.audit !== undefined;
  // First require a single consistent configuration throughout each arm.
  let config;
  let width;
  if (timed) {
    const { wasmSha256, ...settings } = summarize(rows).config;
    if (allowWidth) {
      width = settings.width;
      assert.ok(Number.isInteger(width) && width >= 1 && width <= 128, 'Invalid search width');
      delete settings.width;
    }
    config = settings;
  } else {
    assert.ok(!allowWidth, '--allow-width is only for timed opponent games');
    const { mode, profile, quality, limit, previews, pace, newSha, oldSha, newWidth, oldWidth } =
      require('./selfplay.cjs').analyze(rows);
    config = { mode, profile, quality, limit, previews, pace, newSha, oldSha, newWidth, oldWidth };
  }
  const bySeed = new Map();
  for (const row of rows) {
    const pair = bySeed.get(row.seed) ?? { score: 0, missing: 0 };
    if (row.fault) pair.missing += 0.5;
    else if (row.winner === 'draw') pair.score += 0.25;
    else if (row.winner === (row.swapped ? 'right' : 'left')) pair.score += 0.5;
    bySeed.set(row.seed, pair);
  }
  return { config, bySeed, width };
}

const mean = (xs) => (xs.length ? xs.reduce((sum, x) => sum + x, 0) / xs.length : null);

function pairedChange(before, after, { allowWidth = false } = {}) {
  const a = blocks(before, allowWidth),
    b = blocks(after, allowWidth);
  assert.deepEqual(a.config, b.config, 'Unmatched settings');
  assert.equal(a.bySeed.size, b.bySeed.size, 'Different sample sizes');
  const changes = [],
    midpoint = [],
    low = [],
    high = [];
  for (const [seed, old] of [...a.bySeed].sort(([x], [y]) => x - y)) {
    const next = b.bySeed.get(seed);
    assert.ok(next, 'Missing seed ' + seed);
    const diff = next.score - old.score;
    // Assigning all failed games to the baseline and none to the candidate
    // gives the lower bound. The opposite assignment gives the upper bound.
    low.push(diff - old.missing);
    high.push(diff + next.missing);
    midpoint.push(diff + (next.missing - old.missing) / 2);
    if (!next.missing && !old.missing) changes.push(diff);
  }
  return {
    ...(allowWidth && { widths: { before: a.width, after: b.width } }),
    seeds: a.bySeed.size,
    complete: changes.length,
    change: mean(changes),
    interval95: interval(changes),
    allSeeds: { invalidAsDraw: mean(midpoint), interval95: interval(midpoint) },
    range: [mean(low), mean(high)],
    lower95: interval(low),
    upper95: interval(high),
  };
}

if (require.main === module) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'allow-width': { type: 'boolean' } },
  });
  assert.equal(positionals.length, 2, 'Provide before and after archives');
  const read = (path) => {
    const raw = fs.readFileSync(path);
    return (path.endsWith('.gz') ? gunzipSync(raw) : raw)
      .toString()
      .trim()
      .split('\n')
      .map(JSON.parse);
  };
  const report = pairedChange(read(positionals[0]), read(positionals[1]), {
    allowWidth: values['allow-width'],
  });
  console.log(JSON.stringify(report, null, 2));
}

module.exports = { pairedChange };
