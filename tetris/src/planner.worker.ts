import type { Batch, BatchResult } from './modules/wasm/SaveWorker';
import { loadEngine } from './modules/wasm/Assets';
import { rescueWarning } from './modules/wasm/Escape';
import type { Job, Reply } from './modules/wasm/Pilot';
import { FAST, solve, type WasmPlanner } from './modules/wasm/Planner';

// Start compiling before the first job. A failed preload can retry when
// a job arrives, without disturbing a manual game.
let engine: Promise<WasmPlanner> | undefined = loadEngine();
engine.catch(() => {
  engine = undefined;
});
function reply(message: Reply): void {
  self.postMessage(message);
}

function initialSearch({ input, profile, search }: Job): Job['search'] {
  if (
    profile === 'Sprint' &&
    search.width === 24 &&
    search.depth === 6 &&
    input.queue.length === 6 &&
    input.held >= 0
  ) {
    // In a 40-line race every four cells are one lock. Once all remaining
    // pieces are visible, give the first response a chance to prove 100.
    let cells = input.lines * 10;
    for (let row of input.rows) {
      while (row) {
        row &= row - 1;
        cells++;
      }
    }
    if (cells >= 94 * 4 && cells < 100 * 4) return { ...FAST, depth: 6, exact: true };
  }
  if (profile === 'Survival') {
    // Max can take longer than a turn. Search the visible queue with a
    // narrower beam, keeping the public draw samples for short queues.
    if (search.width >= 80 && search.shortForecast && input.queue.length <= 2)
      return { ...search, width: 24 };
    if (search.width >= 112 && input.queue.length > 2)
      return { width: 24, depth: 6, exact: true, forecast: true, priceTucks: search.priceTucks };
  }
  return profile === 'Spin' || profile === 'Twist' ? { ...FAST, exact: true } : FAST;
}

self.onmessage = async (event: MessageEvent<Job | Batch>) => {
  const { id, search } = event.data;
  try {
    const wasm = await (engine ??= loadEngine());
    if ('inputs' in event.data) {
      const profile = event.data.profile ?? 'Survival';
      const plans = event.data.inputs.map((input) => solve(wasm, input, profile, search));
      self.postMessage({ id, plans } satisfies BatchResult);
      return;
    }
    const { input, profile, deadline } = event.data;
    if (event.data.fresh) wasm.reset_planner_cache();
    if (
      search.showLine ||
      input.goal ||
      input.finish ||
      event.data.waitForClear ||
      (profile === 'Survival' && rescueWarning(input))
    ) {
      // A provisional stacking move would spoil the puzzle. A player
      // asking for the full line can also wait for the node-bound search.
      reply({ id, done: true, analysis: solve(wasm, input, profile, search) });
      return;
    }
    if (search.depth > 1) {
      const fast = initialSearch(event.data);
      reply({
        id,
        done: false,
        analysis: solve(wasm, input, profile === 'Perfect' ? 'Survival' : profile, fast),
      });
    }
    const budget = Math.min(500, deadline - performance.timeOrigin - performance.now() - 1);
    if (budget <= 0 && search.depth > 1) reply({ id, done: true });
    else
      reply({ id, done: true, analysis: solve(wasm, input, profile, search, Math.max(0, budget)) });
  } catch (error) {
    engine = undefined;
    reply({ id, done: true, error: error instanceof Error ? error.message : 'Engine unavailable' });
  }
};
