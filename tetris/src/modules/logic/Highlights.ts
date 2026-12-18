import type { Kind as Piece } from '../state/GameState';
import type { Side } from './Match';
import type { Turn } from './Round';

type Kind =
  | 'spin'
  | 'twist'
  | 'perfect'
  | 'combo'
  | 'quad'
  | 'escape'
  | 'dig'
  | 'attack'
  | 'cancel'
  | 'finish';

export interface Highlight {
  readonly kind: Kind;
  /** Keep one best twist per shape, even in long demonstrations. */
  readonly piece?: Piece;
  readonly side: Side;
  /** One-based piece number on this board. */
  readonly turn: number;
  readonly value: number;
  /** Input cursors immediately before and after the play. */
  readonly from: number;
  readonly to: number;
}

// Keep only the first best example of each kind. Copying a checkpoint
// shares these immutable clips without retaining a Turn or a board.
export class Highlights {
  private best: Record<string, Highlight> = {};
  private previous = 0;
  private streak = 0;
  private turn = 0;

  constructor(private readonly side: Side) {}

  clone(): Highlights {
    const next = new Highlights(this.side);
    next.best = { ...this.best };
    next.previous = this.previous;
    next.streak = this.streak;
    next.turn = this.turn;
    return next;
  }

  list(): Highlight[] {
    return Object.values(this.best);
  }

  add(event: Turn | null, to: number): void {
    // A blocked hold ends a game without placing another piece. In a
    // simultaneous exchange that seat still has its previous Turn.
    if (!event || event.index <= this.turn || event.status === 'hidden') return;
    this.turn = event.index;
    const { lock, sent, canceled, status, rise, headroom, dug } = event;
    if (lock.comboCount === 1) this.streak = this.previous;
    if (lock.comboCount >= 3) this.keep('combo', lock.comboCount, to, this.streak);
    if (lock.twist) this.keep('twist', lock.clearedRows.length, to, this.previous, lock.typeKey);
    if (lock.spin) this.keep('spin', lock.clearedRows.length, to);
    if (lock.perfectClear) this.keep('perfect', 1, to);
    if (lock.clearedRows.length === 4) this.keep('quad', 4, to);
    if (dug >= 2) this.keep('dig', dug, to);
    if (sent >= 3) this.keep('attack', sent, to);
    if (canceled >= 2) this.keep('cancel', canceled, to);
    const free = headroom - rise;
    if (rise && free <= 6 && (status === 'playing' || status === 'cleared')) {
      this.keep('escape', free, to);
    }
    if (status === 'cleared') this.keep('finish', 1, to);
    this.previous = to;
  }

  private keep(kind: Kind, value: number, to: number, from = this.previous, piece?: Piece): void {
    const key = piece ?? kind;
    const prior = this.best[key];
    if (prior && (kind === 'escape' ? prior.value <= value : prior.value >= value)) return;
    this.best[key] = Object.freeze({
      kind,
      ...(piece && { piece }),
      side: this.side,
      turn: this.turn,
      value,
      from,
      to,
    });
  }
}
