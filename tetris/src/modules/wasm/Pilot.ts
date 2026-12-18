import type { Match, Side } from '../logic/Match';
import {
  Recovery,
  observe,
  strength,
  type Analysis,
  type Observation,
  type Policy,
  type EngineProfile,
  type Quality,
  type Search,
} from './Planner';
import type { Command } from '../logic/Round';
import type { LineStep } from './Escape';
import { projectLine, prove, type Execution, type Proof } from './Proof';

export interface Job {
  id: number;
  input: Observation;
  profile: Policy;
  search: Search;
  deadline: number;
  waitForClear?: boolean;
  fresh?: boolean;
}

export interface Reply {
  id: number;
  done: boolean;
  analysis?: Analysis;
  error?: string;
}

export type Purpose = 'play' | 'step' | 'hint';
export interface PilotSettings {
  profile: EngineProfile;
  quality: Quality;
  previews: number;
  practice?: boolean;
  pps: number;
}

export interface DecisionTiming {
  firstMs: number;
  chosenMs: number;
  verificationMs: number;
  targetMs: number;
  lockMs: number;
  late: boolean;
  fallback: boolean;
  interrupted: boolean;
  alternate: boolean;
  depth: number;
  extension: number;
  searchMs: number;
}

export interface Diagnostic {
  mode: Match['mode'];
  side: Side;
  message: string;
  input: Observation;
  profile: Policy;
  search: Search;
  analysis?: Analysis;
  commands?: Proof['commands'];
  command: number;
}

function improves(next: Analysis, previous: Analysis): boolean {
  if (next.finish?.status === 'solved') return true;
  const finish = !!(next.digFinish || next.sprintFinish);
  if (previous.digFinish || previous.sprintFinish) return finish && next.depth <= previous.depth;
  return finish || next.depth >= previous.depth;
}

interface Work {
  match: Match;
  side: Side;
  revision: number;
  purpose: Purpose;
  pps: number;
  job: Job;
  start: number;
  commitBy: number;
  lockAt: number;
  completeAt: number | null;
  committedAt: number | null;
  firstAt: number | null;
  chosenAt: number;
  verificationMs: number;
  fallback: boolean;
  latest?: Analysis;
  next: number;
  proof: Proof | null;
  guides?: Proof[];
  sequence?: LineStep[];
  pinned?: boolean;
}

// The worker owns one search. The main thread keeps at most its newest
// replacement. Only tick() is allowed to issue commands, never a reply.
export class Pilot {
  private serial = 0;
  private flight: number | null = null;
  private fresh = true;
  private work: Work | null = null;
  private recovery = new Recovery();
  private cadence?: { match: Match; side: Side; pps: number; due: number };
  last: Proof | null = null;
  failure = '';
  notice = '';
  fault: Diagnostic | null = null;
  timing: DecisionTiming | null = null;
  fallbacks = 0;
  decisions = 0;
  late = 0;

  constructor(
    private readonly send: (job: Job) => void,
    private readonly clock = () => performance.now(),
  ) {}

  get recoveryReason(): string | null {
    return this.work ? this.recovery.reason : null;
  }
  get busy(): boolean {
    return this.work !== null;
  }
  get ready(): Proof | null {
    return this.work?.proof ?? null;
  }
  get purpose(): Purpose | null {
    return this.work?.purpose ?? null;
  }

  get hints(): readonly Proof[] {
    return this.work?.purpose === 'hint' ? (this.work.guides ?? []) : [];
  }
  get hintCount(): number {
    return this.hints.length;
  }
  get hintIndex(): number {
    const w = this.work;
    return w?.proof && w.guides ? w.guides.indexOf(w.proof) + 1 : 0;
  }

  // A gesture fixes the target. A worker may still finish a stronger
  // search in the background, but the piece under the guide cannot jump.
  cycleHint(): boolean {
    const hints = this.hints;
    return hints.length > 1 && this.selectHint(hints[this.hintIndex % hints.length]);
  }

  selectHint(choice: Proof): boolean {
    const w = this.work;
    if (
      !w ||
      !this.hints.includes(choice) ||
      !w.match.canAct(w.side) ||
      w.revision !== w.match.rounds[w.side]!.revision
    )
      return false;
    w.pinned = true;
    w.proof = choice;
    return true;
  }

  // A replay lesson recommends a specific landing. Verify it again in
  // this game, then use the same input guide as a live hint.
  guide(match: Match, analysis: Analysis, previews: number, now: number): boolean {
    this.cancel();
    if (!match.canAct(0) || analysis.lesson?.turn !== match.lockCount + 1) return false;
    const game = match.rounds[0];
    const input = observe(game, previews);
    const proof = prove(game, input, analysis);
    if (!proof) return false;
    this.failure = this.notice = '';
    this.work = {
      match,
      side: 0,
      revision: game.revision,
      purpose: 'hint',
      pps: 0,
      job: {
        id: ++this.serial,
        input,
        profile: analysis.profile,
        search: analysis.search,
        deadline: 0,
      },
      start: now,
      commitBy: now,
      lockAt: now,
      completeAt: now,
      committedAt: null,
      next: 0,
      proof,
      firstAt: now,
      chosenAt: now,
      verificationMs: 0,
      fallback: false,
      pinned: true,
      guides: [proof],
    };
    return true;
  }

