import { TETROMINO_KEYS } from '../../constants';
import type { Round } from '../logic/Round';
import { well } from '../logic/Technique';
import { PREVIEWS } from '../state/GameState';
import {
  occupancy,
  readTarget,
  requestArgs,
  SHORT_SURVIVAL,
  type Observation,
  type EngineProfile,
  type Policy,
  type Search,
  type Target,
} from './Protocol';
import { perfectClear, type PerfectClear, type WasmPerfectClear } from './PerfectClear';
import { rescueLine, type WasmProbe } from './Escape';
import { scanFinishes, type WasmFinishes } from './Finishes';

export * from './Protocol';

// This association never travels to the worker. An old answer must not
// inherit the revision of a new round, even if both poses look identical.
const owners = new WeakMap<Observation, { round: Round; revision: number }>();

export function currentObservation(round: Round, input: Observation): boolean {
  const owner = owners.get(input);
  return owner?.round === round && owner.revision === round.revision;
}

export function observe(
  round: Round,
  previews: number,
  schedule?: { at: number; interval: number },
): Observation {
  if (!Number.isInteger(previews) || previews < 0 || previews > PREVIEWS) {
    throw new RangeError('Preview count must be 0–5');
  }
  const s = round.state;
  const active = s.currentTetromino;
  if (!active || round.status !== 'playing') throw new Error('No live piece');
  const queue = [active, ...s.nextTetrominoQueue.slice(0, previews)];
  const input: Observation = {
    rows: occupancy(s.board),
    garbage: s.garbage.slice(),
    queue: Uint8Array.from(queue, (p) => TETROMINO_KEYS.indexOf(p.typeKey)),
    x: active.x,
    y: active.y,
    rotation: active.rotation,
    held: s.heldTetromino ? TETROMINO_KEYS.indexOf(s.heldTetromino.typeKey) : -1,
    canHold: s.canHold,
    rotated: s.lastAction === 'rotate',
    bag: s.bagMask(previews) ?? 127,
    combo: s.comboCount,
    b2b: s.backToBackActive,
    incoming: round.incoming,
    warning: round.warning,
    lines: s.totalLinesCleared,
  };
  if (round.mode === 'blind') input.quietLocks = round.quietLocks;
  if (round.transit && schedule) {
    // Only use packets that have already left the opposing field. A future
    // attack or gap is never sampled. Group by lock time, not queue cursor.
    input.settleAt = Math.round(schedule.at);
    input.incoming = round.incomingBy(input.settleAt);
    let previous = input.incoming;
    input.deliveries = Array.from({ length: 5 }, (_, i) => {
      const next = round.incomingBy(Math.round(schedule.at + (i + 1) * schedule.interval));
      const rows = next - previous;
      previous = next;
      return rows;
    });
  }
  if (round.placementLimit !== undefined) input.goal = round.placementLimit - s.totalPiecesPlaced;
  if (round.dig) input.dig = true;
  if (round.escape) input.escape = true;
  if (round.finishGoal) input.finish = round.finishGoal;
  owners.set(input, { round, revision: round.revision });
  return input;
}

// Hysteresis is updated once per decision boundary. Repeated checks while a
// worker is busy must not accelerate the return to a preferred formation.
export class Recovery {
  private game?: Round;
  private profile?: EngineProfile;
  private turn = -1;
  private cooldown = 0;
  private safe = 0;
  private practice = false;
  private gray = -1;
  reason: string | null = null;

