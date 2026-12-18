import type { GameState } from '../state/GameState';
import type { TetrominoState } from '../../types';
import {
  BOARD_WIDTH_BLOCKS,
  LOGICAL_BOARD_HEIGHT_BLOCKS,
  TETROMINOES,
  KICK_DATA_JLSTZ,
  KICK_DATA_I,
  V2_KICK_DATA_I,
  V2_KICK_DATA_JLSTZ,
  BUFFER_ZONE_HEIGHT,
} from '../../constants';

type SpawnResult = { success: boolean; landed: boolean; gameOver: boolean };

const CLEAR_SCORES = [
  { name: 'SINGLE', normal: 100, spin: 200 },
  { name: 'DOUBLE', normal: 300, spin: 600 },
  { name: 'TRIPLE', normal: 500, spin: 1200 },
  { name: 'TETRIS', normal: 800, spin: 1600 },
];

export interface LockEvent {
  typeKey: keyof typeof TETROMINOES;
  x: number;
  y: number;
  rotation: number;
  /** Logical coordinates before row removal, ordered top to bottom, then left to right. */
  cells: { x: number; y: number }[];
  clearedRows: number[];
  /** True only when a T-spin was credited for a line clear. */
  spin: boolean;
  /** No scoring bonus. An immobile J, L, S, Z or I rotated into a clear. */
  twist?: true;
  perfectClear: boolean;
  /** Points from this lock, including its hard drop but excluding earlier soft drops. */
  scoreDelta: number;
  /** Cells travelled by the hard drop itself, zero for timed locks. */
  dropDistance: number;
  b2bCount: number;
  comboCount: number;
}

export interface LockResult {
  clearedLines: number;
  gameOver: boolean;
  displayInfo?: { clearType: string; b2bCount: number; comboCount: number };
  /** Present on an actual placement, including a hidden lock-out. */
  lock?: LockEvent;
}

export class Physics {
  constructor(private readonly gameState: GameState) {}

  public checkCollision(
    pivotBoardX: number,
    pivotBoardY: number,
    shape: number[][],
    pieceTypeKey?: keyof typeof TETROMINOES,
  ): boolean {
    const typeKey =
      pieceTypeKey || (this.gameState.currentTetromino?.typeKey as keyof typeof TETROMINOES);
    const pivot = TETROMINOES[typeKey].pivot;

    for (let r_shape = 0; r_shape < shape.length; r_shape++) {
      for (let c_shape = 0; c_shape < shape[r_shape].length; c_shape++) {
        if (shape[r_shape][c_shape]) {
          const boardX = pivotBoardX + (c_shape - pivot.c);
          const boardY = pivotBoardY + (r_shape - pivot.r);

          if (boardX < 0 || boardX >= BOARD_WIDTH_BLOCKS || boardY >= LOGICAL_BOARD_HEIGHT_BLOCKS) {
            return true; // Collision with walls or floor
          }
          if (
            boardY >= 0 &&
            this.gameState.board[boardY] &&
            this.gameState.board[boardY][boardX] !== null
          ) {
            return true; // Collision with another block
          }
        }
      }
    }
    return false;
  }

