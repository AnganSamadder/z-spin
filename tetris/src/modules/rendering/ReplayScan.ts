import type { SaveProgress } from '../wasm/FindSave';
import type { Replay } from '../logic/Match';
import type { Playback } from '../logic/Playback';
import { loadEngine } from '../wasm/Assets';
import type { WasmPlanner } from '../wasm/Planner';
import { dialog, element, onDismiss, text } from './Dom';

let engine: Promise<WasmPlanner> | undefined;

type Scan<T> = (
  film: Replay,
  previews: number,
  wasm: WasmPlanner,
) => Generator<number | SaveProgress, T>;

// Run long inspections in slices. Cache a complete result for this recording
// and preview count only. Closing a dialog releases its recordings and routes.
export function replayScan<T>(
  name: 'pressure' | 'coach' | 'save',
  inspect: Scan<T>,
  background?: (
    film: Replay,
    previews: number,
    progress: (turn: number | SaveProgress) => void,
    signal: AbortSignal,
  ) => Promise<T>,
) {
  const cache = new WeakMap<Playback, { previews: number; report: T }>();
  let cancel: (() => void) | undefined;
  return (
    view: Playback,
    previews: number,
    present: (report: T, wasm: WasmPlanner) => void,
    release: () => void,
  ) => {
    cancel?.();
    const panel = dialog(name + 'Dialog');
    const status = name + 'Status';
    element(name + 'Result').hidden = true;
    text(
      status,
      name === 'coach'
        ? 'Checking for T-spins, quads and all clears…'
        : name === 'save'
          ? 'Rewinding the last few pieces…'
          : 'Checking legal moves…',
    );
    const controller = new AbortController();
    const { signal } = controller;
    cancel = () => {
      if (signal.aborted) return;
      controller.abort();
      cancel = undefined;
      release();
    };
    onDismiss(panel, cancel);

    let announceAt = 0;
    function progress(value: number | SaveProgress) {
      const now = performance.now();
      if (now < announceAt) return;
      if (typeof value === 'object') {
        announceAt = now + 500;
        text(
          status,
          'Pass ' +
            value.pass +
            ' of ' +
            value.total +
            ' · testing piece ' +
            value.piece +
            ' of ' +
            value.goal +
            '…',
        );
      } else if (name === 'save') {
        announceAt = now + 500;
        text(status, 'Trying a different landing on piece ' + value + '…');
      } else if (value % 100 === 0) {
        announceAt = now + 500;
        const unit = view.film.mode === 'battle' ? ' rounds…' : ' pieces…';
        text(status, 'Checked ' + value + ' of ' + view.film.locks.length + unit);
      }
    }

    async function run() {
      const wasm = await (engine ??= loadEngine().catch((error) => {
        engine = undefined;
        throw error;
      }));
      function complete(report: T) {
        if (signal.aborted || !panel.open) return;
        cache.set(view, { previews, report });
        present(report, wasm);
      }
      if (signal.aborted || !panel.open) return;
      const saved = cache.get(view);
      if (saved?.previews === previews) return present(saved.report, wasm);
      if (background) {
        // A restrictive browser may block module workers on local pages.
        // Fall back to the same search, yielding between planner calls.
        const report = await background(view.film, previews, progress, signal).catch(
          () => undefined,
        );
        if (signal.aborted || !panel.open) return;
        if (report !== undefined) return complete(report);
      }
      const work = inspect(view.film, previews, wasm);
      while (!signal.aborted && panel.open) {
        // A rescue may span many turns. Give it more of the frame,
        // while still yielding to paint and the close button.
        const end = performance.now() + (name === 'save' ? 11 : 6);
        do {
          const result = work.next();
          if (result.done) return complete(result.value);
          progress(result.value);
        } while (performance.now() < end);
        await new Promise(requestAnimationFrame);
      }
    }
    run().catch((error) => {
      if (!signal.aborted && panel.open)
        text(status, error instanceof Error ? error.message : 'Could not check this replay.');
    });
    return panel;
  };
}
