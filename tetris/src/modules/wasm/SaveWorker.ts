import type { Replay } from '../logic/Match';
import { resource } from './Assets';
import { inspectSave, type Query, type Save, type SaveProgress } from './FindSave';
import type { Analysis, Policy } from './Planner';

export type Batch = Pick<Query, 'inputs' | 'search'> & { id: number; profile?: Policy };
export type BatchResult = { id: number; plans: Analysis[] };

// Each scan owns one worker and has only one group of boards in flight.
// Accept the batch only if all comparisons finished in their original order.
export function request(worker: Worker, batch: Batch, signal: AbortSignal): Promise<Analysis[]> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(fail, 5000);
    function finish() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
    }
    function fail() {
      finish();
      reject(
        new Error(
          batch.profile
            ? 'Could not start a style comparison. Try again.'
            : 'Rescue worker unavailable',
        ),
      );
    }
    signal.addEventListener('abort', fail, { once: true });
    worker.onerror = (error) => {
      error.preventDefault();
      fail();
    };
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }: MessageEvent<BatchResult>) => {
      if (data?.id !== batch.id || data.plans?.length !== batch.inputs.length) return fail();
      finish();
      resolve(data.plans);
    };
    try {
      worker.postMessage(batch);
    } catch {
      fail();
    }
  });
}

// Send only the visible positions. The page retains the replay checkpoints,
// verifies the returned targets and settles any waves through the real game.
export async function workerSave(
  film: Replay,
  previews: number,
  progress: (turn: number | SaveProgress) => void,
  signal: AbortSignal,
  wide = false,
): Promise<Save | null> {
  const worker = new Worker(resource('planner.worker.js'), { type: 'module' });
  try {
    let id = 0;
    const scan = inspectSave(film, previews, wide);
    let step = scan.next();
    while (!step.done) {
      if (signal.aborted) return null;
      const { turn, inputs, search } = step.value;
      progress(step.value.progress ?? turn);
      const plans = await request(worker, { id: ++id, inputs, search }, signal);
      if (signal.aborted) return null;
      step = scan.next(plans);
    }
    return step.value;
  } finally {
    worker.terminate();
  }
}