  followLine(proof: Proof): boolean {
    const w = this.work;
    if (
      !w ||
      w.purpose !== 'hint' ||
      w.side !== 0 ||
      w.proof !== proof ||
      w.sequence ||
      proof.analysis.lesson ||
      !w.match.canAct(0) ||
      proof.game !== w.match.rounds[0] ||
      w.revision !== proof.game.revision
    )
      return false;
    const steps = projectLine(proof);
    if (steps.length < 2) return false;
    const following = { step: 1, count: steps.length };
    const analysis = {
      ...proof.analysis,
      following,
      line: steps.map((s) => s.target),
      candidates: [proof.target],
    };
    w.proof = { ...proof, analysis };
    w.guides = [w.proof];
    w.sequence = steps;
    w.pinned = true;
    return true;
  }

  pinHint(): void {
    if (this.work?.purpose === 'hint' && this.work.proof) this.work.pinned = true;
  }

  // Re-prove the selected landing after any manual movement. The original
  // proof is bound to its old revision, so even a matching tap retires it.
  follow(command: Command, result: Execution): void {
    const w = this.work;
    if (!w || w.purpose !== 'hint') return;
    if (result === 'stale') return;
    const game = w.match.rounds[w.side]!;
    const proof = w.proof;
    if (
      !proof ||
      !w.match.canAct(w.side) ||
      game.revision !== w.revision + 1 ||
      (command === 'hold' && !proof.target.hold) ||
      command === 'cheese'
    ) {
      this.cancel();
      return;
    }
    let target = command === 'hold' ? { ...proof.target, hold: false } : proof.target;
    let { line, following } = proof.analysis;
    const input = observe(game, w.job.input.queue.length - 1);
    if (
      result === 'locked' &&
      following &&
      w.sequence &&
      proof.commands.length === 1 &&
      proof.commands[0] === command
    ) {
      const next = w.sequence[following.step];
      if (!next) {
        this.cancel();
        this.notice = 'Plan complete. Choose Hint to look ahead again.';
        return;
      }
      if (
        game.last?.rise ||
        input.rows.some((r, i) => r !== next.before[i] || input.garbage[i] !== next.garbage[i])
      ) {
        this.cancel();
        this.notice = 'The field changed. Choose Hint for a new plan.';
        return;
      }
      target = next.target;
      line = line?.slice(1);
      following = { ...following, step: following.step + 1 };
    } else if (result === 'moved') {
      line = line?.[0] === proof.target ? [target, ...line.slice(1)] : undefined;
    } else {
      this.cancel();
      return;
    }
    const guide = prove(game, input, {
      ...proof.analysis,
      candidates: [target],
      guided: true,
      line,
      following,
    });
    if (!guide) {
      this.cancel();
      return;
    }
    w.proof = guide;
    w.guides = [guide];
    w.job = { ...w.job, input };
    w.revision = game.revision;
    w.pinned = true;
  }

  cancel(): void {
    this.work = null;
    this.cadence = undefined;
  }

  reset(): void {
    this.cancel();
    this.fresh = true;
    this.recovery = new Recovery();
    this.last = this.fault = this.timing = null;
    this.failure = this.notice = '';
    this.late = this.fallbacks = this.decisions = 0;
  }

  fail(message: string): void {
    this.flight = null;
    const w = this.work;
    // Studied hints run locally. A retired worker can fail during practice.
    if (!w || (w.purpose === 'hint' && (w.proof?.analysis.lesson || w.sequence))) return;
    this.failure = message;
    const { profile, input, search } = w.job;
    this.fault = {
      mode: w.match.mode,
      message,
      profile,
      input,
      search,
      side: w.side,
      command: w.next,
      commands: w.proof?.commands,
      analysis: w.proof?.analysis ?? w.latest,
    };
    this.cancel();
  }

