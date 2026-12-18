import type { Match } from '../logic/Match';
import { Round } from '../logic/Round';
import { occupancy } from './Protocol';
import { route, type BotCommand } from './Route';

// Work backwards only when a player opens analysis. A recording with
// thousands of locks needs no additional searches or per-turn snapshots.
export function finesse(match: Match) {
  const g = match.rounds[0],
    turn = g.last;
  if (!turn || turn.status === 'hidden') return null;
  const { actions } = match;
  let used = 0,
    hold = false,
    clock = false,
    locked = false,
    i = actions.length;
  while (i--) {
    const [, side, source, command] = actions[i];
    if (side !== 0) continue;
    if (command === 'cheese') return null; // The practice field changed mid-piece.
    if (command === 'hard_drop' || command === 'lock') {
      if (locked) break;
      locked = true;
    }
    if (!locked) continue;
    if (source === 'clock') clock = true;
    else used++;
    if (command === 'hold') hold = true;
  }
  if (!locked) return null;

  // Reverse the most recent rise, restore full rows, then remove the
  // four squares. All rows discarded by a legal rise were empty sky.
  const shadow = new Round('zen', 1),
    s = shadow.state;
  const { lock, rise } = turn;
  for (let y = rise; y < 40; y++) s.board[y] = g.state.board[y - rise].slice();
  for (const y of lock.clearedRows.slice().reverse()) {
    s.board.shift();
    s.board.splice(y, 0, Array(10).fill(0));
  }
  for (const { x, y } of lock.cells) s.board[y][x] = null;
  const before = occupancy(s.board);

  // Any earlier successful hold leaves the slot filled forever. The
  // original puzzle can also start with a piece in reserve.
  const piece = { typeKey: lock.typeKey };
  s.nextTetrominoQueue = [piece];
  if (hold) {
    while (i >= 0 && (actions[i][1] !== 0 || actions[i][3] !== 'hold')) i--;
    if (i >= 0 || match.layout?.hold || new Round(match.mode, match.seed).state.heldTetromino)
      s.heldTetromino = piece;
    if (shadow.physics.performHold().gameOver) return null;
  } else if (!shadow.physics.spawnNewTetromino().success) return null;

  const path = route(s, {
    type: lock.typeKey,
    x: lock.x,
    y: lock.y,
    rotation: lock.rotation,
    spin: lock.spin,
    hold: false,
  });
  if (!path || !path.every((c) => shadow.apply(c, 'engine'))) return null;
  const result = shadow.last?.lock;
  if (
    !result ||
    (lock.spin && !result.spin) ||
    !result.cells.every(({ x, y }, k) => x === lock.cells[k].x && y === lock.cells[k].y)
  )
    return null;
  const commands: BotCommand[] = hold ? ['hold', ...path] : path;
  return { index: turn.index, used, commands, clock, before, spin: result.spin };
}
