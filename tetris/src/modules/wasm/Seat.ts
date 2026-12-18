import { resource } from './Assets';
import { Pilot, type Job, type Reply } from './Pilot';

// Each board has its own worker. Keep a paused or retired game from dispatching
// moves through an old message handler, including after a failed module load.
export class Seat {
  private worker?: Worker;
  private opening?: { error?: string };
  readonly pilot = new Pilot((job) => this.dispatch(job));

  // Loading the worker sends no position and cannot start a turn.
  warm(): void {
    if (!this.opening?.error) this.dispatch();
  }

  // Start loading on activation, but let the frame choose the position and
  // deadline. Keep a load failure for that first job unless play is canceled.
  preparePlay(): void {
    if (this.worker) return;
    this.opening = {};
    this.warm();
  }

  cancel(): void {
    this.opening = undefined;
    this.pilot.cancel();
  }

  private dispatch(job?: Job): void {
    if (job) {
      const error = this.opening?.error;
      this.opening = undefined;
      if (error) {
        this.pilot.fail(error);
        return;
      }
    }
    try {
      if (!this.worker) {
        const worker = new Worker(resource('planner.worker.js'), { type: 'module' });
        this.worker = worker;
        worker.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (this.worker === worker) this.pilot.receive(data, performance.now());
        };
        const fail = (message: string) => {
          if (this.worker !== worker) return;
          worker.terminate();
          this.worker = undefined;
          if (this.opening) this.opening.error = message;
          else this.pilot.fail(message);
        };
        worker.onerror = (e) => {
          e.preventDefault();
          fail('Engine failed to load. Try again or play manually.');
        };
        worker.onmessageerror = () => fail('Could not read the engine reply.');
      }
      if (job) this.worker.postMessage(job);
    } catch {
      const message = 'This browser could not start the engine. Manual play is available.';
      if (this.opening) this.opening.error = message;
      else if (job) this.pilot.fail(message);
    }
  }

  acknowledgeFailure(): void {
    this.worker?.terminate();
    this.worker = undefined;
    // Preserve the public failure record for Move analysis.
    this.pilot.failure = '';
  }
}
