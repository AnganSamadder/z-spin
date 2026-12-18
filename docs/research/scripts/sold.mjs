/**
 * Snapshot adapter for a caller-supplied s2-bot-lab source tree and its
 * import-free Cold Clear 2 S2 WASM module. Use only in the offline referee.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const source = process.env.ZSPIN_S2_SOURCE;
const selections = Number(process.env.ZSPIN_SELECTIONS || 2048);
assert([256, 512, 2048].includes(selections));
const plugin = (name) => import(pathToFileURL(resolve(source, 'src-js', name + '.mjs')).href);
const { createCc2WasmSession } = await plugin('cc2-wasm-engine');
const { createChampionBaseProfile } = await plugin('champion-identity');
const {
  F14_COMPAT_RULESET_ID,
  createF14DecideRequest,
  f14DecisionFromCanonical,
  tbpBoardToCells,
  assertF14Response,
} = await plugin('s2-f14-compat-browser');
const module = await WebAssembly.compile(readFileSync(process.env.ZSPIN_S2_WASM));
const profile = structuredClone(createChampionBaseProfile());
assert.equal(profile.budget.selections, 2048);
profile.budget.selections = selections;
const send = (v) => process.stdout.write(JSON.stringify(v) + '\n');
send({ type: 'info', name: 'Sold Slear', version: '1.4', selections });
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
let request, engine;
for await (const raw of input) {
  const msg = JSON.parse(raw);
  if (msg.type === 'rules') send({ type: 'ready' });
  else if (msg.type === 'quit') break;
  else if (msg.type === 'stop') request = null;
  else if (msg.type === 'start') {
    const { board, queue, hold, combo, back_to_back, turn } = msg;
    assert.equal(queue.length, 6);
    assert(Number.isInteger(turn) && turn >= 1);
    if (turn === 1) engine = await createCc2WasmSession({ wasmModule: module });
    const state = {
      rulesetId: F14_COMPAT_RULESET_ID,
      board: { width: 10, height: 40, visibleHeight: 20, bufferHeight: 20, cells: tbpBoardToCells(board) },
      pieces: { current: queue[0], known: queue.slice(1), hold, holdAvailable: true },
      chain: { combo, b2b: Number(back_to_back) },
      time: {
        logicalFrame: 60 * (turn - 1),
        frameSemantics: 'engine-frame',
        piecesPlaced: turn - 1,
        fidelity: 'exact',
      },
    };
    const decision = f14DecisionFromCanonical(state);
    decision.start.randomizer = msg.randomizer;
    request = createF14DecideRequest(decision, profile, { generation: turn });
    assert.deepEqual(request.start.board, board);
    assert.equal(request.selector.incoming.pendingRows, 0);
  } else {
    assert(msg.type === 'suggest' && request);
    const response = await engine.decideF14({ request, profile });
    if (process.env.ZSPIN_S2_TRACE) console.error(JSON.stringify(response));
    assertF14Response(request, response);
    const ready = response.status === 'move';
    const info = response.search;
    if (ready) assert.equal(info.requestedSelections, selections);
    const moves = ready ? [{ ...response.selectedMove, hold: response.selectedPlacement.usedHold }] : [];
    send({
      type: 'suggestion',
      moves,
      move_info: {
        nodes: info?.nodes || 0,
        reason: response.reason,
        status: response.status,
        limit: selections,
        spent: info?.actualSelections || 0,
        recycled: info?.reuse?.credited || 0,
        reused: info?.reuse?.reused || false,
      },
    });
  }
}
