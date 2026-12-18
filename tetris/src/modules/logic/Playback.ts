import { duel } from './Pressure';
import type { Highlight } from './Highlights';
import { MAX_STRIDE, Replay, type Match } from './Match';

export class Playback {
  position: Match;
  playing = false;
  private clock = 0;
  private clip?: Highlight;

  get nextInput() {
    return this.film.inputAt(this.cursor);
  }

  stepInput(direction: 1 | -1): void {
    const index = this.cursor + direction;
    if (index < 0 || index > this.film.length) return;
    const clip = this.clip;
    this.stopAtInput(index);
    if (clip && index >= clip.from && index < clip.to) this.clip = clip;
  }

  cue(moment: Highlight, includeSetup = false): void {
    if (!this.film.highlights.includes(moment)) throw new RangeError('Unknown replay highlight');
    this.playing = false;
    // Include the builder in a solo lesson. A duel can have another seat's
    // commands between locks, so it always uses the recorded boundary.
    const from =
      includeSetup && !duel(this.film.mode) ? (this.film.locks[moment.turn - 3] ?? 0) : moment.from;
    this.position = this.film.seek(from);
    this.clock = this.position.time;
    this.clip = from === moment.from ? moment : { ...moment, from };
  }

  constructor(readonly film: Replay) {
    this.position = film.seek(0);
    this.clock = this.position.time;
  }

  get cursor(): number {
    return this.position.actions.length;
  }

  toggle(): void {
    if (!this.playing && this.cursor === this.film.length && this.clock === this.film.duration)
      this.seek(0);
    this.playing = !this.playing;
  }

  update(elapsed: number): void {
    if (!this.playing) return;
    this.clock = Math.min(this.film.duration, this.clock + elapsed);
    const index = this.film.positionAt(this.clock);
    // Several commands (and both seats) can share the same timestamp.
    // Clamp the cursor before playing any part of the next move.
    if (this.clip && index >= this.clip.to) {
      this.stopAtInput(this.clip.to);
      return;
    }
    if (index - this.cursor > MAX_STRIDE) this.position = this.film.seek(index, this.clock);
    else this.film.advance(this.position, index, this.clock);
    if (this.clock === this.film.duration) this.playing = false;
  }

  // Duel indexes whole exchanges. A seat may still be waiting on its
  // opponent, or have lost on hold without adding to its own lock count.
  get completedTurns(): number {
    return this.film.mode === 'battle' ? this.bound(true) : this.position.lockCount;
  }

  private bound(includeCurrent: boolean): number {
    const locks = this.film.locks;
    let lo = 0,
      hi = locks.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (locks[mid] < this.cursor || (includeCurrent && locks[mid] === this.cursor)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  // Turn numbers are one-based. Locks already group the two halves of a
  // Duel exchange. The final turn may end on an input without a lock.
  jump(turn: number, after = false): void {
    if (!Number.isInteger(turn) || turn < 1 || turn > this.film.turnCount)
      throw new RangeError('Turn outside the recording');
    const locks = this.film.locks;
    this.seek(after ? (locks[turn - 1] ?? this.film.length) : (locks[turn - 2] ?? 0));
  }

  step(direction: 1 | -1): void {
    const locks = this.film.locks;
    const lo = this.bound(direction === 1);
    this.seek(direction === 1 ? (locks[lo] ?? this.film.length) : (locks[lo - 1] ?? 0));
  }

  // An ordinary seek to the end includes any idle recording time.
  // A clip or a single input must stop before that time elapses.
  private stopAtInput(index: number): void {
    if (index !== this.film.length) return this.seek(index);
    this.seek(index - 1);
    this.film.advance(this.position, index, this.film.inputAt(index - 1)![0]);
    this.clock = this.position.time;
  }

  seek(index: number): void {
    this.clip = undefined;
    this.playing = false;
    if (index < this.cursor || index - this.cursor > 192) this.position = this.film.seek(index);
    else this.film.advance(this.position, index);
    this.clock = this.position.time;
  }
}
