'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Match, Replay } = require('../src/modules/logic/Match.ts');
const { compareDrops } = require('../src/modules/wasm/Landings.ts');
const { RESCUES } = require('../src/modules/logic/Puzzles.ts');
const { observe, solve, strength } = require('../src/modules/wasm/Planner.ts');
const { prove } = require('../src/modules/wasm/Proof.ts');
const { Book } = require('../src/modules/state/Records.ts');
const { enumerate, kinds } = require('./oracle/reference.cjs');
const wasm = require('./wasm.cjs');
const cases = require('./fixtures/only-move.json');
const key = ({ hold, squares }) => Number(hold) + ' ' + squares.join(',');

test('each bonus wave leaves just one legal landing, including the next spawn', () => {
  assert.equal(RESCUES.length, 12 + cases.length);
  for (const [i, c] of cases.entries()) {
    const { seed, wave, queue, hold, opening, gray, choices, winner, commands } = c;
    const m = new Match('rescue', seed);
    const g = m.rounds[0];
    assert.equal(g.challenge.number, i + 13);
    assert.equal(g.seed, seed);
    assert(g.untimed);
    const view = observe(g, 5);
    assert.equal(view.escape, true);
    assert.equal(Array.from(view.queue, (id) => kinds[id]).join(''), queue);
    assert.equal(kinds[view.held], hold);
    assert.deepEqual([...view.rows.slice(20)], opening);
    assert.deepEqual(
      [...view.garbage.slice(20)],
      opening.map((row, j) => (j >= 20 - gray ? row : 0)),
    );
    assert.deepEqual(view.warning, { in: 1, rows: wave });
    const placements = new Map(enumerate(view).map((p) => [key(p), p]));
    assert.equal(placements.size, choices);
    assert.deepEqual([...placements.values()].filter((p) => p.guaranteed).map(key), [winner]);
    // A taller wave is genuinely impossible on these boards.
    assert(!enumerate({ ...view, warning: { in: 1, rows: wave + 1 } }).some((p) => p.guaranteed));
    for (const cmd of commands) assert.notEqual(m.act(0, cmd, 'player'), 'stale');
    assert.equal(g.status, 'cleared');
    assert.equal(g.last.rise, wave);
    assert.equal(g.last.index, 1);
    const film = Replay.read(m.export());
    assert.equal(film.seek(film.length).fingerprint(), m.fingerprint());
    // Exercise every route in the replay tool with the puzzle's actual rise.
    const scan = compareDrops(film, 1);
    let step = scan.next();
    while (!step.done) step = scan.next();
    const { options, safe } = step.value;
    assert.equal(options.length, choices);
    assert.equal(safe, 1);
    for (const drop of options) {
      const id = key({ hold: drop.hold, squares: drop.cells });
      const reference = placements.get(id);
      assert(reference);
      assert.equal(drop.safe, reference.guaranteed);
      assert.equal(drop.lines, reference.lines);
      assert.equal(drop.recorded, id === winner);
      placements.delete(id);
    }
    assert.equal(placements.size, 0);
  }
});

test('every strength demonstrates the unique save and progress stays separate', () => {
  let saved;
  const store = {
    getItem: () => saved ?? null,
    setItem: (_, v) => {
      saved = v;
    },
  };
  const seedSet = new Set(RESCUES.slice(12).map((p) => p.seed));
  assert.equal(seedSet.size, cases.length);
  for (const { seed, winner } of cases) {
    assert.equal(new Book(store).puzzleStatus(seed), undefined);
    for (const quality of ['quick', 'strong', 'max']) {
      const match = new Match('rescue', seed),
        g = match.rounds[0],
        s = observe(g, 5);
      const decision = solve(
        wasm,
        s,
        'Survival',
        strength('Survival', quality, 'rescue', 'Survival', 5),
      );
      const proof = prove(g, s, decision);
      assert(proof);
      assert.equal(proof.target, decision.candidates[0]);
      const squares = proof.result.lock.cells.map(({ x, y }) => 10 * y + x);
      assert.equal(key({ squares, hold: proof.target.hold }), winner);
      for (const i of proof.commands.keys()) {
        assert.equal(
          match.act(0, proof.commands[i], 'engine', proof, i),
          i === proof.commands.length - 1 ? 'locked' : 'moved',
        );
      }
      assert.equal(g.status, 'cleared');
      assert.equal(match.lockCount, 1);
      new Book(store).keep(match, true);
    }
    assert.equal(new Book(store).puzzleStatus(seed), 'assisted');
  }
  assert.equal(new Book(store).puzzleStatus(160048), undefined);
});
