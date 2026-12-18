/** Public-history headroom test. Run with the reserve build in ZSPIN_WASM. */
'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { game, write } = require('./replay.cjs');
const { observe, policy } = require('./beam.cjs');
const { route } = require('./cc2.cjs');
const { forecast, verify_lock, verify_spawn } = require(resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js'));
const keys = 'IOTSZJL';
const costs = JSON.parse(readFileSync(resolve(__dirname, '../evidence/chosen.json'), 'utf8'));
const arms = { control: [0, 0], seven: [7, 5], five: [5, 5], late: [7, 12] };
process.env.ZSPIN_TAIL = 'bag';

function room(s, move, amount) {
  assert(s.held >= 0);
  const board = new Uint32Array(40);
  board.set(s.rows, 20);
  const result = verify_lock(board, keys.indexOf(move.move.location.type), ...move.target);
  const after = result.subarray(3);
  if (result[0] || after.subarray(20, 20 + amount).some((r) => r !== 0)) return false;
  // All hypothetical garbage sits well below the spawn. No hole draws.
  const projected = new Uint32Array(40);
  projected.set(after.subarray(amount));
  return !!verify_spawn(projected, s.queue[1], false)[3];
}
function guard(arm) {
  const [reserve, start] = arms[arm];
  const params = Int32Array.from([...costs, 0, reserve]);
  const original = policy('Survival', 24, 6, false, false, costs);
  let mask = 127,
    reveal = 6,
    last = 0,
    prior = 0;
  let eligible = 0,
    unsafe = 0,
    changed = 0,
    extra = 0,
    t0 = null;
  return {
    suggest(state, turn, injected) {
      const normal = original.suggest(state);
      assert(!normal.fault, normal.fault);
      if (!reserve) return normal;
      const s = observe(state);
      if (prior !== injected) {
        last = turn - 1;
        prior = injected;
      }
      for (const k of s.queue.slice(-reveal)) {
        assert(mask & (1 << k));
        mask ^= 1 << k;
        if (!mask) mask = 127;
      }
      reveal = s.held < 0 && normal.hold ? 2 : 1;
      if (s.held < 0 || turn - last < start) return normal;
      eligible++;
      if (room(s, normal, reserve)) return normal;
      unsafe++;
      const [id, x, y, r, swap, expanded, done] = forecast(
        s.rows,
        s.queue,
        s.x,
        s.y,
        s.rotation,
        s.held,
        s.canHold,
        s.gray,
        24,
        mask,
        false,
        params
      );
      extra += expanded;
      if (!done) return normal;
      const answer = route(state, {
        location: { type: keys[id] },
        localTarget: [x, y, r],
        hold: !!swap,
        spin: 'none',
      });
      assert(!answer.fault, answer.fault);
      assert(room(s, answer, reserve));
      if (!changed) t0 = turn;
      changed++;
      return answer;
    },
    finish() {
      const { nodes } = original.finish();
      return { arm, eligible, unsafe, changed, t0, nodes: nodes + extra, extra };
    },
  };
}
async function main() {
  const [first = '170001', count = '256', mode = 'all'] = process.argv.slice(2);
  const check = mode === 'check';
  const prior = check
    ? readFileSync(resolve(__dirname, '../evidence/last-marathon.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map(JSON.parse)
    : null;
  for (let seed = +first; seed < +first + +count; seed++)
    for (const arm of check ? ['control'] : mode === 'all' ? Object.keys(arms) : [mode]) {
      const r = await game('Balanced', 'irregular', seed, check ? 5000 : 2000, false, guard(arm));
      assert(['rise-out', 'cap', 'lock-out', 'block-out'].includes(r.status), r.status);
      assert.equal(r.locks, r.checked);
      assert.equal(r.different + r.missing, 0);
      if (check) {
        const saved = prior.find((p) => p.seed === seed);
        assert.equal(r.digest, saved.digest);
        assert.equal(r.locks, saved.locks);
        assert.equal(r.status, saved.status);
      }
      const fields = [
        'seed',
        'arm',
        'initialQueue',
        'status',
        'locks',
        'lines',
        'checked',
        'different',
        'missing',
        'digest',
        'eligible',
        'unsafe',
        'changed',
        't0',
        'nodes',
        'extra',
      ];
      write(Object.fromEntries(fields.map((k) => [k, r[k]])));
    }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { room };