  public rotate(
    direction: 'clockwise' | 'counter-clockwise' | '180',
    legacyKicks = false,
  ): {
    success: boolean;
    landed: boolean;
  } {
    if (!this.gameState.currentTetromino || this.gameState.gameOver) {
      return { success: false, landed: false };
    }
    const typeKey = this.gameState.currentTetromino.typeKey as keyof typeof TETROMINOES;
    if (typeKey === 'O') return { success: false, landed: this.gameState.isPieceLanded };

    const tetrominoData = TETROMINOES[typeKey];
    const currentRotationState = this.gameState.currentTetromino.rotation;

    let rotationAmount: number;
    switch (direction) {
      case 'clockwise':
        rotationAmount = 1;
        break;
      case 'counter-clockwise':
        rotationAmount = 3;
        break;
      case '180':
        rotationAmount = 2;
        break;
    }

    const nextRotationState = (currentRotationState + rotationAmount) % 4;
    const nextShape = tetrominoData.shapes[nextRotationState];

    const kickTableKey = `${currentRotationState}->${nextRotationState}`;
    const table =
      typeKey === 'I'
        ? legacyKicks
          ? V2_KICK_DATA_I
          : KICK_DATA_I
        : legacyKicks
          ? V2_KICK_DATA_JLSTZ
          : KICK_DATA_JLSTZ;
    const kicks = table[kickTableKey as keyof typeof table] ?? [[0, 0]];

    for (let i = 0; i < kicks.length; i++) {
      const kick = kicks[i];
      const newX = this.gameState.currentTetromino.x + kick[0];
      const newY = this.gameState.currentTetromino.y - kick[1]; // SRS Y-kicks are inverse of board coordinates
      if (!this.checkCollision(newX, newY, nextShape)) {
        this.gameState.currentTetromino.x = newX;
        this.gameState.currentTetromino.y = newY;
        this.gameState.currentTetromino.shape = nextShape;
        this.gameState.currentTetromino.rotation = nextRotationState;
        this.gameState.lastAction = 'rotate';
        this.gameState.lastKickOffset = { x: kick[0], y: kick[1] };
        return { success: true, landed: this.updateLanding(this.gameState.currentTetromino) };
      }
    }
    return { success: false, landed: this.gameState.isPieceLanded };
  }

  private updateLanding(piece: TetrominoState): boolean {
    const landedAfterMove = this.checkCollision(piece.x, piece.y + 1, piece.shape);

    // Reset lock resets only if the piece moves away from the ground
    if (!landedAfterMove && this.gameState.isPieceLanded) {
      this.gameState.lockResetsCount = 0;
    }

    this.gameState.isPieceLanded = landedAfterMove;
    return landedAfterMove;
  }

  private clearRotation(action: 'move' | 'hard_drop' | 'none'): void {
    this.gameState.lastAction = action;
    this.gameState.lastKickOffset = null;
  }

  public moveBlockDown(isSoftDrop: boolean): { landed: boolean; gameOver: boolean } {
    const state = this.gameState;
    const piece = state.currentTetromino;
    if (!piece || state.gameOver) return { landed: false, gameOver: state.gameOver };

    if (this.checkCollision(piece.x, piece.y + 1, piece.shape)) {
      state.isPieceLanded = true;
      return { landed: true, gameOver: false };
    }
    piece.y++;
    if (isSoftDrop) state.score++;
    state.lockResetsCount = 0;
    this.clearRotation('move');
    return { landed: this.updateLanding(piece), gameOver: false };
  }

  public moveBlockLeft(): { success: boolean; landed: boolean } {
    return this.moveHorizontally(-1, false);
  }

  public moveBlockRight(): { success: boolean; landed: boolean } {
    return this.moveHorizontally(1, false);
  }

  public moveAllTheWayLeft(): { success: boolean; landed: boolean } {
    return this.moveHorizontally(-1, true);
  }

  public moveAllTheWayRight(): { success: boolean; landed: boolean } {
    return this.moveHorizontally(1, true);
  }

  private moveHorizontally(step: -1 | 1, toWall: boolean): { success: boolean; landed: boolean } {
    const state = this.gameState;
    const piece = state.currentTetromino;
    if (!piece || state.gameOver) return { success: false, landed: false };
    const startX = piece.x;
    while (!this.checkCollision(piece.x + step, piece.y, piece.shape)) {
      piece.x += step;
      if (!toWall) break;
    }
    if (piece.x === startX) return { success: false, landed: state.isPieceLanded };
    this.clearRotation('move');
    return { success: true, landed: this.updateLanding(piece) };
  }

  private dropToBottom(piece: TetrominoState, action: 'move' | 'hard_drop'): number {
    const startY = piece.y;
    while (!this.checkCollision(piece.x, piece.y + 1, piece.shape)) piece.y++;
    const distance = piece.y - startY;
    // A stationary drop preserves the last successful action, including a rotation.
    if (distance > 0) {
      this.clearRotation(action);
      this.gameState.lockResetsCount = 0;
    }
    this.gameState.isPieceLanded = true;
    return distance;
  }