  select(game: Round, requested: EngineProfile, practice = false): Policy {
    if (requested === 'Sprint' && game.mode !== 'sprint')
      throw new Error('Sprint requires 40 lines mode');
    if (game !== this.game || this.profile !== requested || this.practice !== practice) {
      this.practice = practice;
      this.reason = null;
      this.game = game;
      this.profile = requested;
      this.cooldown = this.safe = 0;
      this.turn = -1;
    }
    if (game.puzzle) return 'Perfect';
    if (game.mode === 'triple') return 'Spin';
    if (game.mode === 'rescue') return 'Survival';
    if (!['Right', 'Center', 'Spin', 'NineZero'].includes(requested)) return requested;
    const s = game.state;
    const classic = requested === 'NineZero';
    const gray = game.remaining;
    const newPiece = this.turn !== s.totalPiecesPlaced;
    if (newPiece || this.gray !== gray) {
      this.turn = s.totalPiecesPlaced;
      this.gray = gray;
      let holes = 0;
      const rows = occupancy(s.board);
      let roof = 0;
      for (let y = 20; y < 40 - (classic ? 0 : gray); y++) {
        let air = roof & ~rows[y];
        if (
          classic &&
          !(rows[y] & 512) &&
          rows[y] & 256 &&
          rows[y - 1] & 512 &&
          (y === 39 || rows[y + 1] & 512)
        )
          holes++;
        while (air) {
          holes++;
          air &= air - 1;
        }
        roof |= rows[y] & (classic ? 511 : 1023);
      }
      const training = practice && !classic;
      const spin = requested === 'Spin';
      // Blind offers no wave warning. Leave one more row for the dig.
      const grayLimit = !training ? 2 : spin && game.mode === 'blind' ? 3 : 4;
      const holeLimit = spin ? 3 : training ? 2 : 1;
      const margin = training ? (spin ? 7 : 6) : classic ? 6 : 8;
      const space = game.headroom;
      const wave = game.warning;
      const incoming = Math.max(game.incoming, wave && wave.in <= 4 ? wave.rows : 0);
      // Preserve a nearly complete well only when the path down is
      // clear and a public rise still leaves room for the next piece.
      const keepWell =
        (requested === 'Right' || requested === 'Center') &&
        holes === 0 &&
        gray <= 6 &&
        space - incoming > 4 &&
        well(s, requested === 'Right' ? 9 : 6).depth >= (s.heldTetromino?.typeKey === 'I' ? 2 : 3);
      const reason =
        space <= margin
          ? space + ' rows free'
          : !classic && gray > grayLimit
            ? gray + ' garbage rows'
            : holes >= holeLimit
              ? holes + (holes === 1 ? ' covered hole' : ' covered holes')
              : training && space - incoming <= margin
                ? incoming + (incoming === 1 ? ' incoming row' : ' incoming rows')
                : null;
      if (classic) {
        if (reason && !this.cooldown) this.cooldown = 4;
        else if (this.cooldown && newPiece) {
          this.safe = reason ? 0 : this.safe + 1;
          this.cooldown = Math.max(this.safe >= 3 ? 0 : 1, this.cooldown - 1);
        }
      } else if (reason && !keepWell) this.cooldown = 2;
      else if (newPiece) this.cooldown = Math.max(0, this.cooldown - 1);
      this.reason = this.cooldown && !keepWell ? (reason ?? 'Waiting for a stable stack') : null;
    }
    return !this.reason ? requested : classic ? 'NineZeroRecovery' : 'Survival';
  }
}

export interface WasmPlanner extends WasmPerfectClear, WasmProbe, WasmFinishes {
  reset_planner_cache(): void;
  plan_line?: WasmPlanner['plan'];
  plan(
    rows: Uint16Array,
    garbage: Uint16Array,
    queue: Uint8Array,
    args: Int32Array,
    budget: number,
  ): Int32Array;
}

export interface Analysis {
  profile: Policy;
  sprintFinish?: boolean;
  deduced?: (typeof TETROMINO_KEYS)[number];
  search: Search;
  candidates: Target[];
  line?: Target[];
  following?: { step: number; count: number };
  width: number;
  depth: number;
  expanded: number;
  reused: number;
  rejected: { hidden: number; blocked: number; pressure: number };
  forecast: boolean;
  interrupted: boolean;
  guided?: boolean;
  lesson?: { turn: number; step: number; count: number };
  finish?: PerfectClear;
  escape?: ReturnType<typeof rescueLine>;
  digFinish?: boolean;
  preparing?: boolean;
  recovery?: string;
  continuation?: { scenarios: number; contenders: number; depth: number };
  cost: number;
  ms: number;
}

