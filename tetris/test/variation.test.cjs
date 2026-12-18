const test = require('node:test');
const assert = require('node:assert/strict');
const wasm = require('./wasm.cjs');
const { Round } = require('../src/modules/logic/Round.ts');
const { observe, strength, requestArgs, solve, FAST } = require('../src/modules/wasm/Planner.ts');

test('a hint includes the selected public line, with the ordinary decision unchanged', () => {
  for (const mode of ['zen', 'torrent', 'dig', 'deep', 'blind', 'climb', 'battle']) {
    const game = new Round(mode, 1276136);
    for (const profile of ['Survival', 'Spin', 'Tempo', 'Finesse', 'Combo', 'Twist']) {
      const search = { ...strength(profile, 'strong', mode, profile, 5), reuse: false };
      const input = observe(game, 5);
      const args = [input.rows, input.garbage, input.queue, requestArgs(input, profile, search), 0];
      const decision = wasm.plan(...args);
      const projected = wasm.plan_line(...args);
      const held = decision[18] !== 0;
      assert.equal(projected[0], decision[1]);
      assert.ok(projected[0] >= 2 && projected[0] <= 6 - Number(held));
      assert.deepEqual(projected.slice(1, 8), decision.slice(14, 21));
      assert.deepEqual(projected.slice(1 + 7 * projected[0]), decision);
      const answer = solve(wasm, input, profile, { ...search, showLine: true });
      assert.equal(answer.line.length, projected[0]);
      assert.deepEqual(answer.line[0], answer.candidates[0]);
      assert.equal(solve(wasm, input, profile, search).line, undefined);
    }
  }
});

test('the line stops at available pieces and never emits a partial layer or a sampled draw', () => {
  const game = new Round('zen', 501);
  for (const previews of [0, 1, 2, 3, 4, 5]) {
    const input = observe(game, previews);
    const profile = 'Survival';
    const search = strength(profile, 'max', 'burst', profile, previews);
    for (const policy of [FAST, search]) {
      const args = requestArgs(input, profile, policy);
      for (const limit of [0, 0.001]) {
        const variation = wasm.plan_line(input.rows, input.garbage, input.queue, args, limit);
        const n = variation[0];
        const main = variation.subarray(1 + n * 7);
        assert.equal(n, main[1]);
        assert.ok(n >= 1 && n <= Math.min(policy.depth, Math.max(1, previews)));
        assert.deepEqual(variation.subarray(1, 8), main.slice(14, 21));
      }
      assert.equal(wasm.plan_line(input.rows, input.garbage, input.queue, args, NaN).length, 0);
      assert.equal(wasm.plan_line(input.rows, input.garbage, new Uint8Array(), args, 0).length, 0);
    }
  }
});

const { Pilot } = require('../src/modules/wasm/Pilot.ts');
const { Match } = require('../src/modules/logic/Match.ts');
const { projectLine } = require('../src/modules/wasm/Proof.ts');
function request(match, profile = 'Survival', previews = 5) {
  const sent = [];
  const pilot = new Pilot(
    (job) => sent.push(job),
    () => 0,
  );
  pilot.start(match, 0, { profile, previews, quality: 'strong', pps: 5 }, 'hint', 0);
  const job = sent[0];
  const analysis = solve(wasm, job.input, job.profile, job.search);
  pilot.receive({ id: job.id, done: true, analysis }, 1);
  assert.ok(pilot.ready);
  return { pilot, sent, proof: pilot.ready };
}
function playFirst(match, pilot) {
  const cmd = pilot.ready.commands[0];
  const result = match.act(0, cmd, 'player');
  assert.ok(result === 'moved' || result === 'locked');
  pilot.follow(cmd, result);
  return result;
}

test('reading a plan spends no inputs and opting in guides the same legal placements, one key at a time', () => {
  for (const [i, profile] of [
    'Survival',
    'Tempo',
    'Spin',
    'Twist',
    'Right',
    'Center',
    'Combo',
    'Finesse',
  ].entries()) {
    const match = new Match('zen', 1555801 + i);
    const { pilot, sent, proof } = request(match, profile);
    const planned = projectLine(proof);
    assert.equal(planned.length, 5);
    assert.ok(!match.actions.length);
    assert.ok(pilot.followLine(proof));
    assert.ok(!match.actions.length);
    assert.equal(pilot.hintCount, 1);
    for (const [index, step] of planned.entries()) {
      const piece = index + 1;
      assert.deepEqual(pilot.ready.analysis.following, { step: piece, count: 5 });
      assert.deepEqual(pilot.ready.input.rows, step.before);
      for (const cmd of step.commands) {
        assert.equal(pilot.ready.commands[0], cmd);
        playFirst(match, pilot);
      }
      assert.equal(match.lockCount, piece);
      assert.equal(match.rounds[0].last.lock.typeKey, step.target.type);
    }
    assert.ok(!pilot.busy);
    assert.equal(sent.length, 1);
    assert.ok(match.actions.every((action) => action[2] === 'player'));
    assert.ok(!pilot.followLine(proof));
  }
});

