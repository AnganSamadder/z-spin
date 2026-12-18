/** Replay the first recorded two-turn escape with hindsight. This driver cannot
 * be used to estimate a live policy's score. See rescue-plan.md. */
'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { game, cells, write, diagram, fieldStats } = require('./replay.cjs');
const { policy } = require('./beam.cjs');
const { route } = require('./cc2.cjs');
const evidence = resolve(__dirname, '../evidence');
const read = (path) => readFileSync(resolve(evidence, path), 'utf8');
const weights = JSON.parse(read('chosen.json'));
const records = read('last-marathon.jsonl')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.two);
assert.equal(records.length, 51);
process.env.ZSPIN_TAIL = 'bag';
function substitute(state, label) {
  const [held, type, goal] = label.split('/');
  assert(held === 'true' || held === 'false');
  // Each intervention comes after the first hold. A full swap and a no-hold
  // move each reveal exactly one new queue entry and keep the bag tracker valid.
  assert(state.heldTetromino);
  const hold = held === 'true';
  assert.equal(type, hold ? state.heldTetromino.typeKey : state.currentTetromino.typeKey);
  for (let y = 18; y < 40; y++)
    for (let x = -2; x <= 11; x++)
      for (let r = 0; r < 4; r++) {
        if (cells(type, x, y, r) !== goal) continue;
        const move = { location: { type }, localTarget: [x, y, r], hold, spin: 'none' };
        const answer = route(state, move);
        assert(!answer.fault, answer.fault);
        assert.equal(cells(type, ...answer.target), goal);
        return answer;
      }
  throw Error('Missing anchor for ' + label);
}
const describe = (advice) =>
  [advice.hold, advice.move.location.type, cells(advice.move.location.type, ...advice.target)].join('/');
async function run(trial) {
  const first = trial.locks - Number(!trial.safe);
  const choices = trial.example.split(' then ');
  assert.equal(choices.length, trial.locks - first + 1);
  const planner = policy('Survival', 24, 6, false, false, weights);
  const moves = [];
  let nextLive = false;
  const player = {
    suggest(state, turn) {
      const usual = planner.suggest(state);
      if (turn === trial.locks + 1) nextLive = true;
      if (turn < first || turn > trial.locks) return usual;
      if (trial.safe) assert.equal(describe(usual), trial.chosen);
      const chosen = substitute(state, choices[turn - first]);
      const row = {
        turn,
        normal: describe(usual),
        choice: describe(chosen),
        seq: (chosen.hold ? 'hold,' : '') + chosen.seq,
      };
      if (trial.seed === 160002) {
        row.before = diagram(state.board);
        row.held = state.heldTetromino.typeKey;
        row.active = state.currentTetromino.typeKey;
        row.queue = state.nextTetrominoQueue.map((e) => e.typeKey).join('');
        row.height = fieldStats(state.board).max;
      }
      moves.push(row);
      return chosen;
    },
    finish: planner.finish,
  };
  const result = await game('Balanced', 'irregular', trial.seed, 5000, false, player);
  assert(nextLive || (trial.locks === 5000 && result.status === 'cap'));
  assert.equal(result.checked, result.locks);
  assert.equal(moves.map((v) => v.choice).join(' then '), trial.example);
  assert(result.different === 0 && result.missing === 0);
  assert(['cap', 'rise-out', 'lock-out', 'block-out'].includes(result.status));
  const { seed, status, digest, locks } = result;
  write({
    seed,
    original: trial.digest,
    lostAt: trial.locks,
    locks,
    extra: locks - trial.locks,
    status,
    digest,
    moves,
  });
}
async function main() {
  const start = Number(process.argv[2] || 160001),
    end = Number(process.argv[3] || 160128);
  for (const trial of records) if (trial.seed >= start && trial.seed <= end) await run(trial);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
