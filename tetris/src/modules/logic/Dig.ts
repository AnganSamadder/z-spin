import type { GameState } from '../state/GameState';

type Field = Pick<GameState, 'board' | 'garbage'> | { rows: Uint16Array; garbage: Uint16Array };

// The first gray row has one gap. Consecutive rows with the same gap
// make a shaft. An open shaft is a vertical sight line, not a promise
// that a particular piece fits.
export function digGap(field: Field) {
  const { garbage } = field;
  const row = garbage.findIndex(Boolean);
  if (row < 0) return null;
  const mask = garbage[row];
  const column = 31 - Math.clz32(1023 ^ mask);
  let cover = 0,
    depth = 1;
  for (let y = 20; y < row; y++) {
    const filled =
      'board' in field ? field.board[y][column] !== null : field.rows[y] & (1 << column);
    if (filled) cover++;
  }
  while (garbage[row + depth] === mask) depth++;
  return { row, column, cover, depth };
}

export interface DigTarget {
  column: number;
  start: number;
  opened: number | null;
  end: number | null;
  dug: number;
}
export interface Dig {
  gap: ReturnType<typeof digGap>;
  trail: DigTarget[];
}

// Store lock counts, so replay can seek to the exact moment a gap became
// the top target. Clearing a covered gap with a tuck can skip 'opened'.
export function recordDig(dig: Dig, s: GameState, cleared: readonly number[], dug: number) {
  const turn = s.totalPiecesPlaced;
  const previous = dig.trail.at(-1);
  const finished = dig.gap && cleared.includes(dig.gap.row);
  if (previous) {
    previous.dug += dug;
    if (finished) previous.end = turn;
  }
  const gap = (dig.gap = digGap(s));
  if (!gap) return;
  if (!previous || finished) {
    dig.trail.push({
      column: gap.column,
      start: turn,
      opened: gap.cover ? null : turn,
      end: null,
      dug: 0,
    });
  } else if (!gap.cover && previous.opened === null) previous.opened = turn;
}