  public moveToBottom(): { landed: boolean } {
    const state = this.gameState;
    const piece = state.currentTetromino;
    if (!piece || state.gameOver) return { landed: false };
    state.score += this.dropToBottom(piece, 'move');
    return { landed: true };
  }

  public performHardDrop(): LockResult {
    const state = this.gameState;
    const piece = state.currentTetromino;
    if (!piece || state.gameOver || this.checkCollision(piece.x, piece.y, piece.shape)) {
      return { clearedLines: 0, gameOver: state.gameOver };
    }
    const distance = this.dropToBottom(piece, 'hard_drop');
    const result = this.lockTetromino();
    if (result.lock) {
      const dropPoints = distance * 2;
      state.score += dropPoints;
      result.lock.dropDistance = distance;
      result.lock.scoreDelta += dropPoints;
    }
    return result;
  }

  public lockTetromino(): LockResult {
    const state = this.gameState;
    const piece = state.currentTetromino;
    if (!piece || state.gameOver || this.checkCollision(piece.x, piece.y, piece.shape)) {
      return { clearedLines: 0, gameOver: state.gameOver };
    }
    if (!this.updateLanding(piece)) return { clearedLines: 0, gameOver: false };

    const { shape, x, y, rotation, color, typeKey } = piece;
    const { pivot } = TETROMINOES[typeKey];
    // Check the exits before writing any cells. The piece is already
    // grounded. A real descent since the turn has cleared lastAction.
    const wedged =
      typeKey !== 'T' &&
      typeKey !== 'O' &&
      state.lastAction === 'rotate' &&
      this.checkCollision(x, y - 1, shape) &&
      this.checkCollision(x - 1, y, shape) &&
      this.checkCollision(x + 1, y, shape);
    const cells: LockEvent['cells'] = [];
    for (let row = 0; row < shape.length; row++) {
      for (let col = 0; col < shape[row].length; col++) {
        if (!shape[row][col]) continue;
        const cell = { x: x + col - pivot.c, y: y + row - pivot.r };
        cells.push(cell);
        if (cell.y >= 0) state.board[cell.y][cell.x] = color;
      }
    }

    // A hidden lock loses before even a completed row can be removed.
    state.gameOver = cells.some((cell) => cell.y < BUFFER_ZONE_HEIGHT);
    const scoreBefore = state.score;
    const rotatedInSlot = !state.gameOver && this.isTSpin();
    const clearedRows = state.gameOver ? [] : this.clearCompletedRows();
    const clearedLines = clearedRows.length;
    const spin = clearedLines > 0 && rotatedInSlot;
    const perfectClear = clearedLines > 0 && this.isEmptyBoard();
    let displayInfo: LockResult['displayInfo'];
    if (!state.gameOver) {
      state.canHold = true;
      if (clearedLines > 0) {
        displayInfo = this.scoreClear(clearedLines, spin, perfectClear);
      } else {
        state.comboCount = 0;
      }
    }

    state.totalPiecesPlaced++;
    state.currentTetromino = null;
    state.isPieceLanded = false;
    state.lockResetsCount = 0;
    return {
      clearedLines,
      gameOver: state.gameOver,
      displayInfo,
      lock: {
        typeKey,
        x,
        y,
        rotation,
        cells,
        clearedRows,
        spin,
        ...(wedged && clearedLines > 0 && { twist: true as const }),
        perfectClear,
        scoreDelta: state.score - scoreBefore,
        dropDistance: 0,
        b2bCount: state.backToBackCount,
        comboCount: state.comboCount,
      },
    };
  }

  private clearCompletedRows(): number[] {
    const { board } = this.gameState;
    const clearedRows: number[] = [];
    // Top-down removal shifts only rows already visited, preserving original indices.
    for (let y = 0; y < LOGICAL_BOARD_HEIGHT_BLOCKS; y++) {
      if (board[y].every((cell) => cell !== null)) {
        clearedRows.push(y);
        board.splice(y, 1);
        board.unshift(Array(BOARD_WIDTH_BLOCKS).fill(null));
      }
    }
    return clearedRows;
  }

