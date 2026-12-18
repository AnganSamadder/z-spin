import {
  BOARD_WIDTH_BLOCKS as WIDTH,
  LOGICAL_BOARD_HEIGHT_BLOCKS as HEIGHT,
  VISIBLE_BOARD_HEIGHT_BLOCKS as VISIBLE,
  TETROMINO_KEYS,
} from '../../constants';
import type { TetrominoState, HeldTetrominoState } from '../../types';
import { newSeed, Random } from './Random';

export type Kind = TetrominoState['typeKey'];
export const PREVIEWS = 5;
const FULL_BAG = (1 << TETROMINO_KEYS.length) - 1;

export function reveal(mask: number | null, kind: Kind): number | null {
  const piece = 1 << TETROMINO_KEYS.indexOf(kind);
  if (mask === null || !(mask & piece)) return null;
  return mask ^ piece || FULL_BAG;
}

export class GameState {
  board: (number | null)[][] = [];
  // Garbage identity survives a color change and excludes gray puzzle blocks.
  garbage = new Uint16Array(HEIGHT);
  currentTetromino: TetrominoState | null = null;
  nextTetrominoQueue: HeldTetrominoState[] = [];
  private currentBag: Kind[] = [];
  private scripted = 0;
  private drawnMask: number | null = FULL_BAG;
  private pieces!: Random;
  private holes!: Random;
  heldTetromino: HeldTetrominoState | null = null;
  canHold = true;
  score = 0;
  gameOver = false;
  canManipulatePiece = true;
  isPieceLanded = false;
  lockResetsCount = 0;
  readonly maxLockResets = 15;
  comboCount = 0;
  backToBackActive = false;
  backToBackCount = 0;
  lastAction: 'move' | 'rotate' | 'hard_drop' | 'none' = 'none';
  lastKickOffset: { x: number; y: number } | null = null;
  totalKeyPresses = 0;
  humanKeyPresses = 0;
  engineKeyPresses = 0;
  totalPiecesPlaced = 0;
  totalLinesCleared = 0;

  constructor(from: number | GameState = newSeed(), gapSeed?: number) {
    if (typeof from === 'number') {
      this.reset(from, gapSeed ?? from);
      return;
    }
    const active = from.currentTetromino;
    Object.assign(this, from, {
      board: from.board.map((row) => row.slice()),
      garbage: from.garbage.slice(),
      currentTetromino: active && { ...active, shape: active.shape.map((row) => row.slice()) },
      heldTetromino: from.heldTetromino && { ...from.heldTetromino },
      nextTetrominoQueue: from.nextTetrominoQueue.map((piece) => ({ ...piece })),
      currentBag: from.currentBag.slice(),
      pieces: from.pieces.clone(),
      holes: from.holes.clone(),
      lastKickOffset: from.lastKickOffset && { ...from.lastKickOffset },
    });
  }

  clone(): GameState {
    return new GameState(this);
  }

  resetBoard(): void {
    this.board = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));
    this.garbage.fill(0);
  }

  getNextFromBag(): Kind {
    if (!this.currentBag.length) {
      const bag = [...TETROMINO_KEYS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.pieces.next() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.currentBag = bag;
    }
    return this.currentBag.pop()!;
  }

  setCurrentBag(bag: Kind[]): void {
    this.currentBag = [...bag];
    this.drawnMask = null;
  }

  // A practice opening precedes the first shuffled bag. Even repeated
  // pieces in a drill must not change what the bag can contain.
  setOpening(queue: string): void {
    this.nextTetrominoQueue = Array.from(queue, (typeKey) => ({ typeKey: typeKey as Kind }));
    this.scripted = queue.length;
  }

  fillNextQueue(): void {
    while (this.nextTetrominoQueue.length < PREVIEWS) {
      this.nextTetrominoQueue.push({ typeKey: this.getNextFromBag() });
    }
  }

  // Restore the public piece cursor and the independent gap stream of a puzzle.
  skipDraws(pieces: number, gaps: number): void {
    this.fillNextQueue();
    for (let i = 0; i < pieces; i++) this.getNextTetromino();
    for (let i = 0; i < gaps; i++) this.holes.next();
  }

  getNextTetromino(): HeldTetrominoState | null {
    const next = this.nextTetrominoQueue.shift();
    if (!next) return null;
    if (this.scripted) this.scripted--;
    else this.drawnMask = reveal(this.drawnMask, next.typeKey);
    this.fillNextQueue();
    return next;
  }

  // Derive only from active pieces seen so far and the currently public queue.
  bagMask(previews: number): number | null {
    if (this.scripted > previews) return null;
    let mask = this.drawnMask;
    for (const next of this.nextTetrominoQueue.slice(this.scripted, previews)) {
      mask = reveal(mask, next.typeKey);
    }
    return mask;
  }

  reset(seed = newSeed(), gapSeed = seed): void {
    this.pieces = new Random(Math.imul(seed, 0x9e3779b1) ^ 0x631ff22d);
    this.holes = new Random(Math.imul(gapSeed, 0x85ebca6b) ^ 0xb97ee57b);
    this.resetBoard();
    this.score = 0;
    this.heldTetromino = null;
    this.canHold = true;
    this.currentTetromino = null;
    this.canManipulatePiece = true;
    this.gameOver = false;
    this.comboCount = 0;
    this.backToBackActive = false;
    this.backToBackCount = 0;
    this.isPieceLanded = false;
    this.lockResetsCount = 0;
    this.lastAction = 'none';
    this.lastKickOffset = null;
    this.nextTetrominoQueue = [];
    this.currentBag = [];
    this.scripted = 0;
    this.drawnMask = FULL_BAG;
    this.totalKeyPresses = 0;
    this.humanKeyPresses = 0;
    this.engineKeyPresses = 0;
    this.totalPiecesPlaced = 0;
    this.totalLinesCleared = 0;
  }

  // All indices refer to the board before compaction, in ascending order.
  clearGarbage(cleared: readonly number[]): number {
    let dug = 0;
    for (const row of cleared) {
      if (this.garbage[row]) dug++;
      this.garbage.copyWithin(1, 0, row);
      this.garbage[0] = 0;
    }
    return dug;
  }

  // Return whether any occupied cell crossed into the hidden area.
  addCheeseLines(count = 10, aligned = false): boolean {
    if (!Number.isInteger(count) || count < 0 || count > VISIBLE) {
      throw new RangeError('Invalid garbage height');
    }
    if (count === 0) return false;
    this.board.copyWithin(0, count);
    this.garbage.copyWithin(0, count);
    let hole = 0;
    for (let y = HEIGHT - count; y < HEIGHT; y++) {
      if (!aligned || y === HEIGHT - count) hole = Math.floor(this.holes.next() * WIDTH);
      this.board[y] = Array(WIDTH).fill(0x808080);
      this.board[y][hole] = null;
      this.garbage[y] = ((1 << WIDTH) - 1) ^ (1 << hole);
    }
    return this.board.slice(0, HEIGHT - VISIBLE).some((row) => row.some((cell) => cell !== null));
  }
}
