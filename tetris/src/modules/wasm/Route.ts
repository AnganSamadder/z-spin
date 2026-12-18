import {
  BUFFER_ZONE_HEIGHT,
  BOARD_WIDTH_BLOCKS,
  LOGICAL_BOARD_HEIGHT_BLOCKS,
  TETROMINOES,
} from '../../constants';
import type { TetrominoState } from '../../types';
import { Physics } from '../logic/Physics';
import { GameState } from '../state/GameState';

export type Landing = {
  type: keyof typeof TETROMINOES;
  x: number;
  y: number;
  rotation: number;
  hold: boolean;
  spin: boolean;
  twist?: true;
};

export type BotCommand =
  | 'hold'
  | 'move_left'
  | 'move_right'
  | 'move_to_left'
  | 'move_to_right'
  | 'move_down'
  | 'soft_drop'
  | 'rotate'
  | 'rotate_ccw'
  | 'rotate_180'
  | 'hard_drop';

type Step = { piece: TetrominoState; parent?: Step; command?: BotCommand };

// Row-major traversal gives sorted IDs. Check the occupied cells, since an I
// piece can have a pivot just outside the left wall.
export function cells(type: Landing['type'], x: number, y: number, rotation: number): number[] {
  if (typeof type !== 'string' || ![x, y, rotation].every(Number.isInteger)) return [];
  const data = TETROMINOES[type];
  const shape = data?.shapes?.[rotation];
  if (!shape) return [];

  const ids: number[] = [];
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const row = y + r - data.pivot.r;
      const col = x + c - data.pivot.c;
      if (row < 0 || row >= LOGICAL_BOARD_HEIGHT_BLOCKS || col < 0 || col >= BOARD_WIDTH_BLOCKS) {
        return [];
      }
      ids.push(row * BOARD_WIDTH_BLOCKS + col);
    }
  }
  return ids;
}

function path(step: Step): BotCommand[] {
  const commands: BotCommand[] = ['hard_drop'];
  for (let s: Step | undefined = step; s?.command; s = s.parent) commands.push(s.command);
  return commands.reverse();
}

function inputs(physics: Physics, type: Landing['type'], legacyKicks: boolean) {
  const moves: [BotCommand, () => { success: boolean; landed: boolean }][] = [
    ['move_left', () => physics.moveBlockLeft()],
    ['move_to_left', () => physics.moveAllTheWayLeft()],
    ['move_right', () => physics.moveBlockRight()],
    ['move_to_right', () => physics.moveAllTheWayRight()],
  ];
  if (type !== 'O') {
    moves.push(
      ['rotate', () => physics.rotate('clockwise', legacyKicks)],
      ['rotate_ccw', () => physics.rotate('counter-clockwise', legacyKicks)],
      ['rotate_180', () => physics.rotate('180', legacyKicks)],
    );
  }
  return moves;
}

