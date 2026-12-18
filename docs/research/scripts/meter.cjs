/** A hypothetical public warning. Never mix these numbers with blind play. */
'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { game, write, random, cells } = require('./replay.cjs');
const { observe, policy } = require('./beam.cjs');
const { route } = require('./cc2.cjs');
const { room } = require('./reserve.cjs');
const { forecast } = require(resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js'));
const keys = 'IOTSZJL';
const read = (name) => readFileSync(resolve(__dirname, '../evidence', name), 'utf8');
const costs = JSON.parse(read('chosen.json'));
const mark = (a) => [a.hold, a.move.location.type, cells(a.move.location.type, ...a.target)].join('/');
process.env.ZSPIN_TAIL = 'bag';

function player() {
  const original = policy('Survival', 24, 6, false, false, costs);
  let bag = 127,
    reveal = 6,
    now = 0,
    early = 0,
    retries = 0,
    extra = 0,
    first = null;
  return {
    decide(state, notice) {
      const normal = original.suggest(state);
      assert(!normal.fault, normal.fault);
      const s = observe(state);
      for (const k of s.queue.slice(-reveal)) {
        assert(bag & (1 << k));
        bag ^= 1 << k;
        if (!bag) bag = 127;
      }
      reveal = s.held < 0 && normal.hold ? 2 : 1;
      if (!notice || s.held < 0) return normal;
      const { after, amount, turn } = notice;
      if (!after && room(s, normal, amount)) return normal;
      retries++;
      const params = Int32Array.from([...costs, after, amount]);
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
        bag,
        false,
        params
      );
      extra += expanded;
      if (done <= after) return normal;
      const answer = route(state, {
        location: { type: keys[id] },
        localTarget: [x, y, r],
        hold: !!swap,
        spin: 'none',
      });
      assert(!answer.fault, answer.fault);
      if (!after) assert(room(s, answer, amount));
      if (mark(answer) === mark(normal)) return normal;
      if (first === null) first = turn;
      if (after) early++;
      else now++;
      return answer;
    },
    finish() {
      const { nodes } = original.finish();
      return { early, now, first, retries, extra, nodes: nodes + extra };
    },
  };
}

// Referee only. Mirror arrivals, then check the amounts against replay.cjs.
// The policy receives only a public countdown, never the seed or raw schedule.
async function run(seed, limit, lead) {
  const stream = random(Math.imul(seed, 0x741d25f9) ^ 0xcef06cf7);
  const gap = () => 5 + Math.floor(stream() * 11);
  const amounts = new Uint8Array(limit + 2);
  for (let t = gap(); t < limit; ) {
    const step = gap();
    amounts[t] = 1 + Math.floor(stream() * 7);
    t += step;
  }
  const bot = player();
  let cumulative = 0,
    notices = 0;
  const side = {
    suggest(state, turn, injected) {
      assert.equal(cumulative, injected);
      cumulative += amounts[turn];
      const after = amounts[turn] ? 0 : 1;
      const amount = amounts[turn + after];
      const show = after < lead && amount > 0;
      if (show) notices++;
      return bot.decide(state, show ? { turn, after, amount } : null);
    },
    finish: bot.finish,
  };
  const r = await game('Balanced', 'irregular', seed, limit, false, side);
  assert(['rise-out', 'cap', 'lock-out', 'block-out'].includes(r.status), r.status);
  if (r.status === 'lock-out') cumulative -= amounts[r.locks];
  assert.equal(r.grayIn, cumulative);
  assert.equal(r.locks, r.checked);
  assert.equal(r.different + r.missing, 0);
  const fields = [
    'seed',
    'initialQueue',
    'status',
    'locks',
    'lines',
    'checked',
    'different',
    'missing',
    'digest',
    'nodes',
    'extra',
    'retries',
    'early',
    'now',
    'first',
    'grayIn',
  ];
  return { lead, notices, ...Object.fromEntries(fields.map((k) => [k, r[k]])) };
}

async function main() {
  const [first = '190001', count = '256', mode = 'all'] = process.argv.slice(2);
  const check = mode === 'check';
  const prior = check ? read('last-marathon.jsonl').trim().split('\n').map(JSON.parse) : null;
  for (let seed = +first; seed < +first + +count; seed++) {
    const base = await run(seed, check ? 5000 : 2000, 0);
    if (check) {
      const saved = prior.find((p) => p.seed === seed);
      assert.equal(base.digest, saved.digest);
      assert.equal(base.locks, saved.locks);
      assert.equal(base.status, saved.status);
    }
    write(base);
    if (!check)
      for (const lead of [1, 2]) {
        const r = await run(seed, 2000, lead);
        if (!r.first) assert.equal(r.digest, base.digest);
        else if (lead === 1) {
          assert.equal(r.first, base.locks);
          assert(['rise-out', 'block-out'].includes(base.status));
          assert(r.locks > base.locks);
        }
        write(r);
      }
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
