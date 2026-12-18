'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { referee } = require('./replay.cjs');
const { summarize, whenDone } = require('./timed.cjs');

// Exercise the actual Linux launcher with a deterministic four-turn opponent.
// J I Z L T S, then two consecutive Os across the bag boundary. Empty hold,
// filled hold, an ordinary single and (for CC2) a mandatory combo refresh.
const supported =
  process.platform === 'linux' &&
  spawnSync('bwrap', [
    '--unshare-user',
    '--unshare-pid',
    '--unshare-net',
    '--ro-bind',
    '/usr',
    '/usr',
    '--symlink',
    'usr/lib',
    '/lib',
    '--symlink',
    'usr/lib',
    '/lib64',
    '--',
    '/usr/bin/python3',
    '-IB',
    '-c',
    'pass',
  ]).status === 0 &&
  spawnSync('taskset', ['--version']).status === 0;
const linux = { skip: !supported && 'Needs Linux, taskset, Python 3 and usable Bubblewrap' };
const lines = (path) => fs.readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);

function fixture(t, opponent, last) {
  const out = fs.mkdtempSync(join(os.tmpdir(), 'zspin-retained-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const exe = join(out, 'bot');
  const name = opponent === 'CC1' ? 'Cold Clear' : 'Cold Clear 2';
  fs.writeFileSync(
    exe,
    `#!/usr/bin/python3 -I
import json, sys, threading, time
def say(**m):
    print(json.dumps(m), flush=True)
def think():
    while True:
        pass
sys.setswitchinterval(.0005)
threading.Thread(target=think, daemon=True).start()
say(type="info", name="${name}", version="fixture")
turn = 0
for line in sys.stdin:
    m = json.loads(line)
    if m["type"] == "rules":
        say(type="ready")
    if m["type"] == "suggest":
        kind, x = [("I",4), ("J",8), ("L",1), ("T",4)][turn]
        turn += 1
        if turn == 4:
            ${last}
        move = dict(location=dict(type=kind, x=x, y=0, orientation="north"), spin="none")
        say(type="suggestion", moves=[move])
    if m["type"] == "quit":
        end = time.process_time() + .008
        while time.process_time() < end:
            pass
        break
`,
    { mode: 0o700 },
  );
  const cpu = fs.readFileSync('/proc/self/status', 'utf8').match(/^Cpus_allowed_list:\s*(\d+)/m)[1];
  const run = () => {
    const child = spawnSync(
      'taskset',
      [
        '-c',
        cpu,
        process.execPath,
        join(__dirname, 'timed.cjs'),
        out,
        '--retained',
        '--opponent',
        opponent,
        '--limit',
        '4',
        '--seed',
        '345765',
        '--budget',
        '2',
        '--delay-us',
        '1000',
      ],
      { env: { ...process.env, ZSPIN_NATIVE: exe }, encoding: 'utf8', timeout: 30000 },
    );
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  };
  const summary = run();
  const inspect = (seat) => {
    const stem = join(out, '345765-' + seat);
    assert.ok(whenDone(stem));
    return [
      lines(stem + '.game.json')[0],
      lines(stem + '.trace.jsonl'),
      lines(stem + '.wire.jsonl'),
    ];
  };
  return { out, summary, run, left: inspect('left'), right: inspect('right') };
}

test('retained CC2 binds exact updates, pauses and final CPU to both seats', linux, (t) => {
  const { out, summary, left, right } = fixture(t, 'CC2', 'pass');
  assert.equal(summary.complete, 1);
  assert.equal(summary.config.clockMode, 'retained-v1');
  for (const [r, trace, wire] of [left, right]) {
    assert.equal(r.round, 4);
    assert.equal(r.protocol.starts, 2);
    assert.equal(r.protocol.ponderWindowMs, 0);
    assert.ok(r.audit.pausedMs >= r.audit.solveMs);
    // This worker never idles voluntarily. Its CPU must fit entirely in the
    // measured active windows, even across the longest local search.
    for (const [i, event] of wire.slice(1, -1).entries()) {
      assert.ok(wire[i + 2].pausedMs >= trace[2 * i + 1].searchMs);
      const wall = event.delayMs + event.replyMs + event.stopMs + event.resetMs;
      assert.ok(event.cpuMs - wire[i].cpuMs <= wall + 0.1);
    }
    const last = wire.at(-2);
    assert.ok(r.audit.nativeCpuMs - last.cpuMs >= 7.9, 'charge the final shutdown');
    assert.deepEqual(
      wire[2].messages.map((m) => m.piece ?? m.type),
      ['play', 'O', 'O', 'suggest'],
    );
    assert.deepEqual(
      wire[3].messages.map((m) => m.piece ?? m.type),
      ['play', 'J', 'suggest'],
    );
    assert.deepEqual(
      wire[4].messages.map((m) => m.type),
      ['stop', 'rules', 'start', 'suggest'],
    );
    assert.ok(wire[4].resetMs > 0);
    const start = wire[4].messages[2];
    assert.equal(start.combo, 1);
    assert.equal(start.hold, 'Z');
    assert.equal(start.board.flat().filter(Boolean).length, 2);
    assert.deepEqual(referee(r, trace, wire), { counts: r.counts, turns: r.turns });
  }
  for (const edit of [
    (w) => (w[0].rules.seed = 1),
    (w) => (w[1].messages[0].incoming = 0),
    (w) => w[1].messages[0].randomizer.bag_state.pop(),
    (w) => (w[2].messages[0].move.hold = true),
    (w) => Object.assign(w[2].messages[0].move.location, { orientation: 'south', x: 5 }), // same cells
    (w) => (w[2].messages[0].move.spin = 'full'),
    (w) => w[2].messages.splice(1, 1),
    (w) => w[2].messages.reverse(),
    (w) => (w[3].messages[1].piece = 'T'),
    (w) => w[3].messages.push({ type: 'new_piece', piece: 'J' }),
    (w) => w[4].messages.shift(),
    (w) => (w[4].messages = w[3].messages),
    (w) => (w[4].messages[1].randomizer = 'unknown'),
    (w) => (w[4].resetMs = 0),
    (w) => (w[4].messages[2].board[0][2] = null),
    (w) => (w[4].messages[2].hold = 'T'),
    (w) => (w[4].messages[2].combo = 0),
    (w) => (w[4].messages[2].back_to_back = true),
    (w) => w[4].messages[2].queue.reverse(),
    (w) => (w[2].reply = w[1].reply),
    (w) => w[2].turn++,
    (w) => w[2].pausedMs++,
    (w) => (w[2].stopMs = -1),
    (w) => (w[2].cpuMs = -1),
    (w) => w.at(-1).userMs++,
    (w) => w.at(-1).messages.pop(),
    (w) => w.pop(),
  ]) {
    const copy = structuredClone(left);
    edit(copy[2]);
    assert.throws(() => referee(...copy), String(edit));
  }
  for (const edit of [
    (r) => (r.reuse = false),
    (r) => delete r.audit.clockMode,
    (r) => r.protocol.ponderWindowMs++,
    (r) => r.audit.nativeWallMs++,
    (r) => (r.audit.pausedMs = 0),
  ]) {
    const copy = structuredClone(right[0]);
    edit(copy);
    assert.throws(() => summarize([left[0], copy]), String(edit));
  }
  const stem = join(out, '345765-left');
  const replay = () =>
    spawnSync(
      process.execPath,
      [
        join(__dirname, 'replay.cjs'),
        join(out, 'games.jsonl.gz'),
        '--seat',
        'left',
        '--trace',
        stem + '.trace.jsonl',
        '--wire',
        stem + '.wire.jsonl',
      ],
      { encoding: 'utf8' },
    );
  const checked = replay();
  assert.equal(checked.status, 0, checked.stderr);
  fs.appendFileSync(stem + '.wire.jsonl', '\n');
  assert.match(replay().stderr, /Changed evidence/);
  assert.throws(() => whenDone(stem), /Changed native inputs/);
});

test('retained CC1 preserves invalids and verifies their last play', linux, (t) => {
  const { out, summary, run, left, right } = fixture(
    t,
    'CC1',
    'say(type="suggestion", moves=[]); continue',
  );
  assert.equal(summary.complete, 0);
  assert.deepEqual(summary.failures, { 'CC1 · No suggestion': 2 });
  assert.deepEqual(summary.range, [0, 1]);
  assert.equal(summary.timing.matched, false);
  assert.deepEqual(run(), summary);
  for (const [r, trace, wire] of [left, right]) {
    assert.equal(r.round, 3);
    assert.equal(r.fault.turn, 4);
    assert.equal(r.outcome, 'invalid');
    // A complete but empty suggestion still leaves a responsive engine.
    // Finish the protocol before hashing its final clock sample.
    const end = wire.at(-1);
    assert.equal(end.event, 'exit');
    assert.deepEqual(end.messages, [{ type: 'stop' }, { type: 'quit' }]);
    assert.equal(r.audit.nativeCpuMs, end.userMs + end.systemMs);
    assert.equal(r.audit.nativeExitCode, 0);
    assert.deepEqual(
      wire[4].messages.map((m) => m.type),
      ['play', 'new_piece', 'suggest'],
    );
    referee(r, trace, wire);
    wire[4].messages[0].move.location.x++;
    assert.throws(() => referee(r, trace, wire));
  }
  const stem = join(out, '345765-right');
  for (const suffix of ['.wire.jsonl', '.trace.jsonl', '.game.json']) fs.unlinkSync(stem + suffix);
  assert.throws(run, /Missing seat in completed run/);
  assert.equal(whenDone(stem), false);
});

test(
  'an early native exit records its CPU and last attempted input without scoring it',
  linux,
  (t) => {
    const { summary, left, right } = fixture(t, 'CC2', 'sys.exit(7)');
    assert.equal(summary.outcomes.invalid, 2);
    for (const [r, trace, wire] of [left, right]) {
      assert.equal(r.round, 3);
      assert.equal(r.audit.nativeExitCode, 7);
      assert.ok(r.audit.nativeCpuMs > 0);
      assert.equal(wire[4].event, 'exit');
      referee(r, trace, wire);
      wire[4].messages[2].combo++;
      assert.throws(() => referee(r, trace, wire));
    }
  },
);

test(
  'Sold records the exact snapshot, budget, inherited work and runtime for both seats',
  linux,
  (t) => {
    const dir = fs.mkdtempSync(join(os.tmpdir(), 'zspin-sold-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, 'src-js');
    const out = join(dir, 'study');
    const wasm = join(dir, 'test.wasm');
    fs.mkdirSync(src);
    fs.writeFileSync(wasm, Buffer.from('0061736d01000000', 'hex'));
    // The real adapter and real engine launch a toy session with known answers.
    fs.writeFileSync(
      join(src, 'champion-identity.mjs'),
      'export const createChampionBaseProfile = () => ({ budget: { selections: 2048 } });',
    );
    fs.writeFileSync(
      join(src, 's2-f14-compat-browser.mjs'),
      `
    export const F14_COMPAT_RULESET_ID = 'fixture', assertF14Response = () => {},
      tbpBoardToCells = board => board, f14DecisionFromCanonical = state => ({ start: { board: state.board.cells } }),
      createF14DecideRequest = ({start}, profile, {generation}) => ({
        start, generation, selector: { incoming: {pendingRows: 0} }
      });
  `,
    );
    const engine = join(src, 'cc2-wasm-engine.mjs');
    fs.writeFileSync(
      engine,
      `
    export const createCc2WasmSession = () => {
      let turn = 0;
      return { decideF14({request, profile}) {
        const [type,x] = [['I',4], ['J',8], ['L',1], ['T',4]][turn++];
        if (turn !== request.generation) throw Error("lost session");
        const n = profile.budget.selections;
        return {
          selectedMove: { location: {type,x,y:0,orientation:'north'}, spin:'none' },
          selectedPlacement: {usedHold: turn <= 2}, status:'move',
          search:{requestedSelections:n,actualSelections:n,reuse:{credited:turn-1,reused:turn>1}}
        };
      }};
    };
  `,
    );
    const cpu = fs
      .readFileSync('/proc/self/status', 'utf8')
      .match(/^Cpus_allowed_list:\s*(\d+)/m)[1];
    const run = (...extra) =>
      spawnSync(
        'taskset',
        [
          '-c',
          cpu,
          process.execPath,
          join(__dirname, 'timed.cjs'),
          out,
          '--opponent',
          'Sold',
          '--seed',
          '345765',
          '--limit',
          '4',
          '--budget',
          '2',
          '--selections',
          '512',
          ...extra,
        ],
        {
          env: { ...process.env, ZSPIN_S2_SOURCE: dir, ZSPIN_S2_WASM: wasm },
          encoding: 'utf8',
          timeout: 30000,
        },
      );
    const child = run();
    assert.equal(child.status, 0, child.stderr);
    const report = JSON.parse(child.stdout);
    assert.equal(report.complete, 1);
    assert.equal(report.config.selections, 512);
    assert.equal(report.config.clockMode, 'selections-v1');
    assert.equal(report.timing.decisions, 8);
    assert.equal(report.selections.newSelections, 4084);
    const rows = ['left', 'right'].map((side) => {
      const stem = join(out, '345765-' + side);
      assert.ok(whenDone(stem));
      const [r] = lines(stem + '.game.json');
      const wire = lines(stem + '.wire.jsonl');
      const trace = lines(stem + '.trace.jsonl');
      assert.equal(r.protocol.recycled, 6);
      assert.ok(r.audit.nativeCpuMs > 0);
      assert.equal(r.selections, 512);
      assert.deepEqual(referee(r, trace, wire), { counts: r.counts, turns: r.turns });
      for (const change of [
        (g, _, w) => w[2].delayMs++,
        (g, _, w) => w[3].stopMs++,
        (g, _, w) => w.at(-1).userMs++,
        (g, _, w) => w.at(-1).code++,
        (g) => g.audit.solveCpuMs++,
        (g) => g.audit.nativeOver++,
        (g) => g.protocol.starts--,
      ]) {
        const args = structuredClone([r, trace, wire]);
        change(...args);
        assert.throws(() => referee(...args), String(change));
      }
      wire[2].start.turn++;
      assert.throws(() => referee(r, trace, wire));
      wire[2].start.turn--;
      trace.find((row) => row.reply).reply.move_info.recycled++;
      assert.throws(() => referee(r, trace, wire));
      return r;
    });
    assert.equal(run().stdout, child.stdout);
    for (const edit of [
      (r) => (r.selections = 256),
      (r) => (r.audit.sold.js = 'other'),
      (r) => (r.audit.sold.shim = 'other'),
      (r) => (r.audit.sold.wasm = 'other'),
      (r) => r.protocol.newSelections++,
      (r) => r.protocol.recycled--,
      (r) => r.protocol.spent++,
      (r) => r.audit.delayUs++,
      (r) => (r.reuse = true),
    ]) {
      const copy = structuredClone(rows);
      edit(copy[1]);
      assert.throws(() => summarize(copy), String(edit));
    }
    assert.notEqual(run('--delay-us', '2000').status, 0);
    fs.appendFileSync(engine, '\n');
    assert.notEqual(run().status, 0);
  },
);