test('only the current first choice can lead a line, and a stale or unreachable tail is never offered', () => {
  const m = new Match('zen', 1555803);
  const { proof, pilot } = request(m);
  const steps = projectLine(proof);
  assert.ok(steps.length > 1);
  if (pilot.hintCount > 1) {
    assert.ok(pilot.cycleHint());
    assert.deepEqual(projectLine(pilot.ready), []);
    assert.ok(!pilot.followLine(proof));
    assert.ok(pilot.selectHint(proof));
  }
  const line = proof.analysis.line.slice();
  line[1] = { ...line[1], x: 91 };
  assert.ok(projectLine({ ...proof, analysis: { ...proof.analysis, line } }).length <= 1);
  m.act(0, 'move_left', 'player');
  assert.ok(!pilot.followLine(proof));
});

test('a hidden wave cancels the guide without telling it the future', () => {
  let hit = false;
  for (let seed = 1555810; seed <= 1555850 && !hit; seed++) {
    const match = new Match('blind', seed);
    for (let i = 0; i < 4; i++) match.act(0, 'hard_drop', 'player');
    const { pilot, proof } = request(match);
    assert.equal(proof.input.warning, null);
    assert.ok(pilot.followLine(proof));
    let attempts = 0;
    while (pilot.ready) {
      assert.ok(attempts++ < 80);
      const result = playFirst(match, pilot);
      if (result === 'locked' && match.rounds[0].last.rise) {
        assert.ok(!pilot.ready);
        if (match.lockCount < 9 && !match.ended) hit = true;
        break;
      }
    }
  }
  assert.ok(hit);
});

test('deeper Survival placements can earn real spin credit without changing a single cell', () => {
  const { traceLine } = require('../src/modules/wasm/Escape.ts');
  // Free play 1555003 after 107 Twist locks. Future tucks in Survival
  // represent cells. The route that reaches this T also earns a double.
  const input = observe(new Round('zen', 1), 5);
  input.rows.set([4, 4, 4, 71, 967, 903, 983], 33);
  input.queue.set([6, 1, 2, 3, 6, 2]);
  Object.assign(input, { held: 4, lines: 40, bag: 59, x: 4, y: 20 });
  const line = [
    { type: 'Z', x: 3, y: 38, rotation: 1, hold: true, spin: false, lines: 0 },
    { type: 'O', x: 0, y: 34, rotation: 0, hold: false, spin: false, lines: 0 },
    { type: 'T', x: 5, y: 38, rotation: 1, hold: false, spin: false, lines: 2 },
  ];
  const { path, game } = traceLine(input, line, { mode: 'zen', legacyKicks: false });
  assert.equal(path.length, 3);
  assert.equal(path[2].target.spin, true);
  assert.equal(game.last.lock.spin, true);
  assert.equal(line[2].spin, false);
  assert.equal(
    traceLine(input, line).path.length,
    2,
    'pressure witnesses must still match exactly',
  );
  assert.equal(
    traceLine({ ...input, warning: { in: 2, rows: 3 } }, line, { mode: 'zen', legacyKicks: false })
      .path.length,
    2,
  );
});

test('a two-piece deduction works with no previews and cannot leak the next bag', () => {
  const m = new Match('zen', 1555003);
  m.act(0, 'hold', 'player');
  for (let i = 0; i < 4; i++) m.act(0, 'hard_drop', 'player');
  const { pilot, proof } = request(m, 'Survival', 0);
  const steps = projectLine(proof);
  assert.equal(steps.length, 2);
  const input = proof.input;
  assert.equal(input.queue.length, 1);
  assert.ok(proof.analysis.deduced);
  const real = m.rounds[0].state.nextTetrominoQueue;
  const hidden = real.splice(0, real.length);
  assert.deepEqual(projectLine(proof), steps);
  real.push(...hidden);
  assert.ok(pilot.followLine(proof));
  while (pilot.ready) playFirst(m, pilot);
  assert.equal(m.lockCount, 6);
});

test('a hypothetical two-piece pressure check can move a one-piece public warning back', () => {
  const { witness, probe } = require('../src/modules/wasm/Escape.ts');
  const input = { ...observe(new Round('zen', 54), 5), warning: { in: 1, rows: 2 } };
  const result = probe(wasm, input);
  assert.equal(witness(input, result.pair, result.two).length, 2);
});
test('single piece lessons and opponents never offer a static practice plan', () => {
  for (const mode of ['triple', 'battle', 'rush']) {
    const m = new Match(mode, 1555991);
    const { proof, pilot, sent } = request(m, mode === 'triple' ? 'Spin' : 'Survival');
    assert.ok(!sent[0].search.showLine);
    assert.deepEqual(projectLine(proof), []);
    assert.ok(!pilot.followLine(proof));
  }
});

test('the guide can survive late replies but never advances after a different drop', () => {
  const m = new Match('zen', 1555801);
  const { proof, pilot, sent } = request(m);
  assert.ok(pilot.followLine(proof));
  const selected = pilot.ready;
  pilot.fail('a discarded worker stopped');
  pilot.receive({ id: sent[0].id, done: true, analysis: { ...proof.analysis, candidates: [] } }, 6);
  assert.equal(pilot.ready, selected);
  assert.equal(pilot.failure, '');
  assert.equal(m.act(0, 'move_to_right', 'player'), 'moved');
  pilot.follow('move_to_right', 'moved');
  assert.ok(pilot.ready.commands.length > 1);
  pilot.follow('hard_drop', m.act(0, 'hard_drop', 'player'));
  assert.ok(!pilot.busy);
  assert.equal(m.lockCount, 1);
  assert.equal(m.actions.length, 2);
});
