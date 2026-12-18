/** A tiny afterstate ranking experiment. The teacher searches only public pieces. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { cells, game, write } = require('./replay.cjs');
const { experiment, finalists } = require(path.resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js'));
const empty = new Int32Array();
const keys = 'IOTSZJL';

function features(a) {
  const { rows, cost, queue, held, gray } = a;
  const h = Array(10).fill(0);
  let holes = 0,
    buried = 0,
    coverage = 0,
    transitions = 0;
  for (let y = 0; y < 20 - gray; y++) {
    const row = rows[y];
    let any = false,
      occupied = true;
    for (let x = 0; x < 10; x++) {
      const filled = (row & (1 << x)) !== 0;
      transitions += Number(filled !== occupied);
      occupied = filled;
      if (filled && !h[x]) h[x] = 20 - gray - y;
      if (!filled && h[x]) {
        holes++;
        any = true;
        coverage += Math.min(6, h[x] - (20 - gray - y));
      }
    }
    transitions += Number(!occupied);
    buried += Number(any);
  }
  const peak = Math.max(...h) + gray;
  let step = 0,
    step2 = 0,
    cliff = 0,
    pits = 0,
    ridge = 0,
    flats = 0,
    longest = 1,
    run = 1;
  for (let x = 0; x < 10; x++) {
    const l = h[x - 1] ?? 25,
      r = h[x + 1] ?? 25;
    if (Math.min(l, r) - h[x] >= 2) pits++;
    if (h[x] - Math.max(l, r) >= 2) ridge++;
    if (x > 0) {
      const d = Math.abs(l - h[x]);
      step += d;
      step2 += d * d;
      cliff += Number(d >= 3);
      flats += Number(!d);
      run = d ? 1 : run + 1;
      longest = Math.max(longest, run);
    }
  }
  let cover = 0,
    depth = 0,
    open = 0,
    left = 0,
    right = 0,
    aligned = 0,
    near = 0,
    center = 0;
  let openLeft = 0,
    openRight = 0;
  if (gray) {
    const top = rows[20 - gray];
    const x = 31 - Math.clz32(1023 ^ top);
    depth = h[x];
    open = Number(!depth);
    for (let y = 0; y < 20 - gray; y++) cover += Number(!!(rows[y] & (1 << x)));
    left = h[x - 1] ?? 6;
    right = h[x + 1] ?? 6;
    openLeft = Number(x > 0 && left === 0);
    openRight = Number(x < 9 && right === 0);
    center = Number(x > 0 && x < 9);
    for (let i = 20 - gray; i < 20 && rows[i] === top; i++) aligned++;
    if (gray >= 2) {
      const z = 31 - Math.clz32(1023 ^ rows[21 - gray]);
      near = Number(h[z] === 0);
    }
  }
  const active = queue[0],
    option = held < 0 ? queue[1] : held;
  const hasI = Number(active === 0 || option === 0);
  const iSoon = Number(queue.includes(0) || held === 0);
  const hasL = Number(active === 6 || option === 6);
  const hasJ = Number(active === 5 || option === 5);
  const hasT = Number(active === 2 || option === 2);
  const hasO = Number(active === 1 || option === 1);
  return {
    cost,
    gray,
    peak,
    risk: Math.max(0, peak - 12) ** 2,
    sum: h.reduce((a, b) => a + b, 0),
    holes,
    buried,
    coverage,
    transitions,
    step,
    step2,
    cliff,
    pits,
    ridge,
    flats,
    longest,
    cover,
    depth,
    open,
    left,
    right,
    aligned,
    near,
    center,
    openLeft,
    openRight,
    hasI,
    iSoon,
    hasL,
    hasJ,
    hasT,
    hasO,
    iAccess: open * hasI,
    iRows: open * aligned * hasI,
    iPits: hasI * pits,
    iHigh: peak * hasI,
    tOpen: hasT * open * openLeft * openRight,
    lGap: openLeft * open * hasL,
    rGap: openRight * open * hasJ,
    squareShelf: hasO * flats,
    peakCover: peak * cover,
    openPeak: peak * open,
  };
}

function continuation(a) {
  const { rows, queue, held, gray } = a;
  assert(queue.length >= 2 + (held < 0 ? 1 : 0));
  const v = experiment(rows, queue, 4, queue[0] === 1 ? 19 : 20, 0, held, true, gray, -1, 6, 2, false, empty);
  return { loss: v[6] < 2 ? 1500 + Math.min(a.cost, 500) : v[8], nodes: v[5] };
}

function candidates(s) {
  const { rows, queue, x, y, rotation, held, canHold, gray } = s;
  const v = finalists(rows, queue, x, y, rotation, held, canHold, gray);
  assert((v.length - 10) % 29 === 0);
  const base = v.slice(0, 10);
  const list = [];
  for (let i = 10; i < v.length; i += 29) {
    const [kind, tx, ty, r, swap, cost, index, h, g] = v.subarray(i, i + 9);
    const child = {
      first: [kind, tx, ty, r, swap],
      cost,
      held: h,
      gray: g,
      queue: queue.subarray(index),
      rows: Uint32Array.from(v.subarray(i + 9, i + 29)),
    };
    child.key = swap + ':' + cells(keys[kind], tx, ty, r);
    list.push(child);
  }
  if (list.length) {
    assert.deepEqual(list[0].first, Array.from(base.slice(0, 5)));
    assert.equal(list[0].cost, base[8]);
  }
  return { base, list };
}

function rerank(file) {
  const model = file === 'teacher' ? null : JSON.parse(fs.readFileSync(file, 'utf8'));
  return scoreCandidates(model);
}
function scoreCandidates(model) {
  return (s) => {
    const { base, list } = candidates(s);
    if (new Set(list.map((v) => v.key)).size < 2) return base;
    let best = Infinity;
    for (const a of list) {
      let loss = 0;
      if (model) {
        const v = features(a);
        for (let i = 0; i < model.fields.length; i++) loss += model.weights[i] * v[model.fields[i]];
      } else {
        const result = continuation(a);
        base[5] += result.nodes;
        loss = result.loss;
      }
      assert(Number.isFinite(loss));
      if (loss < best) {
        base.set(a.first);
        base[8] = a.cost;
        best = loss;
      }
    }
    return base;
  };
}

async function collect() {
  assert(!process.env.ZSPIN_RANKER && !process.env.ZSPIN_URGENCY);
  const { policy, observe } = require('./beam.cjs');
  const [start, count] = process.argv.slice(2).map(Number);
  let fields = null;
  for (const scenario of ['surge', 'irregular'])
    for (let seed = start; seed < start + count; seed++) {
      const normal = policy('Survival', 6, 3, false);
      const actor = {
        suggest(state, turn) {
          if (turn > 10 && (turn - 10) % 8 === 0) {
            const { list } = candidates(observe(state));
            let examples = [];
            if (new Set(list.map((a) => a.key)).size > 1) {
              examples = list.map((a) => {
                const x = features(a);
                if (!fields) {
                  fields = Object.keys(x);
                  write({ fields });
                }
                return [a.key, continuation(a).loss, ...fields.map((k) => x[k])];
              });
            }
            write({ scenario, seed, turn, examples });
          }
          return normal.suggest(state);
        },
        finish: normal.finish,
      };
      const out = await game('Balanced', scenario, seed, 500, false, actor);
      assert(!out.different && !out.missing);
      write({ scenario, seed, locks: out.locks, digest: out.digest });
    }
}
if (require.main === module)
  collect().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { rerank, features, continuation, candidates, scoreCandidates };
