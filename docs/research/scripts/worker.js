// worker.py supplies the local TypeScript modules, the WASM module and positions.
const assert = (v) => {
  if (!v) throw Error('Worker benchmark assertion failed');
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
const keys = 'IOTSZJL';
const kind = (p) => (p == null ? -1 : keys.indexOf(p.typeKey));
const { TETROMINOES } = sources['../../constants'];
const { GameState } = sources['../state/GameState'];
const { Physics } = sources['physics'];
INSERT_FUNCTIONS;
const samples = INSERT_STATES.map((s) => ({ state: Object.assign(new GameState(), s.state), bag: s.bag }));
const pass = INSERT_PASS;
const wasmSource = INSERT_SOURCE;
const now = () => performance.now();
const emit = (value) => console.log('WORKER_RESULT=' + encodeURIComponent(JSON.stringify(value)) + '=END');
const moduleURL = (src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));

// The very same function body runs on both threads. Only the compact observation
// crosses the boundary. Time spent creating an input path stays with the main thread.
function engineSource() {
  const fitted = Int32Array.from(INSERT_FITTED);
  const tactics = INSERT_TACTICS;
  const empty = new Int32Array();
  return (job) => {
    const { rows, queue, x, y, rotation, held, canHold, gray, bag, mode, combo, b2b } = job;
    const base = [rows, queue, x, y, rotation, held, canHold, gray];
    if (mode === 'forecast24') return forecast(...base, 24, bag, false, fitted);
    if (mode === 'survival12') return experiment(...base, -1, 12, held < 0 ? 4 : 5, false, empty);
    if (mode !== 'tuned48') throw Error(mode);
    return experiment(...base, -3, 48, held < 0 ? 5 : 6, false, Int32Array.of(combo, b2b, 0, 0, ...tactics));
  };
}
const core = wasmSource + '\nconst choose=(' + engineSource.toString() + ')();\n';
function thread() {
  self.onmessage = ({ data }) => {
    const start = performance.now();
    const answer = choose(data);
    self.postMessage({ answer, id: data.id, elapsed: performance.now() - start });
  };
  self.postMessage({ ready: true });
}
function setup() {
  const url =
    'data:text/javascript;charset=utf-8,' + encodeURIComponent(core + '(' + thread.toString() + ')();');
  const worker = new Worker(url, { type: 'module' });
  let pending = null;
  const ready = new Promise((ok, fail) => {
    pending = { ok, fail };
  });
  worker.onmessage = ({ data }) => {
    const sent = pending;
    pending = null;
    sent.ok(data);
  };
  worker.onerror = (err) => pending?.fail(Error(err.message));
  return {
    ready,
    request(job) {
      assert(!pending);
      return new Promise((ok, fail) => {
        pending = { ok, fail };
        worker.postMessage(job);
      });
    },
    stop() {
      worker.terminate();
    },
  };
}
function pack(s, mode, id) {
  const { rows, queue, x, y, rotation, held, canHold, gray } = observe(s.state);
  return {
    rows,
    queue,
    x,
    y,
    rotation,
    held,
    canHold,
    gray,
    bag: s.bag,
    mode,
    id,
    combo: s.state.comboCount,
    b2b: +s.state.backToBackActive,
  };
}
function resolve(state, vector) {
  const [id, x, y, r, hold, , , , , spin] = vector;
  const checked = route(state, {
    location: { type: keys[id] },
    localTarget: [x, y, r],
    hold: !!hold,
    spin: spin ? 'full' : 'none',
  });
  assert(!checked.fault && !!checked.seq);
  return (hold ? 'hold,' : '') + checked.seq;
}

