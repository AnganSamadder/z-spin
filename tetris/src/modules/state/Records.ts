import type { Match, Replay } from '../logic/Match';
import { duel, MODES, survivalMode, timed, type Mode } from '../logic/Pressure';
import { PUZZLES, RESCUES } from '../logic/Puzzles';

const KEY = 'zspin.runs.v2';
const LIMIT = 600_000;
// At most one short recording for each timed and survival mode.
const FINISH_LIMIT = 40_000;

export interface Run {
  data: string;
  partial?: boolean;
  seed: number;
  mode: Mode;
  locks: number;
  assisted: boolean;
}

function metric(match: Match): number | null {
  const game = match.rounds[0];
  const mode = match.mode;
  if (timed(mode)) return game.status === 'cleared' ? Math.round(match.time) : null;
  if (duel(mode) || mode === 'triple' || mode === 'rescue' || mode === 'clear' || mode === 'lab')
    return null;
  return mode === 'zen' ? game.state.score : game.state.totalPiecesPlaced;
}

function valid(item: Run): boolean {
  return (
    !!item &&
    !item.partial &&
    typeof item.data === 'string' &&
    item.data.length <= LIMIT &&
    typeof item.assisted === 'boolean' &&
    typeof item.mode === 'string' &&
    Object.hasOwn(MODES, item.mode) &&
    Number.isInteger(item.seed) &&
    item.seed >= 0 &&
    item.seed <= 4294967295 &&
    Number.isInteger(item.locks) &&
    item.locks >= 0
  );
}

interface Finish extends Run {
  target: number; // Milliseconds, or the fatal turn (possibly a blocked hold).
}

function eligible(run: Finish): boolean {
  return (
    valid(run) &&
    !run.assisted &&
    run.locks > 0 &&
    run.data.length <= FINISH_LIMIT &&
    Number.isSafeInteger(run.target) &&
    run.target > 0 &&
    (timed(run.mode) ||
      (survivalMode(run.mode) && (run.target === run.locks || run.target === run.locks + 1)))
  );
}

// Local metadata is only a label. Resolve a race against the verified replay.
export function matchesFinish(film: Replay, run: Finish): boolean {
  if (
    !eligible(run) ||
    !film.ended ||
    film.seed !== run.seed ||
    film.mode !== run.mode ||
    film.locks.length !== run.locks
  )
    return false;
  if ((timed(run.mode) ? film.timeToBeat : film.turnCount) !== run.target) return false;
  return film.seek(film.length).rounds[0].state.engineKeyPresses === 0;
}

function newest(first: Run[], older: Run[]): Run[] {
  return [...first, ...older.filter((r) => !first.some((item) => item.data === r.data))].slice(
    0,
    3,
  );
}

export class Book {
  recent: Run[] = [];
  private saved: Run[] = [];
  private finishes = new Map<Mode, Finish>();
  private storedFinishes: Finish[] = [];
  private scores: Partial<Record<Mode, number>> = {};
  private puzzles: Record<number, 'assisted' | 'solo'> = {};
  private stored: string | null = null;
  private pending = false;

  constructor(private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.refresh();
  }

  private refresh(): void {
    try {
      const data = (this.storage ?? localStorage).getItem(KEY);
      if (!data || this.stored === data) return;
      const raw = JSON.parse(data);
      if (Array.isArray(raw.recent)) {
        const local = this.recent.filter((r) => this.temporary(r));
        this.saved = raw.recent.filter(valid).slice(0, 3);
        this.recent = newest(local, this.saved);
      }
      this.storedFinishes = [];
      if (Array.isArray(raw.finishes)) {
        for (const run of raw.finishes) {
          if (!eligible(run) || this.storedFinishes.some((item) => item.mode === run.mode))
            continue;
          this.storedFinishes.push(run);
          this.offer(run);
        }
      }
      for (const mode of Object.keys(MODES) as Mode[]) {
        const best = raw.scores?.[mode];
        if (Number.isSafeInteger(best) && best > 0) this.consider(mode, best);
      }
      for (const { seed } of [...PUZZLES, ...RESCUES]) {
        const value = raw.puzzles?.[seed];
        if (value === 'solo' || (value === 'assisted' && !this.puzzles[seed]))
          this.puzzles[seed] = value;
      }
      this.stored = data;
    } catch {
      /* Local storage may be disabled. The game still runs in memory. */
    }
  }

  best(mode: Mode): number | null {
    return this.scores[mode] ?? null;
  }
  temporary(run: Run): boolean {
    return !this.saved.some((r) => r.data === run.data);
  }
  puzzleStatus(seed: number): 'assisted' | 'solo' | undefined {
    return this.puzzles[seed];
  }

  private offer(run: Finish): void {
    const previous = this.finishes.get(run.mode);
    if (
      !previous ||
      (timed(run.mode) ? run.target < previous.target : run.target > previous.target)
    ) {
      this.finishes.set(run.mode, run);
    }
  }

  ghosts() {
    this.refresh();
    return Array.from(this.finishes.values(), (run) => ({
      ...run,
      temporary: !this.storedFinishes.some((item) => item.data === run.data),
    }));
  }

  private consider(mode: Mode, record: number): void {
    const prev = this.best(mode);
    if (prev === null || (timed(mode) ? record < prev : record > prev)) this.scores[mode] = record;
  }

  keep(match: Match, assisted: boolean): boolean {
    if (!match.lockCount) return true;
    // Another tab may have archived a run since this tab opened.
    this.refresh();
    const { mode, seed } = match;
    assisted ||= mode === 'lab' || match.rounds[0].state.engineKeyPresses > 0;
    if (
      match.rounds[0].challenge &&
      match.rounds[0].status === 'cleared' &&
      this.puzzles[seed] !== 'solo'
    ) {
      this.puzzles[seed] = assisted ? 'assisted' : 'solo';
    }
    const record = metric(match);
    if (!assisted && record) this.consider(mode, record);
    const run = match.recording(LIMIT);
    if (
      !assisted &&
      record &&
      match.ended &&
      (timed(mode) || survivalMode(mode)) &&
      valid({ seed, mode, assisted, ...run })
    ) {
      const last = match.actions.at(-1)!;
      const target = timed(mode) ? last[0] : match.lockCount + Number(last[3] === 'hold');
      const copy = run.data.length <= FINISH_LIMIT ? run : match.recording(FINISH_LIMIT);
      const finish = { mode, seed, assisted, target, ...copy };
      if (eligible(finish)) this.offer(finish);
    }
    // Keep a downloadable copy in the tab without evicting a saved run for it.
    this.recent = newest([{ seed, mode, assisted, ...run }], this.recent);
    return this.write() && valid(this.recent[0]);
  }

  // Space may have returned without another lock in this tab.
  retry(): void {
    if (!this.pending) return;
    this.refresh();
    this.write();
  }

  private write(): boolean {
    const recent = newest(this.recent.filter(valid), this.saved);
    const all = [...this.finishes.values()];
    const store = (finishes: Finish[]) => {
      const next = JSON.stringify({ recent, scores: this.scores, puzzles: this.puzzles, finishes });
      (this.storage ?? localStorage).setItem(KEY, next);
      this.saved = recent;
      this.stored = next;
      this.storedFinishes = finishes;
      this.pending = finishes !== all;
      return true;
    };
    try {
      return store(all);
    } catch {
      // A new ghost must never cost the player a score, recent run or older ghost.
      this.pending = true;
      if (all.some((run) => !this.storedFinishes.some((item) => item.data === run.data))) {
        try {
          return store(this.storedFinishes);
        } catch {
          /* Retry in this tab. */
        }
      }
      return false;
    }
  }
}
