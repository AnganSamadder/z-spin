import type { Layout } from './Layout';

// The same one-piece position can be edited in Board lab, shared as a
// normal layout and recovered from a recording. Hold is a visible O so
// none of the lessons can be bypassed with a random second piece.
export const TWISTS = [
  { piece: 'Z', name: 'Z-spin triple', rows: [15, 991, 975, 1007] },
  { piece: 'S', name: 'S-spin at the wall', rows: [60, 1022, 1020, 1021] },
  { piece: 'J', name: 'J-spin double', rows: [1007, 911] },
  { piece: 'L', name: 'L-spin all clear', rows: [1007, 1007, 975] },
  { piece: 'I', name: 'I-spin under the ledge', rows: [1, 0, 1022, 1022, 1022] },
] as const;

type Drill = (typeof TWISTS)[number];

export function setup(drill: Drill): Layout {
  const rows = [...Array<number>(20 - drill.rows.length).fill(0), ...drill.rows];
  return { task: 'twist', rows, hold: 'O', queue: drill.piece, garbage: 0 };
}

export function drillFor(layout?: Layout): Drill | undefined {
  if (layout?.task !== 'twist' || layout.hold !== 'O' || layout.garbage) return;
  const drill = TWISTS.find((d) => d.piece === layout.queue);
  if (drill && layout.rows.every((r, i) => r === (drill.rows[i - 20 + drill.rows.length] ?? 0)))
    return drill;
}

export function twistName(piece: string, lines: number): string {
  return piece + '-spin ' + ['clear', 'single', 'double', 'triple', 'quad'][lines];
}