// One running job and at most one waiting job. A superseded request may finish
// but cannot deliver an input. Never share mutable game objects with the worker.
function latest(api, deliver) {
  let generation = 0,
    pending = null,
    busy = false,
    task = null;
  const counts = { submitted: 0, started: 0, stale: 0, replaced: 0, delivered: 0 };
  async function drain() {
    busy = true;
    try {
      while (pending) {
        const { s, mode, id } = pending;
        pending = null;
        counts.started++;
        const item = await api.request(pack(s, mode, id));
        assert(item.id === id);
        if (id === generation) {
          deliver(id, resolve(s.state, item.answer));
          counts.delivered++;
        } else counts.stale++;
      }
    } finally {
      busy = false;
    }
  }
  return {
    submit(s, mode) {
      counts.submitted++;
      if (pending) counts.replaced++;
      pending = { s, mode, id: ++generation };
      if (!busy) task = drain();
      return generation;
    },
    cancel() {
      generation++;
      pending = null;
    },
    settled() {
      return task;
    },
    counts,
  };
}
async function bursts(api) {
  const actual = [];
  const policy = latest(api, (id, path) => actual.push([id, path]));
  for (let trial = 0; trial < 10; trial++) {
    let last;
    for (let j = 0; j < 10; j++)
      last = policy.submit(samples[(trial * 10 + j) % samples.length], 'forecast24');
    await policy.settled();
    assert(actual.length === trial + 1 && actual[trial][0] === last);
    policy.submit(samples[trial], 'survival12');
    policy.cancel();
    await policy.settled();
    assert(actual.length === trial + 1);
  }
  const c = policy.counts;
  assert(
    c.submitted === 110 && c.started === 30 && c.replaced === 80 && c.stale === 20 && c.delivered === 10
  );
  return c;
}
async function main() {
  const begin = now(),
    api = setup();
  assert((await api.ready).ready);
  const initMs = now() - begin;
  const direct = moduleURL(core + 'export {choose};');
  const { choose } = await import(direct);
  URL.revokeObjectURL(direct);
  let nonce = 0;
  const modes = ['survival12', 'forecast24', 'tuned48'];
  const order = ['main', 'worker'];
  const paired = new Map();
  const times = Object.fromEntries(modes.flatMap((m) => order.map((o) => [m + '-' + o, []])));
  async function decide(i, mode, where, measure) {
    const s = samples[i];
    const a = now();
    const task = pack(s, mode, ++nonce);
    let reply, engine, sendEnd, received;
    if (where === 'worker') {
      const future = api.request(task);
      sendEnd = now();
      const response = await future;
      received = now();
      assert(response.id === task.id);
      engine = response.elapsed;
      reply = response.answer;
    } else {
      const start = now();
      reply = choose(task);
      engine = now() - start;
    }
    const path = resolve(s.state, reply);
    const end = now();
    if (!measure) return;
    const occupied = where === 'worker' ? sendEnd - a + (end - received) : end - a;
    // Microseconds rounded from the browser's quantized performance.now clock.
    times[mode + '-' + where].push([end - a, occupied, engine].map((x) => Math.round(x * 1000)));
    const k = mode + '-' + i;
    const decision = JSON.stringify([[...reply], path]);
    if (paired.has(k)) assert(paired.get(k) === decision);
    else paired.set(k, decision);
  }
  for (const mode of modes)
    for (const where of order)
      for (let i = 0; i < 32; i++) await decide((19 * i) % samples.length, mode, where, false);
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let j = 0; j < modes.length; j++) {
      const mode = modes[(pass + j + cycle) % modes.length];
      for (let k = 0; k < 2; k++) {
        const where = order[(k + j + pass + cycle) % 2];
        for (let i = 0; i < samples.length; i++)
          await decide((i * 157 + cycle * 73) % samples.length, mode, where, true);
      }
    }
  }
  assert(paired.size === 3 * samples.length);
  for (const [key, values] of Object.entries(times)) emit({ key, values });
  const stress = await bursts(api);
  api.stop();
  const bytes = new TextEncoder().encode(JSON.stringify([...paired].sort((a, b) => (a[0] < b[0] ? -1 : 1))));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0')
  ).join('');
  emit({ initMs, stress, states: samples.length, checks: paired.size * 3, digest, done: true });
}
main().catch((e) => emit({ failure: String(e.stack || e) }));
