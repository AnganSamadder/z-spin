import type { Match, Replay } from './Match';
import { survivalMode } from './Pressure';
import type { Round } from './Round';

// Timed challenges race the recording's active clock. In survival the
// boards get the same waves at the same lock, even at different speeds.
export class GhostRace {
  private ghost: Match;
  readonly outlast: boolean;
  /** Milliseconds to match, or the losing piece to survive. */
  readonly target: number;
  /** Clock to beat when starting from the reviewed piece. */
  readonly finishTarget: number | null = null;
  // The reviewed piece starts just after its previous lock. Do not copy
  // half an input sequence, a blocked hold, or the loss itself.
  readonly checkpoint: number;
  readonly startCursor: number;
  private readonly startTime: number;

  static available(film: Replay): boolean {
    return (
      film.timeToBeat !== null || (survivalMode(film.mode) && film.ended && film.turnCount > 0)
    );
  }

  // A shared timestamp can put the ghost at the finish before the
  // selected piece. A failed hold in Survival still gets a turn.
  private static before(film: Replay, piece: number): number {
    return piece === 1 ? 0 : film.inputAt(film.locks[piece - 2] - 1)![0];
  }

  static canStart(film: Replay, piece: number): boolean {
    if (!Number.isInteger(piece) || piece < 1 || !this.available(film)) return false;
    return film.timeToBeat === null
      ? piece <= film.turnCount
      : piece <= film.locks.length && this.before(film, piece) < film.timeToBeat;
  }

  // Only an explicit piece selection offers a timed finish. Watching an
  // input in an ordinary race must never move the starting line.
  constructor(
    readonly film: Replay,
    readonly rate: number,
    anchor: number | { fromPiece: number } = 0,
    fromHere = false,
  ) {
    if (!GhostRace.available(film) || ![0.25, 0.5, 1, 2, 4].includes(rate))
      throw Error('Choose a finished race or survival replay and a playback speed.');
    this.outlast = film.timeToBeat === null;
    if (typeof anchor === 'number') {
      if (!Number.isInteger(anchor) || anchor < 0 || anchor > film.locks.length)
        throw new RangeError('Invalid replay turn');
      this.checkpoint = this.outlast ? Math.min(anchor, film.turnCount - 1) : 0;
    } else {
      const n = anchor.fromPiece;
      if (film.timeToBeat === null || !Number.isInteger(n) || n < 1 || n > film.locks.length)
        throw new RangeError('Invalid finish piece');
      this.checkpoint = GhostRace.canStart(film, n) ? n - 1 : 0;
      if (this.checkpoint)
        this.finishTarget = Math.ceil((film.timeToBeat - GhostRace.before(film, n)) / rate);
    }
    this.startCursor = fromHere && this.checkpoint ? film.locks[this.checkpoint - 1] : 0;
    this.ghost = film.seek(this.startCursor);
    this.startTime = this.ghost.time;
    this.target =
      film.timeToBeat === null
        ? film.turnCount
        : Math.ceil((film.timeToBeat - this.startTime) / rate);
  }

  start(): Match {
    return this.film.seek(this.startCursor);
  }

  ready(match: Match): boolean {
    return match.actions.length === this.startCursor && match.time === this.startTime;
  }

  // The player's history retains its original timestamps for export.
  elapsed(time: number): number {
    return this.outlast ? time : Math.max(0, time - this.startTime);
  }

  otherStart(): GhostRace {
    if (!this.checkpoint) throw Error('This race starts on the first piece.');
    const anchor = this.outlast ? this.checkpoint : { fromPiece: this.checkpoint + 1 };
    return new GhostRace(this.film, this.rate, anchor, !this.startCursor);
  }

  // Count only pieces the player survived. A blocked hold ends the game
  // before placing the active piece, leaving the previous successful lock.
  margin(player: Round): number {
    const failed = player.last && player.last.status !== 'playing';
    return player.state.totalPiecesPlaced - Number(!!failed) - (this.target - 1);
  }

  // Only compare completed attempts. The replay clock and the finish
  // readout both round the last input to the nearest millisecond.
  outcome(match: Match): 'win' | 'draw' | 'loss' {
    const player = match.rounds[0];
    if (!this.outlast && player.status !== 'cleared') return 'loss';
    const lead = this.outlast
      ? this.margin(player)
      : this.target - Math.round(this.elapsed(match.time));
    return lead > 0 ? 'win' : lead === 0 ? 'draw' : 'loss';
  }

  at(elapsed: number, placed = 0): Round {
    const clock = this.outlast
      ? undefined
      : this.startTime + Math.floor(Math.min(this.target, elapsed) * this.rate);
    const index =
      clock === undefined
        ? placed >= this.target
          ? this.film.length
          : (this.film.locks[placed - 1] ?? 0)
        : this.startCursor && elapsed === 0
          ? this.startCursor
          : this.film.positionAt(clock);
    const cursor = this.ghost.actions.length;
    if (index < cursor || index - cursor > 192) this.ghost = this.film.seek(index);
    else if (index > cursor) this.film.advance(this.ghost, index, clock);
    return this.ghost.rounds[0];
  }
}
