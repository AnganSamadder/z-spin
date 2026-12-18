'use strict';
// Only these inputs are mounted alongside Node in the isolated F14 process.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');

function inputs(sha) {
  const { ZSPIN_S2_SOURCE: root, ZSPIN_S2_WASM: module } = process.env;
  assert.ok(root && module, 'Set ZSPIN_S2_SOURCE and ZSPIN_S2_WASM for Sold');
  const src = fs.realpathSync(join(root, 'src-js'));
  const shim = fs.realpathSync(join(__dirname, '../../../docs/research/scripts/sold.mjs'));
  const wasm = fs.realpathSync(module);
  const hash = createHash('sha256');
  for (const filename of fs.readdirSync(src, { recursive: true }).sort()) {
    const path = join(src, filename);
    const stat = fs.lstatSync(path);
    if (stat.isDirectory()) continue;
    assert.ok(stat.isFile(), 'Expected regular file in Sold source');
    hash.update(JSON.stringify([filename, sha(path)]));
  }
  return {
    mounts: { GATE_S2_SRC: src, GATE_S2_SHIM: shim, GATE_S2_WASM: wasm },
    digests: { js: hash.digest('hex'), shim: sha(shim), wasm: sha(wasm), runner: sha(__filename) },
  };
}

function validate(row) {
  assert.equal(row.opponentMs, undefined);
  assert.equal(row.audit.delayUs, 0);
  assert.equal(row.reuse, false);
  assert.ok([256, 512, 2048].includes(row.selections));
  for (const k of ['js', 'shim', 'wasm']) assert.match(row.audit.sold[k], /^[a-f0-9]{64}$/);
  if (row.fault) return;
  const p = row.protocol;
  assert.equal(p.requests, row.round);
  assert.equal(p.starts, row.round);
  assert.equal(p.spent, row.selections * row.round);
  assert.equal(p.newSelections + p.recycled, p.spent);
  assert.ok(Number.isInteger(p.retained) && p.retained >= 0 && p.retained <= row.round);
  assert.ok(
    Number.isInteger(p.recycled) && p.recycled >= 0 && p.recycled <= p.retained * row.selections,
  );
}

module.exports = { inputs, validate };