export function route(state: GameState, target: Landing, legacyKicks = false): BotCommand[] | null {
  const active = state.currentTetromino;
  if (!active || state.gameOver || !state.canManipulatePiece || !target) return null;
  const { type, x, y, rotation, hold, spin } = target;
  const turn = spin || target.twist;
  if (typeof hold !== 'boolean' || typeof spin !== 'boolean') return null;
  const source = hold ? (state.heldTetromino ?? state.nextTetrominoQueue[0]) : active;
  if (source?.typeKey !== type) return null;
  const goal = cells(type, x, y, rotation);
  if (!goal.length || (turn && type === 'O')) return null;

  // Physics mutates the pose. Borrow the board read-only and let an empty
  // hold take the visible preview without refilling the queue or shuffling.
  const sim = {
    board: state.board,
    currentTetromino: { ...active },
    heldTetromino: state.heldTetromino,
    canHold: state.canHold,
    isPieceLanded: state.isPieceLanded,
    lastAction: state.lastAction,
    getNextTetromino: () => source,
  } satisfies Partial<GameState>;
  const physics = new Physics(sim as GameState);
  const shape = TETROMINOES[type].shapes[rotation];
  if (physics.checkCollision(x, y, shape, type) || !physics.checkCollision(x, y + 1, shape, type)) {
    return null;
  }
  if (hold) {
    const result = physics.performHold();
    if (!result.success || result.gameOver) return null;
  }
  const start = sim.currentTetromino;
  if (
    !start ||
    !Number.isInteger(start.y) ||
    physics.checkCollision(start.x, start.y, start.shape, type)
  ) {
    return null;
  }

  const moves = inputs(physics, type, legacyKicks);

  // Skip only rows where the entire shape is above the stack. Check each
  // remaining step with the same physics used by manual drops.
  const first = state.board.findIndex((row) => row.some((cell) => cell !== null));
  const top = first < 0 ? LOGICAL_BOARD_HEIGHT_BLOCKS : first;
  function dropRow(piece: TetrominoState): number {
    let row = Math.max(piece.y, top + TETROMINOES[type].pivot.r - piece.shape.length);
    while (!physics.checkCollision(piece.x, row + 1, piece.shape, type)) row++;
    return row;
  }

  const queue: (Step & { floor?: number })[] = [];
  const seen = new Set<number>();
  function add(piece: TetrominoState, parent?: Step, command?: BotCommand, knownFloor?: number) {
    const { x, y, rotation } = piece;
    if (y < 0 || y >= LOGICAL_BOARD_HEIGHT_BLOCKS) return;
    const key = (y * (BOARD_WIDTH_BLOCKS + 1) + x + 1) * 4 + rotation;
    if (seen.has(key)) return;
    seen.add(key);
    // Only a drop aligned with the target can end this route. I, S and Z
    // also have an equivalent half-turn with the pivot shifted by one cell.
    // Scan all other columns only if we actually expand the pose.
    let floor = knownFloor;
    if (floor === undefined && !turn && aligned(piece)) {
      floor = dropRow(piece);
      if (matches(piece, floor)) return path({ piece, parent, command });
    }
    queue.push({ piece, parent, command, floor });
  }

  function aligned(piece: TetrominoState) {
    if (piece.rotation === rotation) return piece.x === x;
    return (
      (type === 'I' || type === 'S' || type === 'Z') &&
      (piece.rotation + 2) % 4 === rotation &&
      Math.abs(piece.x - x) <= 1
    );
  }

  function matches(piece: TetrominoState, row: number) {
    if (piece.rotation === rotation) return piece.x === x && row === y;
    const actual = cells(type, piece.x, row, piece.rotation);
    return goal.every((id, i) => id === actual[i]);
  }

  // A zero-distance hard drop preserves a rotation already made by the
  // player. Some kick slots cannot be entered a second time from inside.
  if (turn && !hold && state.lastAction === 'rotate' && matches(start, start.y)) {
    return ['hard_drop'];
  }
  const direct = add(start, undefined, hold ? 'hold' : undefined);
  if (direct) return direct;
  for (const step of queue) {
    const { piece } = step;
    const floor = step.floor ?? dropRow(piece);
    // A vertical move keeps the same drop, which we already checked.
    if (floor > piece.y) add({ ...piece, y: floor }, step, 'soft_drop', floor);
    for (const [command, move] of moves) {
      const next = { ...piece };
      sim.currentTetromino = next;
      const result = move();
      if (!result.success) continue;
      // Check the final turn before deduplicating. A tap may already have
      // reached this pose, but it cannot finish a spin.
      if (turn && result.landed && sim.lastAction === 'rotate' && matches(next, next.y)) {
        return path({ piece: next, parent: step, command });
      }
      const found = add(next, step, command);
      if (found) return found;
    }
    if (floor > piece.y) add({ ...piece, y: piece.y + 1 }, step, 'move_down', floor);
  }
  return null;
}

// Is there a way to lock this draw wholly in view, without Hold? A pose
// below the ceiling is sufficient. A hard drop can only move it farther
// down. New garbage at the bottom cannot change how it gets past the top.
export function entryPath(
  rows: Uint16Array,
  type: Landing['type'],
  rise: number,
): { commands: BotCommand[]; landing: number[] | null } | null {
  if (rows.subarray(BUFFER_ZONE_HEIGHT, BUFFER_ZONE_HEIGHT + rise).some(Boolean)) return null;
  const state = new GameState(1);
  for (let y = BUFFER_ZONE_HEIGHT; y < rows.length - rise; y++) {
    const mask = rows[y + rise];
    if (!mask) continue;
    for (let x = 0; x < BOARD_WIDTH_BLOCKS; x++) {
      if (mask & (1 << x)) state.board[y][x] = 1;
    }
  }
  state.nextTetrominoQueue = [{ typeKey: type }];
  const physics = new Physics(state);
  if (!physics.spawnNewTetromino().success || !state.currentTetromino) return null;

  const moves = inputs(physics, type, false);
  const queue: Step[] = [];
  const seen = new Set<number>();
  function add(piece: TetrominoState, parent?: Step, command?: BotCommand) {
    const key = (piece.y * (BOARD_WIDTH_BLOCKS + 1) + piece.x + 1) * 4 + piece.rotation;
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ piece, parent, command });
  }
  add(state.currentTetromino);
  for (const step of queue) {
    const { piece } = step;
    const first = cells(type, piece.x, piece.y, piece.rotation)[0];
    let missing = BUFFER_ZONE_HEIGHT - Math.floor(first / BOARD_WIDTH_BLOCKS);
    let row = piece.y;
    while (missing > 0 && !physics.checkCollision(piece.x, row + 1, piece.shape, type)) {
      row++;
      missing--;
    }
    if (missing <= 0) {
      // The move is known. Its precise endpoint is known only when it
      // stops before reaching the rows whose gaps have not been revealed.
      while (!physics.checkCollision(piece.x, row + 1, piece.shape, type)) row++;
      const ids = cells(type, piece.x, row, piece.rotation);
      const firstNew = (LOGICAL_BOARD_HEIGHT_BLOCKS - rise) * BOARD_WIDTH_BLOCKS;
      return { commands: path(step), landing: ids[3] < firstNew ? ids : null };
    }
    if (row > piece.y) add({ ...piece, y: row }, step, 'soft_drop');
    if (row > piece.y + 1) add({ ...piece, y: piece.y + 1 }, step, 'move_down');
    for (const [command, move] of moves) {
      state.currentTetromino = { ...piece };
      if (move().success) add(state.currentTetromino, step, command);
    }
  }
  return null;
}
