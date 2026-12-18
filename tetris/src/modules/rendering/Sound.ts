import type { Preferences } from '../input/Settings';
import type { Turn } from '../logic/Round';

// The scene calls tick with its own play state. Only an input gesture can
// open the audio device. Pausing never leaves a separate music timer running.
export class Sound {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private music?: GainNode;
  private beat = 0;
  private next = 0;
  private lastImpact = 0;

  constructor(private readonly p: Preferences) {}

  unlock(): void {
    if (this.p.muted || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.bus = this.ctx.createGain();
        this.bus.connect(this.ctx.destination);
        this.music = this.ctx.createGain();
        this.music.connect(this.bus);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  private note(
    key: number,
    delay: number,
    duration: number,
    loud: number,
    type: OscillatorType = 'sine',
    song = false,
    slide = 0,
  ): void {
    if (!this.ctx || !this.bus || !this.music || this.p.muted) return;
    const ctx = this.ctx;
    const wave = ctx.createOscillator(),
      gain = ctx.createGain();
    const t = ctx.currentTime + delay;
    const hz = 440 * 2 ** ((key - 69) / 12);
    wave.type = type;
    wave.frequency.setValueAtTime(hz, t);
    if (slide) wave.frequency.exponentialRampToValueAtTime(hz * 2 ** (slide / 12), t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, loud * (song ? 1 : this.p.sfxVolume)),
      t + 0.007,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    wave.connect(gain);
    gain.connect(song ? this.music : this.bus);
    wave.start(t);
    wave.stop(t + duration + 0.01);
  }

  start(): void {
    this.note(57, 0, 0.23, 0.084, 'triangle');
    this.note(64, 0.072, 0.27, 0.075, 'triangle');
  }

  input(hold: boolean): void {
    this.note(hold ? 62 : 71, 0, hold ? 0.105 : 0.05, 0.034, 'sine', false, hold ? 6 : -4);
  }

  lock(turn: Turn): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (turn.rise) this.note(42, 0, 0.32, 0.075, 'triangle', false, -12);
    const n = turn.lock.clearedRows.length;
    if (n) {
      const keys = turn.lock.perfectClear
        ? [57, 64, 69, 76, 81]
        : turn.lock.spin
          ? [62, 69, 74, 81]
          : turn.lock.twist
            ? [64, 60, 67, 76].slice(0, n + 2)
            : n === 4
              ? [57, 64, 69, 76]
              : [60, 67, 72].slice(0, n + 1);
      keys.forEach((key, i) =>
        this.note(key + Math.min(6, turn.lock.comboCount - 1), 0.035 * i, 0.22, 0.075, 'triangle'),
      );
    } else if (t - this.lastImpact > 0.07) {
      this.note(46, 0, 0.08, 0.1, 'sine', false, -17);
      this.lastImpact = t;
    }
  }

  finish(result: 'win' | 'draw' | 'loss'): void {
    const tune = { win: [62, 66, 69, 74], draw: [62, 69, 62], loss: [55, 50, 43] };
    tune[result].forEach((key, i) => this.note(key, i * 0.115, 0.4, 0.1, 'triangle'));
  }

  tick(active: boolean): void {
    if (!this.ctx || !this.bus || !this.music) return;
    const t = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(this.p.muted ? 0 : this.p.masterVolume, t, 0.015);
    const music = active && this.p.music && !this.p.muted;
    this.music.gain.setTargetAtTime(music ? this.p.musicVolume : 0, t, 0.045);
    if (!music) {
      this.next = 0;
      return;
    }
    if (this.next < t) this.next = t;
    while (this.next < t + 0.13) {
      const root = [38, 34, 41, 36][Math.floor(this.beat / 16) % 4];
      const phase = this.beat % 16;
      const delay = this.next - t;
      if (phase % 4 === 0) this.note(root, delay, 0.53, 0.21, 'triangle', true);
      if (phase % 2 === 1) {
        const step = [19, 24, 26, 31, 24, 19, 26, 24][phase >> 1];
        this.note(root + step, delay, 0.31, 0.07, 'sine', true);
      }
      this.beat++;
      this.next += 60 / 108 / 4;
    }
  }
}
