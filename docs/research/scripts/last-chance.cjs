/**
 * Look backwards from actual failures. Can another legal lock, or another
 * pair of locks, keep the player alive through that same turn? This oracle
 * has hindsight about the rise. It never advises the policy being measured.
 */
'use strict';
const assert = require('node:assert/strict');
const { game, fromGame, fieldStats, write, cells } = require('./replay.cjs');
const { clone, locks } = require('./ceiling.cjs');
const { policy } = require('./beam.cjs');
const { Physics } = fromGame('./src/modules/logic/Physics.ts');

function mark(p, swap) {
  return [swap, p.typeKey, cells(p.typeKey, p.x, p.y, p.rotation)].join('/');
}

function* legal(g) {
  const seen = new Set();
  for (const swap of [false, true]) {
    if (swap && !g.canHold) continue;
    const s = clone(g);
    if (swap && new Physics(s).performHold().gameOver) continue;
    for (const pose of locks(s, 0)) {
      const key = mark(pose, swap);
      if (seen.has(key)) continue;
      seen.add(key);
      const h = clone(s);
      h.currentTetromino = { ...pose };
      const result = new Physics(h).lockTetromino();
      yield { h, key, lost: result.gameOver, lines: result.clearedLines };
    }
  }
}

function next(a, n, known) {
  if (a.lost) return null;
  const h = clone(a.h);
  if (n) {
    if (known) {
      h.board.splice(0, n);
      h.board.push(...known.map((row) => row.slice()));
    } else {
      // At the terminal lock, only the number matters. The new bottom
      // rows cannot change hidden occupancy or touch the spawn region.
      assert(n <= 7);
      h.addCheeseLines(n);
    }
    if (h.board.slice(0, 20).some((row) => row.some((v) => v !== null))) return null;
  }
  h.currentTetromino = null;
  return new Physics(h).spawnNewTetromino().success ? h : null;
}

function inspect(history, r) {
  const [penultimate, last] = history;
  const incoming = r.grayIn - last.injected;
  const prev = last.injected - penultimate.injected;
  const known = prev ? last.state.board.slice(-prev) : null;
  const { max, gray, holes } = fieldStats(last.state.board);
  const common = {
    seed: r.seed,
    digest: r.digest,
    status: r.status,
    locks: r.locks,
    max,
    gray,
    holes,
    incoming,
    prev,
  };
  if (r.status === 'cap') return common;
  assert(['block-out', 'rise-out', 'lock-out'].includes(r.status));
  assert(incoming >= 0 && incoming <= 7 && prev >= 0 && prev <= 7);
  const chosen = mark(
    {
      typeKey: last.advice.move.location.type,
      x: last.advice.target[0],
      y: last.advice.target[1],
      rotation: last.advice.target[2],
    },
    last.advice.hold
  );
  let alternatives = 0,
    safe = 0,
    without = 0,
    seen = false,
    example;
  for (const a of legal(last.state)) {
    alternatives++;
    const lives = !!next(a, incoming);
    if (a.key === chosen) {
      seen = true;
      assert(!lives, 'The terminal lock would have survived');
    }
    if (lives) {
      safe++;
      example ??= a.key;
    }
    if (next(a, 0)) without++;
  }
  assert(seen, 'The tested landing is missing from the physics enumeration');
  let two = !!safe;
  if (!two) {
    outer: for (const a of legal(penultimate.state)) {
      const g = next(a, prev, known);
      if (!g) continue;
      for (const b of legal(g)) {
        if (next(b, incoming)) {
          two = true;
          example = a.key + ' then ' + b.key;
          break outer;
        }
      }
    }
  }
  return { ...common, alternatives, safe, without, two, chosen, example };
}

async function main() {
  const [scenario = 'irregular', start = '90001', count = '256', cap = '1000', width = '12', depth = '5'] =
    process.argv.slice(2);
  for (let seed = +start; seed < +start + +count; seed++) {
    const planner = policy(
      'Survival',
      +width,
      +depth,
      false,
      false,
      JSON.parse(process.env.ZSPIN_WEIGHTS || '[]')
    );
    const history = [];
    const player = {
      suggest(state, turn, injected) {
        const advice = planner.suggest(state);
        history.push({ state: clone(state), injected, advice });
        if (history.length > 2) history.shift();
        return advice;
      },
      finish: planner.finish,
    };
    const r = await game('Balanced', scenario, seed, +cap, false, player);
    assert.equal(history.length, 2);
    write(inspect(history, r));
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