// With previews disabled, the sixth distinct draw still determines the
// seventh. Keep the actual observation (and its revision) unchanged.
export function lastDraw(input: Observation): number | undefined {
  const mask = input.bag;
  if (
    input.queue.length !== 1 ||
    !Number.isInteger(mask) ||
    mask <= 0 ||
    mask > 127 ||
    mask & (mask - 1)
  )
    return;
  return 31 - Math.clz32(mask);
}

export function knownDraws(input: Observation): Observation {
  const last = lastDraw(input);
  return last === undefined
    ? input
    : { ...input, queue: Uint8Array.of(input.queue[0], last), bag: 127 };
}

// Match engine/src/planner/wire.rs. A budget of zero selects deterministic
// layer and width bounds for replays and offline comparisons.
export function solve(
  wasm: WasmPlanner,
  s: Observation,
  profile: Policy,
  options: Search,
  budget = 0,
): Analysis {
  if (s.finish) {
    const start = performance.now();
    const finish = s.finish;
    const { expanded, choices } = scanFinishes(wasm, s);
    const candidates = choices.filter((c) => c.goals.includes(finish)).map((c) => c.target);
    return {
      profile,
      search: options,
      candidates,
      expanded,
      width: 0,
      depth: 1,
      reused: 0,
      rejected: { hidden: 0, blocked: 0, pressure: 0 },
      forecast: false,
      interrupted: false,
      cost: 0,
      ms: performance.now() - start,
    };
  }
  if (profile === 'Survival' && s.escape && s.warning?.in === 2) {
    const start = performance.now();
    const escape = rescueLine(wasm, s);
    if (escape) {
      const steps = escape.steps;
      return {
        profile,
        search: options,
        escape,
        candidates: steps.length ? [steps[0].target] : [],
        width: 0,
        depth: steps.length,
        expanded: 0,
        reused: 0,
        rejected: { hidden: 0, blocked: 0, pressure: 0 },
        forecast: false,
        interrupted: false,
        cost: 0,
        ms: performance.now() - start,
      };
    }
  }
  if (profile === 'Perfect') {
    const start = performance.now();
    const finish = perfectClear(wasm, s, {
      depth: s.goal ?? options.depth,
      nodes: s.goal ? 25000 : options.width >= 80 ? 4000 : options.width >= 24 ? 1000 : 256,
      budgetMs: s.goal ? 0 : budget * 0.6,
    });
    // Puzzle hints are either complete solutions or an explanation. A
    // generic stacking move could spoil the last chance to clear the field.
    if (finish.steps.length || s.goal) {
      return {
        profile,
        search: options,
        finish,
        candidates: finish.steps.length ? [finish.steps[0].target] : [],
        width: 0,
        depth: finish.steps.length,
        expanded: 0,
        reused: 0,
        rejected: { hidden: 0, blocked: 0, pressure: 0 },
        forecast: false,
        interrupted: finish.status === 'interrupted',
        cost: 0,
        ms: performance.now() - start,
      };
    }
    const remaining = budget ? Math.max(0.01, budget - (performance.now() - start)) : 0;
    // Keep Survival for blind placement, pressure and stacks outside
    // the six-row setup model. A preparation never claims a finish.
    const prepare =
      s.queue.length > 1 &&
      !s.incoming &&
      !s.warning &&
      !s.deliveries?.some(Boolean) &&
      !options.adaptive &&
      !s.garbage.some(Boolean) &&
      !s.rows.subarray(0, -6).some(Boolean);
    const stack = stackPlan(wasm, s, prepare ? 'Perfect' : 'Survival', options, remaining);
    return { ...stack, profile, finish, preparing: prepare, ms: performance.now() - start };
  }
  return stackPlan(wasm, s, profile, options, budget);
}

