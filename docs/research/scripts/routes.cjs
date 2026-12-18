/** Re-run the unreachable Sold Slear cases or independently check saved poses. */
'use strict';
if (process.argv[2] === 'capture') process.env.ZSPIN_SPIN = 'preserve';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const { resolve } = require('node:path');
const { route, Protocol } = require('./cc2.cjs');
const { fromGame, fieldStats, diagram, write } = require('./replay.cjs');
const { GameState } = fromGame('./src/modules/state/GameState.ts');

function diagnose(state, move) {
  const { currentTetromino, heldTetromino, nextTetrominoQueue, canHold } = state;
  const board = diagram(state.board);
  const pose = { currentTetromino, heldTetromino, nextTetrominoQueue, canHold };
  function alternative(test, lift) {
    const r = route(state, test, true, lift);
    return r.fault ?? r.seq;
  }
  assert.equal(alternative(move, 0), 'unreachable');
  return {
    move,
    pose,
    board,
    height: fieldStats(state.board).max,
    anyFinish: alternative({ ...move, spin: 'none' }, 0),
    oneHigher: alternative(move, 1),
    twoHigher: alternative(move, 2),
  };
}

function cases(folder, phase) {
  // The archived match table consists solely of short labels, numbers and fingerprints.
  const raw = gunzipSync(readFileSync(resolve(folder, 'matches.csv.gz'))).toString('utf8');
  assert(!raw.includes('"'));
  const [header, ...lines] = raw.trimEnd().split('\n');
  const names = header.split(',');
  return lines
    .filter((line) => line.startsWith(phase + ','))
    .map((line) => {
      const fields = line.split(',');
      assert.equal(fields.length, names.length);
      return Object.fromEntries(names.map((name, i) => [name, fields[i]]));
    })
    .filter((r) => r.b_profile === 'Sold' && r.b_status === 'unreachable');
}

async function main() {
  const [action = 'check', folder = resolve(__dirname, '../evidence'), phase = 'sold'] =
    process.argv.slice(2);
  assert(['sold', 'challenge'].includes(phase));
  const rows = cases(folder, phase);
  assert.equal(rows.length, phase === 'sold' ? 25 : 27);
  if (action === 'check') {
    const data = readFileSync(
      resolve(folder, phase === 'sold' ? 'routes.jsonl' : 'challenge-routes.jsonl'),
      'utf8'
    )
      .trim()
      .split('\n')
      .map(JSON.parse);
    assert.equal(data.length, rows.length);
    for (const [i, { seed, swapped, selections, aDigest, bDigest, ...sample }] of data.entries()) {
      const r = rows[i];
      assert.deepEqual(
        [seed, swapped, selections, aDigest, bDigest],
        [+r.seed, r.swapped === 'True', +r.b_selections, r.a_digest, r.b_digest]
      );
      const state = Object.assign(new GameState(), sample.pose);
      state.board = Array.from({ length: 20 }, () => Array(10).fill(null)).concat(
        sample.board.map((row) => [...row].map((c) => (c === '.' ? null : c === 'g' ? 0x808080 : 1)))
      );
      assert.deepEqual(JSON.parse(JSON.stringify(diagnose(state, sample.move))), sample);
    }
    process.stderr.write('Rechecked all ' + data.length + ' unreachable suggestions.\n');
    return;
  }
  assert.equal(action, 'capture');
  Object.assign(process.env, {
    ZSPIN_SPIN: 'preserve',
    ZSPIN_REQUEST_MS: '0',
    ZSPIN_REUSE: 'no',
    ZSPIN_WIDTH: '48',
    ZSPIN_DEPTH: '6',
  });
  if (phase === 'challenge')
    process.env.ZSPIN_TACTICS = readFileSync(resolve(folder, 'tactics.json'), 'utf8');
  const { events, match } = require('./matches.cjs');
  for (const selections of new Set(rows.map((r) => +r.b_selections))) {
    process.env.ZSPIN_SELECTIONS = String(selections);
    const api = new Protocol(process.env.ZSPIN_SOLD, 'Sold Slear');
    events.set('Sold', api);
    try {
      await api.ready();
      for (const r of rows.filter((r) => +r.b_selections === selections)) {
        let result;
        api.onUnreachable = (state, move) => {
          result = diagnose(state, move);
        };
        const seed = +r.seed,
          swapped = r.swapped === 'True';
        const [left, right] = swapped ? ['Sold', r.a_profile] : [r.a_profile, 'Sold'];
        const game = await match(left, right, seed, +r.limit, r.rule, swapped);
        const aDigest = (swapped ? game.right : game.left).digest;
        const bDigest = (swapped ? game.left : game.right).digest;
        assert.deepEqual(
          [game.round, game.winner, aDigest, bDigest],
          [+r.round, 'invalid', r.a_digest, r.b_digest]
        );
        assert(result);
        write({ seed, swapped, selections, aDigest, bDigest, ...result });
      }
    } finally {
      api.close();
      events.clear();
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
