import { duel, survivalMode } from './Pressure';
import type { Replay } from './Match';
import { Playback } from './Playback';

// Whole steps are normally locks. A one-piece lesson can instead
// compare individual inputs, holding each side on its final frame.
function align(track: Playback, at: number): void {
  const { film } = track;
  const index = Math.floor(at);
  const start = index === 0 ? 0 : (film.locks[index - 1] ?? film.length);
  const end = film.locks[index] ?? film.length;
  const cursor = start + Math.floor((end - start) * (at - index));
  if (cursor !== track.cursor) track.seek(cursor);
}

// One exchange in a Duel can contain two placements and a hold.
// Both seats share one recording. A comparison has two independent recordings.
export class TurnClock {
  readonly limit: number;
  playing = false;
  private position = 0;

  constructor(
    private readonly tracks: readonly [Playback] | readonly [Playback, Playback],
    readonly byInput = false,
  ) {
    this.limit = Math.max(
      ...tracks.map((track) => (byInput ? track.film.length : track.film.turnCount)),
    );
  }

  get at(): number {
    return this.position;
  }

  private show(at: number): void {
    for (const track of this.tracks) {
      if (!this.byInput) align(track, at);
      else {
        const cursor = Math.min(track.film.length, Math.floor(at));
        if (cursor !== track.cursor) track.seek(cursor);
      }
    }
    this.position = at;
  }

  seek(at: number): void {
    if (!Number.isFinite(at) || at < 0 || at > this.limit)
      throw new RangeError('Invalid comparison position');
    this.playing = false;
    this.show(at);
  }

  step(direction: 1 | -1): void {
    const at = direction === 1 ? Math.floor(this.at) + 1 : Math.ceil(this.at) - 1;
    this.seek(Math.max(0, Math.min(this.limit, at)));
  }

  toggle(): void {
    if (this.at === this.limit) this.seek(0);
    this.playing = !this.playing;
  }

  update(ms: number, pps: number): void {
    if (!this.playing) return;
    this.show(Math.min(this.limit, this.at + (ms * pps) / 1000));
    if (this.at === this.limit) this.playing = false;
  }
}

export class Comparison extends TurnClock {
  readonly left: Playback;
  readonly right: Playback;
  readonly firstEnd: number;
  readonly split: number | null;

  constructor(
    a: Replay,
    b: Replay,
    readonly ghost?: Replay,
  ) {
    if (a.mode !== b.mode || a.seed !== b.seed)
      throw Error('Choose two replays with the same mode and seed.');
    if (JSON.stringify(a.layout) !== JSON.stringify(b.layout))
      throw Error('Choose runs from the same practice board.');
    if (duel(a.mode)) throw Error('Choose two single-player replays.');
    if (!a.length || !b.length)
      throw Error('A replay is empty. Choose two runs with recorded moves.');
    const left = new Playback(a),
      right = new Playback(b);
    super([left, right]);
    this.left = left;
    this.right = right;
    const lengths = [a.turnCount, b.turnCount];
    this.firstEnd = Math.min(...lengths);
    this.split = a.firstDifferentPiece(b);
    // Two escapes can share a losing recording. Only let the player retry
    // against a loss on the exact turn where both routes leave that run.
    if (
      ghost &&
      (!survivalMode(a.mode) ||
        a.mode !== ghost.mode ||
        a.seed !== ghost.seed ||
        !ghost.ended ||
        ghost.turnCount !== this.split ||
        this.split > this.firstEnd ||
        ghost.firstDifferentPiece(a) !== this.split ||
        ghost.firstDifferentPiece(b) !== this.split)
    ) {
      throw Error('The ghost needs to lose on the shared decision.');
    }
    this.seek((this.split ?? 1) - 1);
  }
}
