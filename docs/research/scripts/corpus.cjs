/** Capture pinned states and the same route/scoring functions used by the CLI. */
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { game, write, fromGame, cells, fieldStats } = require('./replay.cjs');
const { policy, observe } = require('./beam.cjs');
const { route } = require('./cc2.cjs');
const { features, continuation, candidates, scoreCandidates } = require('./rank.cjs');
const ts = fromGame('typescript');
function commonjs(name) {
  const text = fs.readFileSync(fromGame.resolve('./src/' + name + '.ts'), 'utf8');
  return ts.transpileModule(text, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}
async function main() {
  const danger = process.argv[2] === 'danger';
  const samples = [];
  function gather(state, scenario, bag) {
    const s = observe(state);
    const {
      currentTetromino,
      heldTetromino,
      nextTetrominoQueue,
      board,
      comboCount,
      backToBackActive,
      canHold,
    } = state;
    samples.push({
      ...s,
      scenario,
      bag,
      rows: Array.from(s.rows),
      queue: Array.from(s.queue),
      state: {
        currentTetromino: { ...currentTetromino },
        heldTetromino,
        nextTetrominoQueue: nextTetrominoQueue.slice(),
        board: board.map((row) => row.slice()),
        comboCount,
        backToBackActive,
        canHold,
      },
    });
  }
  const scenarios = danger ? ['irregular'] : ['clean', 'dig10', 'dig16', 'storm'];
  for (const scenario of scenarios) {
    for (let seed = danger ? 71 : 51; seed <= (danger ? 100 : 66); seed++) {
      const actor = policy('Survival', 6, 3, false);
      const turns = scenario.startsWith('dig') ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 5, 9, 13, 17, 21, 25, 29];
      let caught = 0,
        bag = 127,
        reveal = 6;
      const advisor = {
        suggest(state, turn) {
          const visible = observe(state);
          for (const k of visible.queue.slice(-reveal)) {
            assert(bag & (1 << k));
            bag ^= 1 << k;
            if (!bag) bag = 127;
          }
          const high = danger && fieldStats(state.board).max >= 17 && samples.length < 64 && caught < 8;
          if (high || (!danger && turns.includes(turn))) {
            gather(state, scenario, bag);
            caught++;
          }
          const action = actor.suggest(state);
          reveal = visible.held < 0 && action.hold ? 2 : 1;
          return action;
        },
        finish: actor.finish,
      };
      await game('Balanced', scenario, seed, danger ? 1000 : turns.at(-1), false, advisor);
      if (danger && samples.length === 64) break;
    }
  }
  assert.equal(samples.length, danger ? 64 : 512);
  write({
    samples,
    sources: [commonjs('constants'), commonjs('modules/state/GameState'), commonjs('modules/logic/Physics')],
    functions: [cells, fieldStats, observe, route, features, continuation, candidates, scoreCandidates].map(
      String
    ),
  });
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
