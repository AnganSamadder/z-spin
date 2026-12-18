'use strict';
// Rebuild the set of one-drop goals on a second grid. The only shared
// geometric input is the published kick order. No solver scores enter.
const assert = require('node:assert/strict');
const { wasm, route } = require('./imports.cjs');
const { enumerate, path, fits, move, kinds, spawn, ids } = require('./reference.cjs');
const { Snapshot } = require('../../src/modules/wasm/Snapshot.ts');
const { scanFinishes } = require('../../src/modules/wasm/Finishes.ts');

function score(result) {
  const names = [];
  if (result.perfect) names.push('perfect');
  if (result.lines === 4) names.push('quad');
  if (result.spin) names.push('spin' + result.lines);
  if (result.twist) names.push('twist');
  return names;
}

function audit(count = 20000, seed = 282001) {
  let state = seed;
  function draw(n) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % n;
  }
  const stats = {
    count,
    seed,
    checks: 0,
    moved: 0,
    blockedHold: 0,
    locks: 0,
    offered: 0,
    holds: 0,
    commands: 0,
    goals: {},
  };
  const moves = [
    'move_left',
    'move_right',
    'rotate',
    'rotate_ccw',
    'rotate_180',
    'soft_drop',
    'move_down',
  ];
  function position(i) {
    const rows = new Uint16Array(40),
      garbage = new Uint16Array(40);
    const queue = Uint8Array.from({ length: 1 + (i % 6) }, () => draw(7));
    const pick = i % 11;
    if (pick <= 1) {
      // Remove one rotated piece from the bottom of a solid rectangle.
      const type = kinds[draw(7)];
      const p = { type, rotation: type === 'O' ? 0 : draw(4), x: 2 + draw(6), y: 34 };
      const low = Math.floor(ids(p).at(-1) / 10);
      const gap = 40 - low - 1;
      const empty = ids({ ...p, y: p.y + gap });
      rows.fill(1023, Math.floor(empty[0] / 10));
      for (const id of empty) rows[Math.floor(id / 10)] ^= 1 << id % 10;
      queue[0] = kinds.indexOf(type);
    } else if (pick <= 3) {
      const gap = 1 << draw(10);
      rows.fill(1023 ^ gap, 40 - (4 + draw(16)));
      queue[0] = pick === 2 ? 0 : 2;
    } else if (pick <= 5) {
      const masks =
        pick === 4 ? [64, 0, 959, 831, 32, 64] : [63, 63, 63, 63, 63, 127, 63, 959, 831, 959];
      rows.set(masks, 40 - masks.length);
      if (draw(2)) queue[0] = 2;
    } else {
      const gray = draw(13),
        level = 40 - gray - draw(21 - gray);
      for (let y = level; y < 40 - gray; y++)
        rows[y] = draw(4) ? draw(1023) : 1023 ^ (1 << draw(10));
      for (let y = 40 - gray; y < 40; y++) rows[y] = garbage[y] = 1023 ^ (1 << draw(10));
    }
    let p = spawn(kinds[queue[0]]);
    if (!fits(rows, p)) p = { ...p, y: 17 };
    const held = draw(8) - 1,
      canHold = !!draw(3);
    let rotated = false;
    const n = draw(15);
    for (let j = 0; j < n; j++) {
      const cmd = moves[draw(moves.length)];
      const next = move(rows, p, cmd);
      if (next) {
        p = next;
        rotated = cmd.startsWith('rotate');
      }
    }
    if (p.y !== spawn(p.type).y || p.x !== 4 || p.rotation !== 0) stats.moved++;
    const reserve = held === -1 ? queue[1] : held;
    if (canHold && reserve !== undefined && !fits(rows, spawn(kinds[reserve], held !== -1)))
      stats.blockedHold++;
    return {
      rows,
      garbage,
      queue,
      x: p.x,
      y: p.y,
      rotation: p.rotation,
      held,
      canHold,
      rotated,
      bag: 127,
      combo: 0,
      b2b: false,
      incoming: 0,
      lines: 0,
      warning: null,
    };
  }
  for (let i = 0; i < count; i++) {
    const obs = position(i);
    try {
      const locks = enumerate(obs, true);
      stats.locks += locks.length;
      const expected = new Set(locks.filter((c) => !c.hidden).flatMap(score));
      const { choices } = scanFinishes(wasm, obs);
      const actual = new Set();
      for (const choice of choices) {
        const trial = new Snapshot('zen', obs);
        const commands = route(trial.state, choice.target);
        assert.ok(commands);
        const check = path(obs, commands);
        assert.ok(!check.hidden);
        assert.deepEqual(score(check), choice.goals);
        for (const cmd of commands) assert.ok(trial.apply(cmd, 'engine'));
        const event = trial.last.lock;
        assert.equal(event.spin, check.spin);
        assert.equal(!!event.twist, check.twist);
        assert.equal(event.perfectClear, check.perfect);
        assert.equal(event.clearedRows.length, check.lines);
        assert.deepEqual(
          event.cells.map((c) => 10 * c.y + c.x),
          check.squares,
        );
        for (const name of choice.goals) actual.add(name);
        stats.offered++;
        stats.commands += commands.length;
        stats.holds += Number(choice.target.hold);
      }
      assert.deepEqual(actual, expected);
      for (const name of actual) stats.goals[name] = (stats.goals[name] || 0) + 1;
      stats.checks++;
    } catch (error) {
      console.error(
        JSON.stringify({ seed, i, obs }, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)),
      );
      throw error;
    }
  }
  return stats;
}
if (require.main === module)
  console.log(JSON.stringify(audit(...process.argv.slice(2).map(Number))));
module.exports = { audit };