  start(match: Match, side: Side, settings: PilotSettings, purpose: Purpose, now: number): void {
    const active = this.work;
    if (
      purpose === 'step' &&
      active?.purpose === 'hint' &&
      active.match === match &&
      active.side === side &&
      active.proof &&
      match.canAct(side) &&
      active.revision === match.rounds[side]!.revision
    ) {
      this.work = {
        ...active,
        purpose,
        start: now,
        commitBy: now,
        lockAt: now + 180,
        firstAt: now,
        chosenAt: now,
        completeAt: now,
        committedAt: now,
        pinned: true,
        guides: undefined,
      };
      return;
    }
    const previous = this.cadence;
    this.cancel();
    if (!match.canAct(side)) return;
    this.failure = this.notice = '';
    const game = match.rounds[side]!;
    const profile = this.recovery.select(game, settings.profile, settings.practice);
    const base = strength(
      profile,
      settings.quality,
      match.mode,
      settings.profile,
      settings.previews,
    );
    const search =
      purpose === 'hint' &&
      !match.rounds[1] &&
      !game.challenge &&
      !game.finishGoal &&
      game.mode !== 'triple' &&
      !game.escape
        ? { ...base, showLine: true }
        : base;
    const interval = purpose === 'play' ? 1000 / Math.max(1, settings.pps) : 180;
    // A display frame can arrive late. Advance the target on the same clock
    // across locks, so rounding to the next frame doesn't compound each turn.
    // After a long stall start a fresh interval instead of racing to catch up.
    const continuous =
      purpose === 'play' &&
      previous?.match === match &&
      previous.side === side &&
      previous.pps === settings.pps &&
      now - previous.due < interval * 0.8;
    const lockAt = (continuous ? previous.due : now) + interval;
    const input = observe(
      game,
      settings.previews,
      game.transit && purpose === 'play' ? { at: match.time + lockAt - now, interval } : undefined,
    );
    // A two-frame turn needs more than one frame to receive and verify a
    // refinement on slower devices. Reserve at least 10% for input and
    // keep the longer movement animation at ordinary playing speeds.
    const windowMs = lockAt - now;
    const shortTurn = Math.min(48, windowMs * 0.9);
    const commitBy =
      now + (purpose === 'play' ? Math.min(120, Math.max(windowMs * 0.52, shortTurn)) : 120);
    this.work = {
      match,
      side,
      revision: game.revision,
      purpose,
      pps: settings.pps,
      job: {
        id: ++this.serial,
        input,
        profile,
        search,
        deadline: performance.timeOrigin + commitBy,
        waitForClear: profile === 'Perfect' && purpose !== 'play',
      },
      start: now,
      commitBy,
      lockAt,
      completeAt: null,
      committedAt: null,
      next: 0,
      proof: null,
      firstAt: null,
      chosenAt: 0,
      verificationMs: 0,
      fallback: false,
    };
    this.dispatch();
  }

  private dispatch(): void {
    if (this.flight !== null || !this.work || this.work.pinned) return;
    this.flight = this.work.job.id;
    if (this.fresh) {
      this.work.job.fresh = true;
      this.fresh = false;
    }
    this.send(this.work.job);
  }

  receive(reply: Reply, now: number): void {
    if (reply.id !== this.flight) return;
    if (reply.done) this.flight = null;
    const w = this.work;
    if (!w || w.job.id !== reply.id) {
      if (reply.done) this.dispatch();
      return;
    }
    if (w.committedAt !== null || w.pinned) return;
    const game = w.match.rounds[w.side]!;
    if (
      w.revision !== game.revision ||
      !w.match.canAct(w.side) ||
      game.incomingBy(w.job.input.settleAt) !== w.job.input.incoming
    ) {
      this.cancel();
      return;
    }
    if (reply.analysis && this.recovery.reason) {
      reply = { ...reply, analysis: { ...reply.analysis, recovery: this.recovery.reason } };
    }
    if (reply.analysis) w.latest = reply.analysis;
    const input = w.job.input;
    if (reply.done && input.finish && reply.analysis?.candidates.length === 0) {
      this.notice = 'No finish from here. Try another move or undo.';
      this.cancel();
      return;
    }
    const noEscape =
      reply.analysis?.escape?.steps.length === 0 ||
      (reply.analysis?.depth === 0 &&
        input.warning?.in === 1 &&
        input.queue.length >= 2 + Number(input.canHold && input.held < 0));
    // A depth-zero rescue has already exhausted the first placements. Reject
    // its losing fallback before a frame can play it or an empty reply ends the job.
    if (game.escape && noEscape) {
      this.notice = 'No escape from here. Undo a piece or try again.';
      this.cancel();
      return;
    }
    const finish = reply.analysis?.finish;
    if (reply.done && game.puzzle && finish && finish.status !== 'solved') {
      this.notice =
        finish.status === 'interrupted'
          ? 'Search limit reached. Try another move or undo.'
          : 'No clear from here. Undo a piece or retry the puzzle.';
      this.cancel();
      return;
    }
    // If even the provisional proof was late, the complete answer may
    // already be here. Never wait past the cutoff or change a committed move.
    const delayed =
      w.purpose === 'play' &&
      w.firstAt !== null &&
      w.firstAt > w.commitBy &&
      reply.done &&
      !reply.analysis?.interrupted;
    if (
      reply.analysis &&
      (!w.proof || ((now <= w.commitBy || delayed) && improves(reply.analysis, w.proof.analysis)))
    ) {
      const start = this.clock();
      const candidate = prove(game, w.job.input, reply.analysis);
      const spent = this.clock() - start;
      w.verificationMs += spent;
      now += spent;
      if (candidate && (!w.proof || now <= w.commitBy || delayed)) {
        w.proof = candidate;
        if (w.purpose === 'hint') {
          w.guides = [candidate];
          for (const target of reply.analysis.candidates) {
            if (target === candidate.target) continue;
            const alt = prove(game, w.job.input, { ...reply.analysis, candidates: [target] });
            if (
              !alt ||
              w.guides.some(
                (p) =>
                  p.target.hold === target.hold &&
                  p.result.lock.cells.every(
                    (cell, i) =>
                      cell.x === alt.result.lock.cells[i].x &&
                      cell.y === alt.result.lock.cells[i].y,
                  ),
              )
            )
              continue;
            alt.analysis = reply.analysis;
            w.guides.push(alt);
          }
        }
        w.firstAt ??= now;
        w.chosenAt = now;
        w.fallback = !reply.done;
      }
    }
    if (reply.done) {
      if (!w.proof) this.fail(reply.error ?? 'No verified route for this position.');
      else w.completeAt = now;
    }
  }

