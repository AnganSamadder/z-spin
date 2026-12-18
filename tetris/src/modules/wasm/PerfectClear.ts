import { TETROMINO_KEYS } from '../../constants';
import { FAST, occupancy, readTarget, requestArgs, type Observation } from './Protocol';
import type { LineStep } from './Escape';
import { cells, route } from './Route';
import { Snapshot } from './Snapshot';

export interface WasmPerfectClear {
  perfect_clear(
    rows: Uint16Array,
    garbage: Uint16Array,
    queue: Uint8Array,
    args: Int32Array,
    nodes: number,
    budgetMs: number,
  ): Int32Array;
}

const statuses = ['impossible', 'solved', 'interrupted', 'pressure'] as const;
export interface PerfectClear {
  status: (typeof statuses)[number];
  nodes: number;
  reused: number;
  steps: LineStep[];
}

// Practice on a static observation. Each lock needs a known active piece.
// A future rise or an opponent can invalidate the line in a live round.
export function perfectClear(
  wasm: WasmPerfectClear,
  input: Observation,
  { depth = 6, nodes = 1000, budgetMs = 0 } = {},
): PerfectClear {
  if (
    !Number.isInteger(depth) ||
    depth < 1 ||
    depth > 6 ||
    !Number.isInteger(nodes) ||
    nodes < 1 ||
    nodes > 100000 ||
    !Number.isFinite(budgetMs) ||
    budgetMs < 0 ||
    budgetMs > 500
  ) {
    throw new RangeError('Invalid perfect-clear limits');
  }
  const args = requestArgs(input, 'Survival', { ...FAST, depth });
  const out = wasm.perfect_clear(input.rows, input.garbage, input.queue, args, nodes, budgetMs);
  const [version, code, expanded, reused] = out;
  const status = statuses[code];
  const count = (out.length - 4) / 7;
  if (
    version !== 1 ||
    !status ||
    expanded < count ||
    expanded > nodes ||
    reused < 0 ||
    !Number.isInteger(count) ||
    count > Math.min(input.queue.length, depth) ||
    (status === 'solved'
      ? count < 1 ||
        !!input.incoming ||
        input.deliveries?.slice(0, count - 1).some(Boolean) ||
        count >= (input.warning?.in ?? Infinity)
      : count !== 0)
  ) {
    throw new Error('Invalid perfect-clear response');
  }
  const steps: LineStep[] = [];
  if (status === 'solved') {
    const game = new Snapshot('zen', input);
    const s = game.state;
    // Even a single-piece input needs a dummy post-clear spawn in Snapshot.
    // Only a piece from the original public prefix can be used in a lock.
    s.fillNextQueue();
    let cursor = 0;
    const error = new Error('Could not verify perfect clear');
    for (let i = 0; i < count; i++) {
      const target = readTarget(out, 4 + i * 7);
      if (s.currentTetromino?.typeKey !== TETROMINO_KEYS[input.queue[cursor]]) throw error;
      cursor += 1 + Number(target.hold && !s.heldTetromino);
      // Snapshot refills with dummy pieces. Never play one, even via hold.
      if (cursor + count - i - 1 > input.queue.length) throw error;
      const commands = route(s, target);
      if (!commands) throw error;
      steps.push({ target, commands, before: occupancy(s.board), garbage: s.garbage.slice() });
      for (const cmd of commands) if (!game.apply(cmd)) throw error;
      const lock = game.last?.lock;
      const ids = cells(target.type, target.x, target.y, target.rotation);
      if (
        game.status !== 'playing' ||
        !lock ||
        lock.spin !== target.spin ||
        lock.clearedRows.length !== target.lines ||
        !lock.cells.every(({ x, y }, j) => ids[j] === y * 10 + x) ||
        lock.perfectClear !== (i === count - 1)
      )
        throw error;
    }
  }
  return { status, nodes: expanded, reused, steps };
}
