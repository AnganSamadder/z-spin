'use strict';
// Run the normal bench player and check events and accounting independently.
const { run } = require('./imports.cjs');
const { ids, path } = require('./reference.cjs');
const assert = require('node:assert/strict');
const scenarios = [
  ['battle', 'Tempo', 'Balanced', 0],
  ['battle', 'Tempo', 'Survival', 1],
  ['battle', 'Balanced', 'Tempo', 5],
  ['burst', 'Survival', null, 0],
  ['blind', 'Spin', null, 1],
  ['flood', 'Survival', null, 2],
  ['deep', 'Right', null, 1],
  ['pulse', 'Tempo', null, 1],
  ['surge', 'Center', null, 0],
  ['sprint', 'Spin', null, 0],
];
const summary = {
  games: 0,
  duels: 0,
  paired: 0,
  simultaneousAttacks: 0,
  crossing: 0,
  canceled: 0,
  locks: 0,
  commands: 0,
  spins: 0,
  rises: 0,
  terminals: {},
  alternatives: 0,
  spinDisagreement: 0,
};
for (let seed = 1; seed <= Number(process.argv[2] || 30); seed++) {
  for (const [mode, profile, opponent, previews] of scenarios) {
    const opts = {
      mode,
      profile,
      opponent,
      seed,
      previews,
      quality: process.argv[3] || 'fast',
      limit: 135,
      budget: 0,
    };
    const each = [
      { waiting: 0, prior: false },
      { waiting: 0, prior: false },
    ];
    const result = run({
      ...opts,
      trace: ({ turn, profile: who, input, analysis, commands, event: e }) => {
        const k = who === profile ? 0 : 1;
        const s = each[k];
        summary.locks++;
        summary.commands += commands.length;
        summary.spins += Number(e.lock.spin);
        summary.rises += Number(e.rise > 0);
        const expected = path(input, commands);
        assert.deepEqual(
          e.lock.cells.map((p) => p.y * 10 + p.x),
          expected.squares,
        );
        assert.equal(e.lock.spin, expected.spin);
        assert.equal(e.lock.perfectClear, expected.perfect);
        assert.deepEqual(e.lock.clearedRows, expected.clears);
        assert.equal(e.lock.scoreDelta, expected.scoreDelta);
        assert.equal(e.attack, expected.attack);
        const target = analysis.candidates.find(
          (t) =>
            t.type === e.lock.typeKey &&
            t.hold === (commands[0] === 'hold') &&
            t.lines === expected.lines &&
            ids(t).join() === expected.squares.join(),
        );
        assert.ok(target);
        if (target.spin !== expected.spin) {
          if (!summary.spinDisagreement++)
            console.log(
              JSON.stringify({ first: { ...opts, turn, who, target, commands, event: e } }),
            );
        }
        if (mode !== 'battle') return;
        const n = e.lock.clearedRows.length,
          b = e.lock.spin && !e.lock.perfectClear;
        const atk =
          n > 0
            ? (b ? 2 * n : [0, 0, 1, 2, 4][n]) +
              Number((b || n === 4) && s.prior) +
              6 * e.lock.perfectClear +
              Math.min(4, (e.lock.comboCount - 1) >> 1)
            : 0;
        if (n) s.prior = b || n === 4;
        assert.equal(atk, e.attack);
        assert.equal(input.incoming, s.waiting);
        assert.equal(e.canceled, Math.min(input.incoming, atk));
        assert.equal(e.sent, Math.max(0, atk - input.incoming));
        assert.equal(e.rise, n || e.status === 'hidden' || turn === opts.limit ? 0 : Math.min(6, input.incoming));
        s.waiting -= e.canceled + e.rise;
        s.sent = e.sent;
        s.attack = atk;
        summary.canceled += e.canceled;
        if (k === 1) {
          summary.paired++;
          summary.simultaneousAttacks += Number(each.every((v) => v.attack > 0));
          summary.crossing += Number(each.every((v) => v.sent > 0));
          for (const i of [0, 1]) each[i].waiting += each[1 - i].sent;
        }
      },
    });
    summary.games++;
    if (mode === 'battle') summary.duels++;
    assert.ok(!result.fault && result.winner !== 'fault', JSON.stringify(opts));
    for (const side of [result.left || result, result.right].filter(Boolean)) {
      summary.terminals[side.status] = (summary.terminals[side.status] || 0) + 1;
      summary.alternatives += side.alternatives;
      if (mode === 'battle') {
        assert.equal(side.sent + side.canceled, side.attack);
        assert.equal(
          side.received,
          side.canceled + side.risen + each[side.profile === profile ? 0 : 1].waiting,
        );
      }
    }
  }
}
console.log(JSON.stringify(summary));
