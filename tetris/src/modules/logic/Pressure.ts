import { rescueFor } from './Puzzles';
import { Random } from '../state/Random';
import type { Layout } from './Layout';

export const MODES = {
  zen: 'Free play',
  sprint: '40 lines',
  dig: 'Dig 10',
  deep: 'Dig 16',
  pulse: 'Pulse',
  surge: 'Surge',
  flood: 'Flood',
  torrent: 'Torrent',
  climb: 'Climb',
  burst: 'Survival',
  blind: 'Blind survival',
  battle: 'Duel',
  rush: 'Live duel',
  triple: 'Spin lab',
  rescue: 'Last chance',
  clear: 'Clear lab',
  lab: 'Board lab',
} as const;
export type Mode = keyof typeof MODES;
export type Warning = { in: number; rows: number };

const waves: Partial<Record<Mode, [number, number]>> = {
  pulse: [10, 2],
  surge: [10, 4],
  flood: [8, 4],
  torrent: [9, 5],
  climb: [8, 2],
};

export function duel(mode: Mode): boolean {
  return mode === 'battle' || mode === 'rush';
}

export function timed(mode: Mode): boolean {
  return mode === 'sprint' || mode === 'dig' || mode === 'deep';
}

export function survivalMode(mode: Mode): boolean {
  return mode === 'burst' || mode === 'blind' || Object.hasOwn(waves, mode);
}

export function period(mode: Mode): number {
  return waves[mode]?.[0] ?? (mode === 'rescue' ? 1 : 15);
}

export class Pressure {
  private readonly random: Random;
  private next = 0;
  private amount = 0;

  constructor(
    private readonly mode: Mode,
    seed: number,
    private readonly layout?: Layout,
  ) {
    this.random = new Random(Math.imul(seed, 0x741d25f9) ^ 0xcef06cf7);
    if (layout?.wave) {
      this.next = layout.wave.in;
      this.amount = layout.wave.rows;
    } else if (mode === 'burst' || mode === 'blind') {
      this.next = this.interval();
      this.amount = this.packet();
    } else if (mode === 'rescue') {
      const rescue = rescueFor(seed);
      this.next = rescue.pieces;
      this.amount = rescue.amount;
    } else {
      [this.next, this.amount] = waves[mode] ?? [0, 0];
    }
  }

  clone(): Pressure {
    return Object.assign(new Pressure(this.mode, 1), this, { random: this.random.clone() });
  }

  private interval(): number {
    return 5 + Math.floor(this.random.next() * 11);
  }

  // Draw the next interval before the current amount to match the study.
  private packet(): number {
    this.following = this.next + this.interval();
    return 1 + Math.floor(this.random.next() * 7);
  }
  private following = 0;

  warning(turn: number): Warning | null {
    if (!this.next || this.mode === 'blind') return null;
    return { in: this.next - turn + 1, rows: this.amount };
  }

  arrive(turn: number): number {
    if (turn !== this.next) return 0;
    const rows = this.amount;
    if (this.layout?.wave) {
      this.next = this.layout.task === 'waves' ? this.next + this.layout.wave.in : 0;
    } else if (this.mode === 'burst' || this.mode === 'blind') {
      this.next = this.following;
      this.amount = this.packet();
    } else {
      // Announce the new level only after the fifth wave has risen.
      if (this.mode === 'climb' && turn % 40 === 0) this.amount = Math.min(7, rows + 1);
      this.next += waves[this.mode]?.[0] ?? 0;
      if (this.mode === 'rescue') this.next = 0;
    }
    return rows;
  }
}

export function offense(
  lines: number,
  spin: boolean,
  perfect: boolean,
  previousB2B: boolean,
  streak: number,
): number {
  if (!lines) return 0;
  const paidSpin = spin && !perfect;
  const base = paidSpin ? [0, 2, 4, 6][lines] : [0, 0, 1, 2, 4][lines];
  const combo = Math.min(4, Math.max(0, Math.floor((streak - 1) / 2)));
  return base + Number(previousB2B && (paidSpin || lines === 4)) + 6 * Number(perfect) + combo;
}

// Only attacks received before this turn can be canceled. A pair of
// simultaneous attacks crosses after both sides have finished their turn.
export function exchange(incoming: number, attack: number, cleared: boolean) {
  const canceled = Math.min(incoming, attack);
  const rise = cleared ? 0 : Math.min(incoming - canceled, 6);
  return { canceled, sent: attack - canceled, rise, waiting: incoming - canceled - rise };
}
