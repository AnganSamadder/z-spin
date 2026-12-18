/** Offline experiments. Always execute the root through the game, even on a loss. */
'use strict';
const assert = require('node:assert/strict');
const { game, write, fieldStats } = require('./replay.cjs');
const { route } = require('./cc2.cjs');
const { experiment, forecast } = require(
  require('node:path').resolve(process.env.ZSPIN_WASM, 'z_spin_engine.js')
);
const keys = 'IOTSZJL';
const kind = (p) => (p == null ? -1 : keys.indexOf(p.typeKey));

function observe(state) {
  const board = state.board;
  const rows = Uint32Array.from(board.slice(-20), (row) =>
    row.reduce((m, v, i) => m | ((v === null ? 0 : 1) << i), 0)
  );
  const queue = Int32Array.from([state.currentTetromino, ...state.nextTetrominoQueue], kind);
  const { gray, holes, max } = fieldStats(board);
  // Only this scenario's 9-block, one-gap garbage is supported.
  for (let i = 0; i < gray; i++) {
    const row = board[39 - i];
    assert.equal(row.filter((v) => v === 0x808080).length, 9);
    assert(row.includes(null));
  }
  const { x, y, rotation } = state.currentTetromino;
  return {
    rows,
    queue,
    x,
    y,
    rotation,
    held: kind(state.heldTetromino),
    canHold: state.canHold,
    gray,
    holes,
    max,
  };
}
function policy(profile, width, depth, exhaustive, blind = false, weights = [], referee = null) {
  const ranker = process.env.ZSPIN_RANKER ? require('./rank.cjs').rerank(process.env.ZSPIN_RANKER) : null;
  if (ranker)
    assert(
      profile === 'Survival' &&
        width === 6 &&
        depth === 3 &&
        !exhaustive &&
        !blind &&
        !weights.length &&
        !process.env.ZSPIN_URGENCY
    );
  const urgency = Number(process.env.ZSPIN_URGENCY || 0);
  assert(Number.isInteger(urgency) && urgency >= 0 && urgency <= 12);
  if (urgency) assert(profile === 'Survival' && !weights.length);
  const tail = process.env.ZSPIN_TAIL;
  if (tail) {
    assert(profile === 'Survival' && depth === 6 && !ranker && !urgency && !exhaustive && !blind);
    assert(['all', 'bag', 'risk'].includes(tail));
  }
  // Compare fixed width with a schedule based only on current visible height.
  const byHeight = process.env.ZSPIN_BUDGET === 'height';
  if (byHeight) assert(tail === 'bag' && width === 48 && weights.length === 10);
  const uses = { 6: 0, 12: 0, 24: 0, 48: 0 };
  let bag = 127,
    reveal = 6;
  const params = Int32Array.from(urgency ? [68, 15, 4, 3, 1, 1, 4, 3, 24, 13, urgency] : weights);
  const tactics = profile === 'Tuned' ? JSON.parse(process.env.ZSPIN_TACTICS) : [];
  if (profile === 'Tuned')
    assert(
      tactics.length === 14 &&
        tactics.every((v) => Number.isInteger(v) && v >= 0 && v <= 512) &&
        tactics[13] <= 15
    );
  const requested = {
    Survival: -1,
    Right: 9,
    Center: 6,
    Spin: -2,
    Tempo: -3,
    Shield: -3,
    Vote: -3,
    Blend: -3,
    Tuned: -3,
  }[profile];
  assert(requested !== undefined);
  const recovery = process.env.ZSPIN_RETURN;
  if (recovery) {
    assert(['wait', 'resume', 'tolerate'].includes(recovery));
    assert(['Right', 'Center', 'Spin'].includes(profile) && !blind);
  }
  let switches = 0;
  let nodes = 0,
    rejected = 0,
    short = 0,
    exhausted = 0,
    recoveryTurns = 0,
    cooldown = 0,
    actions = 0;
  let planning = 0,
    paths = 0,
    measures = [];
  return {
    suggest(state) {
      const start = performance.now();
      const s = observe(state);
      const { rows, queue, x, y, rotation, held, canHold, holes, max } = s;
      const gray = blind ? 0 : s.gray;
      if (requested === -2 || requested >= 0) {
        const previous = cooldown > 0;
        const tolerant = recovery === 'tolerate';
        const threshold = requested === -2 ? 3 : 1;
        let playerHoles = holes;
        if (tolerant && gray) {
          // Count player-made holes above, excluding the gaps in the
          // contiguous bottom block of single-hole garbage.
          playerHoles = fieldStats(
            state.board.slice(0, 40 - gray).concat(Array.from({ length: gray }, () => Array(10).fill(1)))
          ).holes;
        }
        const risk = gray > (tolerant ? 2 : 0) || playerHoles >= threshold || max >= (tolerant ? 12 : 14);
        if (risk) cooldown = tolerant ? 2 : recovery === 'resume' ? 1 : 4;
        else if (cooldown) cooldown--;
        if (previous !== cooldown > 0) switches++;
      }
      if (cooldown) recoveryTurns++;
      const well = cooldown ? -1 : requested;
      // Through depth 5, require a known spawn. Only the six-ply test can
      // exhaust the public queue. It considers all possible next spawns.
      const horizon = held < 0 ? Math.min(depth, depth === 6 ? 5 : 4) : depth;
      const config =
        well === -3
          ? Int32Array.of(
              state.comboCount,
              Number(state.backToBackActive),
              profile === 'Shield' ? referee?.incoming || 0 : 0,
              profile === 'Vote' ? 1 : profile === 'Blend' ? 2 : 0,
              ...tactics
            )
          : params;
      if (tail)
        for (const k of queue.slice(-reveal)) {
          assert(bag & (1 << k), 'Visible pieces contradict the seven-bag stream');
          bag ^= 1 << k;
          if (!bag) bag = 127;
        }
      const keep = byHeight ? (max <= 5 ? 6 : max <= 8 ? 12 : max <= 12 ? 24 : 48) : width;
      if (byHeight) uses[keep]++;
      const [id, tx, ty, r, swap, expanded, done, fatal, cost, spin] = tail
        ? forecast(
            rows,
            queue,
            x,
            y,
            rotation,
            held,
            canHold,
            gray,
            keep,
            tail === 'all' ? 127 : bag,
            tail === 'risk',
            params
          )
        : ranker
          ? ranker(s)
          : experiment(
              rows,
              queue,
              x,
              y,
              rotation,
              held,
              canHold,
              gray,
              well,
              width,
              horizon,
              exhaustive,
              config
            );
      reveal = held < 0 && swap ? 2 : 1;
      const mid = performance.now();
      planning += mid - start;
      nodes += expanded;
      rejected += fatal;
      if (done === 0) exhausted++;
      if (done < horizon) short++;
      const move = {
        location: { type: keys[id] },
        localTarget: [tx, ty, r],
        hold: !!swap,
        spin: spin ? 'full' : 'none',
      };
      const resolved = route(state, move);
      const end = performance.now();
      paths += end - mid;
      measures.push(end - start);
      if (resolved.seq) actions += Number(move.hold) + resolved.seq.split(',').length;
      return { ...resolved, expanded, done, fatal, cost, well };
    },
    finish() {
      measures.sort((a, b) => a - b);
      return {
        profile,
        width,
        depth,
        urgency,
        exhaustive,
        blind,
        nodes,
        rejected,
        short,
        exhausted,
        recoveryTurns,
        ...(recovery ? { switches } : {}),
        ...(byHeight ? { use6: uses[6], use12: uses[12], use24: uses[24], use48: uses[48] } : {}),
        actions,
        over8: measures.filter((v) => v > 8).length,
        over16: measures.filter((v) => v > 16).length,
        planning: +planning.toFixed(3),
        paths: +paths.toFixed(3),
        p95: +measures[Math.ceil(0.95 * measures.length) - 1].toFixed(3),
      };
    },
  };
}
async function main() {
  const [
    profile = 'Survival',
    scenario = 'dig10',
    first = '1',
    count = '1',
    limit = '150',
    width = '6',
    depth = '3',
    mode = 'fast',
    trace = '',
    information = 'visible',
  ] = process.argv.slice(2);
  for (let seed = +first; seed < +first + +count; seed++) {
    write(
      await game(
        'Balanced',
        scenario,
        seed,
        +limit,
        trace === 'trace',
        policy(
          profile,
          +width,
          +depth,
          mode === 'full',
          information === 'blind',
          JSON.parse(process.env.ZSPIN_WEIGHTS || '[]')
        )
      )
    );
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { observe, policy };
