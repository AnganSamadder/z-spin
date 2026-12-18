import { TETROMINO_KEYS, TETROMINOES } from '../../constants';
import { Round } from '../logic/Round';
import { recordDig } from '../logic/Dig';
import type { Mode, Warning } from '../logic/Pressure';
import type { Observation } from './Planner';

// A disposable board for a route check, including offline diagnostics.
// Only advance it as far as the supplied previews support. Its filler
// pieces, packet times and gaps are unrelated to the original game.
export class Snapshot extends Round {
  private readonly notice: Warning | null;
  private readonly limit?: number;
  private readonly task?: Observation['finish'];
  constructor(mode: Mode, input: Observation) {
    super(
      mode === 'lab' && input.dig ? 'dig' : mode === 'lab' && input.escape ? 'rescue' : mode,
      1,
    );
    this.notice = input.warning;
    if (mode === 'blind') this.quietLocks = input.quietLocks ?? 0;
    // A position starts at lock zero, wherever it was copied from.
    // Only the remaining allowance matters, not the original seed.
    this.limit = mode === 'clear' ? input.goal : undefined;
    this.task = mode === 'lab' ? input.finish : undefined;
    this.incoming = input.incoming;
    const s = this.state;
    s.reset(1);
    const typeKey = TETROMINO_KEYS[input.queue[0]];
    const { shapes, color } = TETROMINOES[typeKey];
    const { x, y, rotation } = input;
    s.currentTetromino = { typeKey, x, y, rotation, shape: shapes[rotation], color };
    s.nextTetrominoQueue = Array.from(input.queue.slice(1), (i) => ({
      typeKey: TETROMINO_KEYS[i],
    }));
    s.heldTetromino = input.held === -1 ? null : { typeKey: TETROMINO_KEYS[input.held] };
    s.garbage.set(input.garbage);
    s.board.forEach((row, i) =>
      row.forEach((_, x) => {
        if (input.rows[i] & (1 << x)) row[x] = 0x808080;
      }),
    );
    s.canHold = input.canHold;
    s.isPieceLanded = this.physics.checkCollision(x, y + 1, shapes[rotation]);
    s.comboCount = input.combo;
    s.totalLinesCleared = input.lines;
    s.backToBackActive = input.b2b;
    s.backToBackCount = Number(input.b2b);
    s.lastAction = input.rotated ? 'rotate' : 'none';
    if (this.dig) {
      this.dig.gap = null;
      this.dig.trail.length = 0;
      recordDig(this.dig, s, [], 0);
    }
  }
  get warning() {
    return this.notice;
  }
  get placementLimit() {
    return this.limit;
  }
  get finishGoal() {
    return this.task;
  }
}