function stackPlan(
  wasm: WasmPlanner,
  s: Observation,
  profile: Policy,
  options: Search,
  budget: number,
): Analysis {
  const start = performance.now();
  const known = lastDraw(s);
  s = knownDraws(s);
  const args = requestArgs(s, profile, options);
  // The hint-only response prefixes the usual answer with the placements
  // behind its first choice. Never read the random rollout pieces as advice.
  const extendedPlan =
    options.showLine && wasm.plan_line?.(s.rows, s.garbage, s.queue, args, budget);
  const count = extendedPlan ? extendedPlan[0] : 0;
  const out = extendedPlan
    ? extendedPlan.subarray(1 + 7 * count)
    : wasm.plan(s.rows, s.garbage, s.queue, args, budget);
  const extended = out[12] !== 0;
  const width = out[13];
  const versus = profile === 'Tempo';
  const [contenders, extra] = versus
    ? options.width <= 32
      ? [2, 3]
      : options.width < 80
        ? [3, 3]
        : [4, 4]
    : s.queue.length <= 2
      ? [5, 4]
      : options.width >= 112
        ? [5, 6]
        : options.width >= 96
          ? [4, 5]
          : [3, 4];
  let completeBatch = false;
  if (extended) {
    // Every first draw in the public bag must receive the same number of
    // votes. Max can time out after the first balanced batch.
    let draws = 0;
    for (let mask = s.bag; mask; mask &= mask - 1) draws++;
    const first =
      args[13] === SHORT_SURVIVAL
        ? draws === 1
          ? 7
          : draws <= 3
            ? 6
            : draws
        : versus && options.width <= 32
          ? draws
          : draws * Math.ceil(3 / draws);
    const full =
      !versus && s.queue.length > 2 && options.width >= 112 ? draws * Math.ceil(7 / draws) : first;
    completeBatch =
      out[7] === 0 ? out[10] === full : out[7] === 1 && first < full && out[10] === first;
  }
  if (
    out[0] !== args[0] ||
    out.length < 21 ||
    out.length > 42 ||
    (out.length - 14) % 7 !== 0 ||
    (width !== options.width &&
      (!options.adaptive ||
        (profile !== 'Survival' && profile !== 'Finesse' && profile !== 'Sprint') ||
        width !== 64 ||
        width < options.width)) ||
    out[9] < 0 ||
    out[9] > out[2] ||
    (extended
      ? !options.forecast ||
        !options.continuations ||
        !out[6] ||
        !completeBatch ||
        (versus && (s.queue.length !== 6 || s.warning)) ||
        out[11] < 2 ||
        out[11] > contenders ||
        out[12] !== extra
      : out[10] !== 0 || out[11] !== 0)
  ) {
    throw new Error('Invalid planner response');
  }
  const candidates: Target[] = [];
  for (let i = 14; i < out.length; i += 7) {
    candidates.push(readTarget(out, i));
  }
  let line: Target[] | undefined;
  if (extendedPlan) {
    if (
      count !== Math.min(out[1], s.warning?.in ?? 6) ||
      count < 0 ||
      count > s.queue.length ||
      (count && extendedPlan.subarray(1, 8).some((n, i) => n !== out[i + 14]))
    ) {
      throw Error('Invalid plan length or first move');
    }
    if (count > 1) {
      line = [candidates[0]];
      for (let i = 1; i < count; i++) line.push(readTarget(extendedPlan, 1 + 7 * i));
    }
  }
  // FINISH marks a completed layer, even when it is shorter than FAST.
  // A forecast of a possible all-clear never claims a finish.
  const finished = out[8] === -1_000_000;
  return {
    profile,
    search: options,
    candidates,
    ...(line && { line }),
    width,
    depth: out[1],
    expanded: out[2],
    reused: out[9],
    ...(profile === 'Sprint' ? { sprintFinish: finished } : {}),
    digFinish: s.dig && finished,
    deduced: known === undefined ? undefined : TETROMINO_KEYS[known],
    rejected: { hidden: out[3], blocked: out[4], pressure: out[5] },
    continuation: extended
      ? { scenarios: out[10], contenders: out[11], depth: out[12] }
      : undefined,
    forecast: !!out[6],
    interrupted: !!out[7],
    cost: out[8],
    ms: performance.now() - start,
  };
}
