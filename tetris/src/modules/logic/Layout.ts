import { TETROMINO_KEYS } from '../../constants';
import type { Observation } from '../wasm/Protocol';
import type { Kind } from '../state/GameState';
import type { Warning } from './Pressure';
import { isFinish, type Finish } from './Finish';

export interface Layout {
  readonly rows: readonly number[];
  readonly garbage: number;
  readonly queue: string;
  readonly hold: Kind | null;
  readonly task: 'free' | 'dig' | 'rescue' | 'waves' | Finish;
  readonly wave?: Readonly<Warning>;
}

function between(n: unknown, low: number, high: number): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= low && n <= high;
}

// The editor and replay files must describe the same kind of field the
// planner accepts. Never allow an imported position to pre-clear a line.
export function readLayout(data: unknown): Layout {
  if (!data || typeof data !== 'object') throw Error('Missing Board lab setup.');
  const { rows, garbage, queue, hold, task, wave } = data as Partial<Layout>;
  if (
    !Array.isArray(rows) ||
    rows.length !== 20 ||
    !Array.from(rows).every((row) => between(row, 0, 1022))
  ) {
    throw Error('Leave at least one gap in each of the 20 rows.');
  }
  if (
    !between(garbage, 0, 20) ||
    rows.slice(20 - garbage).some((row) => {
      const gaps = 1023 ^ row;
      return (gaps & (gaps - 1)) !== 0;
    })
  ) {
    throw Error('Each gray row needs exactly one gap.');
  }
  if (typeof queue !== 'string' || !/^[IOTSZJL]{1,6}$/.test(queue)) {
    throw Error('Enter 1–6 pieces using I, O, T, S, Z, J or L.');
  }
  if (hold !== null && (typeof hold !== 'string' || !/^[IOTSZJL]$/.test(hold))) {
    throw Error('Choose a valid hold piece.');
  }
  if (
    task !== 'free' &&
    task !== 'dig' &&
    task !== 'rescue' &&
    task !== 'waves' &&
    !isFinish(task)
  ) {
    throw Error('Choose a Board lab task.');
  }
  if (task === 'dig' && !garbage) throw Error('Add at least one gray row to dig.');
  const layout: Layout = { rows: Object.freeze([...rows]), garbage, queue, hold, task };
  if (task === 'rescue' || task === 'waves') {
    if (!wave || !between(wave.in, 1, 15) || !between(wave.rows, 1, 7)) {
      throw Error('Choose a wave of 1–7 rows in 1–15 pieces.');
    }
    return Object.freeze({ ...layout, wave: Object.freeze({ in: wave.in, rows: wave.rows }) });
  }
  if (wave !== undefined) throw Error('Unexpected wave for this task.');
  return Object.freeze(layout);
}

// Copy only the visible stack and pieces. A copied board starts a new turn,
// without the source's random stream, unfinished inputs, score or attacks.
export function fromPosition(position: unknown, context?: Layout): Layout {
  if (!position || typeof position !== 'object') throw Error('Expected a copied position.');
  const p = position as Partial<Observation>;
  const mask = (rows: unknown): rows is Uint16Array =>
    (Array.isArray(rows) || rows instanceof Uint16Array) &&
    rows.length === 40 &&
    Array.from(rows).every((row, y) => between(row, 0, y < 20 ? 0 : 1022));
  if (
    !mask(p.rows) ||
    !mask(p.garbage) ||
    !(Array.isArray(p.queue) || p.queue instanceof Uint8Array) ||
    !between(p.queue.length, 1, 6) ||
    !Array.from(p.queue).every((i) => between(i, 0, 6)) ||
    !between(p.held, -1, 6)
  )
    throw Error('Check the copied board and pieces.');
  const rows = Array.from(p.rows.slice(20));
  const gray = Array.from(p.garbage.slice(20));
  const garbage = gray.filter(Boolean).length;
  if (gray.some((row, i) => (i < 20 - garbage ? row : !row || row !== rows[i]))) {
    throw Error('Gray rows must be together at the bottom.');
  }
  const task = isFinish(p.finish)
    ? p.finish
    : p.dig && garbage
      ? 'dig'
      : p.warning
        ? context?.task === 'waves'
          ? 'waves'
          : 'rescue'
        : 'free';
  return readLayout({
    rows,
    garbage,
    task,
    wave: p.warning ?? undefined,
    queue: Array.from(p.queue, (id) => TETROMINO_KEYS[id]).join(''),
    hold: TETROMINO_KEYS[p.held] ?? null,
  });
}