  tick(now: number): void {
    const w = this.work;
    if (!w) return;
    if (!w.match.canAct(w.side) || w.match.rounds[w.side]!.revision !== w.revision + w.next) {
      this.cancel();
      return;
    }
    let proof = w.proof;
    if (!proof) {
      if (now - w.start > 5000) this.fail('The engine stopped responding.');
      return;
    }
    if (w.purpose === 'hint' || (w.completeAt === null && now < w.commitBy)) return;
    if (w.committedAt === null) {
      w.committedAt = Math.max(w.chosenAt, Math.min(w.completeAt ?? w.commitBy, w.commitBy));
    }
    const g = w.match.rounds[w.side]!;
    if (g.transit && g.incomingBy(proof.input.settleAt) !== proof.input.incoming) {
      // A slow frame can cross a packet boundary. Verify the remaining
      // route on the actual clock before sending even one more command.
      const target =
        w.next > 0 && proof.target.hold ? { ...proof.target, hold: false } : proof.target;
      const start = this.clock();
      const input = observe(g, proof.input.queue.length - 1);
      const updated = prove(g, input, { ...proof.analysis, candidates: [target] });
      w.verificationMs += this.clock() - start;
      if (!updated) {
        this.cancel();
        return;
      }
      proof = w.proof = updated;
      w.next = 0;
      w.revision = g.revision;
      w.committedAt = now;
    }
    const inputs = proof.commands;
    while (w.next < inputs.length) {
      const fraction = inputs.length === 1 ? 1 : w.next / (inputs.length - 1);
      const due = w.committedAt + fraction * Math.max(0, w.lockAt - w.committedAt);
      // A worker reply can be newer than the frame timestamp. Once
      // the lock is due, confirm overdue inputs against the live clock.
      // The next target still advances from lockAt, never from this sample.
      if (now + 0.1 < due) {
        if (Math.min(due, w.lockAt) - now > 0.5 || this.clock() < due) break;
        now = due;
      }
      // A fractional frame can reach the wall-clock deadline just before
      // the rounded game clock registers the expected packet.
      if (inputs[w.next] === 'hard_drop' && g.transit && g.incoming < proof.input.incoming) break;
      const result = w.match.act(w.side, inputs[w.next], 'engine', proof, w.next);
      if (result === 'stale') {
        this.cancel();
        return;
      }
      if (result === 'mismatch') {
        this.fail('The game diverged from the verified move. Auto-play stopped.');
        return;
      }
      w.next++;
      if (result === 'locked') {
        this.last = proof;
        const late =
          w.completeAt === null || w.completeAt > w.commitBy || proof.analysis.interrupted;
        this.timing = {
          firstMs: (w.firstAt ?? w.chosenAt) - w.start,
          chosenMs: w.chosenAt - w.start,
          verificationMs: w.verificationMs,
          targetMs: w.lockAt - w.start,
          lockMs: now - w.start,
          late,
          fallback: w.fallback,
          interrupted: proof.analysis.interrupted,
          alternate: proof.target !== proof.analysis.candidates[0],
          depth: proof.analysis.depth,
          extension: proof.analysis.continuation?.depth ?? 0,
          searchMs: proof.analysis.ms,
        };
        this.decisions++;
        if (late) this.late++;
        if (w.fallback) this.fallbacks++;
        this.work = null;
        if (w.purpose === 'play') {
          this.cadence = { match: w.match, side: w.side, pps: w.pps, due: w.lockAt };
        }
        return;
      }
    }
  }
}