  private scoreClear(
    lines: number,
    spin: boolean,
    perfectClear: boolean,
  ): LockResult['displayInfo'] {
    const state = this.gameState;
    const clear = CLEAR_SCORES[lines - 1] ?? {
      name: `${lines} LINES`,
      normal: lines * 100,
      spin: lines * 400,
    };
    const base = spin ? clear.spin : clear.normal;
    const previousChain = state.backToBackActive ? state.backToBackCount : 0;
    state.backToBackActive = spin || lines === 4;
    state.backToBackCount = state.backToBackActive ? previousChain + 1 : 0;
    state.comboCount++;
    state.totalLinesCleared += lines;

    // Only the base clear earns the back-to-back multiplier.
    state.score += state.backToBackCount > 1 ? Math.floor(base * 1.5) : base;
    state.score += (state.comboCount - 1) * 50;
    if (perfectClear) state.score += 3500;

    const clearType = spin ? `T-SPIN ${clear.name}` : clear.name;
    return {
      clearType: perfectClear ? 'PERFECT CLEAR!' : clearType,
      b2bCount: state.backToBackCount,
      comboCount: state.comboCount,
    };
  }

  private isEmptyBoard(): boolean {
    return this.gameState.board.every((row) => row.every((cell) => cell === null));
  }

  // A rotation in a three-corner slot can be legal without clearing a row.
  // The lock event awards spin points only when that rotation clears lines.
  public isTSpin(): boolean {
    const { currentTetromino: piece, lastAction, board } = this.gameState;
    if (piece?.typeKey !== 'T' || lastAction !== 'rotate') return false;

    let filledCorners = 0;
    for (const y of [piece.y - 1, piece.y + 1]) {
      for (const x of [piece.x - 1, piece.x + 1]) {
        // Only an in-bounds null cell is empty. Walls and the floor count as occupied.
        if (board[y]?.[x] !== null) filledCorners++;
      }
    }
    return filledCorners >= 3;
  }

  public spawnNewTetromino(): SpawnResult {
    const state = this.gameState;
    const next = state.gameOver ? null : state.getNextTetromino();
    if (!next) return { success: false, landed: false, gameOver: state.gameOver };
    return this.spawn(next.typeKey, false);
  }

  public performHold(): SpawnResult {
    const state = this.gameState;
    const { currentTetromino, heldTetromino, canHold, gameOver, isPieceLanded } = state;
    if (gameOver || !canHold || !currentTetromino) {
      return { success: false, gameOver, landed: isPieceLanded };
    }

    const replacement = heldTetromino ?? state.getNextTetromino();
    if (!replacement) return { success: false, gameOver, landed: isPieceLanded };

    state.heldTetromino = { typeKey: currentTetromino.typeKey };
    state.canHold = false;
    const result = this.spawn(replacement.typeKey, heldTetromino !== null);
    // The hold was accepted even if the replacement was blocked.
    return { ...result, success: true };
  }

  private spawn(typeKey: keyof typeof TETROMINOES, fromFilledHold: boolean): SpawnResult {
    const state = this.gameState;
    const { shapes, pivot, color } = TETROMINOES[typeKey];
    const shape = shapes[0];
    const x = Math.floor(BOARD_WIDTH_BLOCKS / 2) - pivot.c;
    // A filled-slot swap uses row 19. A queue spawn puts its lowest cells in row 20.
    let y = BUFFER_ZONE_HEIGHT - pivot.r;
    if (!fromFilledHold) {
      let lowestRow = shape.length - 1;
      while (lowestRow > 0 && !shape[lowestRow].includes(1)) lowestRow--;
      y = BUFFER_ZONE_HEIGHT - (lowestRow - pivot.r);
    }

    this.clearRotation('none');
    state.lockResetsCount = 0;
    if (this.checkCollision(x, y, shape, typeKey)) {
      state.currentTetromino = null;
      state.isPieceLanded = false;
      state.gameOver = true;
      return { success: false, landed: false, gameOver: true };
    }

    state.currentTetromino = { shape, x, y, color, rotation: 0, typeKey };
    state.isPieceLanded = this.checkCollision(x, y + 1, shape);
    return { success: true, landed: state.isPieceLanded, gameOver: false };
  }
}
