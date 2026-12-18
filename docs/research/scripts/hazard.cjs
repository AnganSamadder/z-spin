/** Estimate first-packet risk without seeing future arrivals. See hazard-plan.md. */
'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { game, write, fromGame, random } = require('./replay.cjs');
const { observe } = require('./beam.cjs');
const { route } = require('./cc2.cjs');
const { forecast, check_hazard } = require(resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js'));
const keys = 'IOTSZJL';
const costs = JSON.parse(readFileSync(resolve(__dirname, '../evidence/chosen.json'), 'utf8'));
assert.equal(costs[0], 1088);
const arms = [0, 8, 2, 32];

function player(price) {
  const params = Int32Array.from([...costs, 1, price * costs[0]]);
  let mask = 127,
    reveal = 6,
    prior = 0,
    last = 0,
    nodes = 0;
  return {
    suggest(state, turn, injected) {
      if (prior !== injected) {
        last = turn - 1;
        prior = injected;
      }
      params[10] = turn - last;
      assert(params[10] >= 1 && params[10] <= 15);
      const s = observe(state);
      for (const k of s.queue.slice(-reveal)) {
        assert(mask & (1 << k));
        mask ^= 1 << k;
        if (!mask) mask = 127;
      }
      const [id, x, y, r, swap, expanded] = forecast(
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
      reveal = s.held < 0 && swap ? 2 : 1;
      nodes += expanded;
      const answer = route(state, {
        location: { type: keys[id] },
        localTarget: [x, y, r],
        hold: !!swap,
        spin: 'none',
      });
      assert(!answer.fault, answer.fault);
      return answer;
    },
    finish() {
      return { price, nodes };
    },
  };
}

// Cross-check each lift on an independently constructed grid with the actual
// game rules. No WASM spawn masks are used for the expected result.
function check() {
  const { GameState } = fromGame('./src/modules/state/GameState.ts');
  const { Physics } = fromGame('./src/modules/logic/Physics.ts');
  const rng = random(426710);
  Math.random = random(11901);
  let tests = 0,
    positive = 0,
    blocked = 0,
    overflow = 0;
  for (let k = 0; k < 128; k++) {
    const rows = new Uint32Array(40);
    for (let y = 20 + (k % 13); y < 40; y++) rows[y] = 1 + Math.floor(rng() * 1022);
    const counts = [];
    for (const typeKey of keys) {
      let bad = 0;
      for (let lift = 1; lift <= 7; lift++) {
        const s = new GameState();
        s.board = Array.from(rows, (row) =>
          Array.from({ length: 10 }, (_, x) => (row & (1 << x) ? 1 : null))
        );
        s.nextTetrominoQueue = [{ typeKey }, ...[...keys].map((typeKey) => ({ typeKey }))];
        s.addCheeseLines(lift);
        if (s.board.slice(0, 20).some((row) => row.some((v) => v !== null))) {
          bad++;
          overflow++;
        } else if (!new Physics(s).spawnNewTetromino().success) {
          bad++;
          blocked++;
        }
      }
      counts.push(bad);
    }
    for (let next = -1; next <= 6; next++)
      for (let age = 1; age <= 15; age++)
        for (let step = 0; step < 6; step++) {
          const bag = 1 + Math.floor(rng() * 127);
          const draws = next < 0 ? counts.filter((_, i) => bag & (1 << i)) : [counts[next]];
          const bad = draws.reduce((a, b) => a + b, 0);
          const dates = Array.from({ length: 11 }, (_, i) => i + 5).filter((t) => t >= age);
          for (const multiplier of arms) {
            const price = costs[0] * multiplier;
            const expect = dates.includes(age + step)
              ? Math.round((bad * price) / (dates.length * 7 * draws.length))
              : 0;
            assert.equal(check_hazard(rows, next, bag, age, step, price), expect);
            tests++;
            if (expect > 0) positive++;
          }
        }
  }
  assert(overflow > 0 && blocked > 0 && positive > 0);
  write({ boards: 128, lifts: 128 * 7 * 7, overflow, blocked, tests, positive });
}
async function main() {
  const [first = '180001', count = '256', mode = 'all'] = process.argv.slice(2);
  if (first === 'verify') return check();
  const test = mode === 'check';
  const long = mode === 'long';
  const prior = test
    ? readFileSync(resolve(__dirname, '../evidence/last-marathon.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map(JSON.parse)
    : null;
  for (let seed = +first; seed < +first + +count; seed++)
    for (const price of test ? [0] : long ? [0, 2] : mode === 'all' ? arms : [+mode]) {
      const r = await game('Balanced', 'irregular', seed, test || long ? 5000 : 2000, false, player(price));
      assert(['rise-out', 'cap', 'lock-out', 'block-out'].includes(r.status), r.status);
      assert.equal(r.locks, r.checked);
      assert.equal(r.different + r.missing, 0);
      if (test) {
        const saved = prior.find((p) => p.seed === seed);
        assert.equal(r.digest, saved.digest);
        assert.equal(r.locks, saved.locks);
        assert.equal(r.status, saved.status);
      }
      const fields = [
        'seed',
        'price',
        'initialQueue',
        'status',
        'locks',
        'lines',
        'checked',
        'different',
        'missing',
        'digest',
        'nodes',
      ];
      write(Object.fromEntries(fields.map((k) => [k, r[k]])));
    }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
