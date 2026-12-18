// This module is filled by browser.py, then run in an isolated headless tab.
let experiment, finalists;
const fitted = new Int32Array(INSERT_FITTED);
const keys = 'IOTSZJL';
const kind = (p) => (p == null ? -1 : keys.indexOf(p.typeKey));
const empty = new Int32Array();
const assert = (v) => {
  if (!v) throw Error('Invalid benchmark state');
};
assert.equal = (a, b) => assert(a === b);
assert.deepEqual = (a, b) => assert(a.length === b.length && a.every((v, i) => v === b[i]));

const sources = {};
function load(name, body) {
  const exports = {};
  body(exports, (path) => sources[path]);
  sources[name] = exports;
}
INSERT_MODULES;
const { TETROMINOES } = sources['../../constants'];
const { GameState } = sources['../state/GameState'];
const { Physics } = sources['physics'];
INSERT_FUNCTIONS;
const learned = scoreCandidates(INSERT_WEIGHTS);
const teacher = scoreCandidates(null);
const samples = INSERT_STATES.map((s) => ({
  ...s,
  state: Object.assign(new GameState(), s.state),
  rows: new Uint32Array(s.rows),
  queue: new Int32Array(s.queue),
  flat: new Int32Array(s.rows.flatMap((m) => Array.from({ length: 10 }, (_, i) => (m >> i) & 1))),
}));
const equivalent = {
  fast3: 'path3',
  fast5: 'path5',
  fast6: 'path6',
  fastTempo: 'tempo',
  fastWide: 'wide',
  fastLearned: 'learned',
  fastTeacher: 'teacher',
  fast96: 'max96',
  fastTail: 'tail',
  quiet: 'stock',
};
const groups = [
  'stock',
  'quiet',
  'guard',
  'rows-guard',
  'choose3',
  'path3',
  'learned',
  'teacher',
  'path5',
  'path6',
  'tempo',
  'wide',
  'fast3',
  'fast5',
  'fast6',
  'fastTempo',
  'fastWide',
  'fastLearned',
  'fastTeacher',
  'max96',
  'fast96',
  'tail',
  'fastTail',
  'fast48tail',
  'fast96tail',
];
const turn = INSERT_TURN;
const cycles = INSERT_CYCLES;
const stats = Object.fromEntries(groups.map((k) => [k, { t: [], logs: 0, checksum: 0, disagree: 0 }]));
console.debug = () => {};
function run(k, s) {
  const compact = k.startsWith('fast');
  const wasm = compact ? window.modules.rapid : window.modules.beam;
  ({ experiment, finalists } = wasm);
  if (compact && k in equivalent) k = equivalent[k];
  if (k in window.modules) {
    return window.modules[k].instance.getFullMoveSequenceWithPositionAndHold(
      s.flat,
      s.queue[0],
      s.x,
      s.y,
      s.rotation,
      s.queue[1],
      s.held,
      s.canHold,
      0
    );
  }
  const { rows, queue: q, x, y, rotation: r, held: h, canHold: can, gray: g } = s;
  if (k === 'choose3') return experiment(rows, q, x, y, r, h, can, g, -1, 6, 3, false, empty);
  const input = observe(s.state);
  const tempo = k === 'tempo' || k === 'wide' || k === 'max96';
  const d = k === 'path3' ? 3 : k === 'path6' || k === 'wide' || k === 'max96' ? 6 : 5;
  const horizon = h < 0 ? Math.min(d, d === 6 ? 5 : 4) : d;
  const width =
    k === 'max96' || k === 'fast96tail'
      ? 96
      : k === 'wide' || k === 'fast48tail'
        ? 48
        : k === 'tail'
          ? 24
          : k === 'path6' || k === 'tempo'
            ? 12
            : 6;
  const config = tempo ? Int32Array.of(s.state.comboCount, Number(s.state.backToBackActive), 0) : empty;
  const [id, tx, ty, rotation, swap, , , , , spin] =
    k === 'learned'
      ? learned(input)
      : k === 'teacher'
        ? teacher(input)
        : k.endsWith('tail')
          ? wasm.forecast(input.rows, input.queue, x, y, r, h, can, g, width, s.bag, false, fitted)
          : experiment(
              input.rows,
              input.queue,
              x,
              y,
              r,
              h,
              can,
              g,
              tempo ? -3 : -1,
              width,
              horizon,
              false,
              config
            );
  const move = {
    location: { type: keys[id] },
    localTarget: [tx, ty, rotation],
    hold: !!swap,
    spin: spin ? 'full' : 'none',
  };
  const resolved = route(s.state, move);
  if (resolved.fault) throw Error(k + ' ' + resolved.fault);
  return (swap ? 'hold,' : '') + resolved.seq;
}
for (const k of groups) for (let j = 0; j < 64; j++) run(k, samples[(19 * j) % samples.length]);
for (let cycle = 0; cycle < cycles; cycle++) {
  const output = Object.fromEntries(groups.map((k) => [k, []]));
  for (let i = 0; i < groups.length; i++) {
    const k = groups[(i + turn + cycle) % groups.length],
      stat = stats[k];
    for (let j = 0; j < samples.length; j++) {
      const s = samples[(j * 157 + cycle * 73) % samples.length];
      const before = window.messages;
      const a = performance.now();
      const v = run(k, s);
      const duration = performance.now() - a;
      stat.t.push(duration);
      stat.logs += window.messages - before;
      output[k].push(v);
      stat.checksum =
        (stat.checksum * 31 + v.length + (typeof v === 'string' ? v.charCodeAt(0) : v[1])) >>> 0;
    }
  }
  for (const [k, baseline] of Object.entries(equivalent)) {
    for (let j = 0; j < samples.length; j++) if (output[k][j] !== output[baseline][j]) stats[k].disagree++;
  }
}
for (const stat of Object.values(stats)) {
  const t = stat.t.sort((a, b) => a - b);
  stat.n = t.length;
  stat.mean = t.reduce((a, b) => a + b, 0) / t.length;
  stat.over8 = t.filter((v) => v > 8).length;
  stat.over16 = t.filter((v) => v > 16).length;
  for (const q of [50, 90, 95, 99, 100]) stat['p' + q] = t[Math.ceil((q / 100) * t.length) - 1];
  delete stat.t;
}
document.getElementById('result').textContent = JSON.stringify(stats);
