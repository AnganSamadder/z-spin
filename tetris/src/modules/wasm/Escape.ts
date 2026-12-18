import { TETROMINO_KEYS } from '../../constants';
import type { Round } from '../logic/Round';
import type { Kind } from '../state/GameState';
import { cells, route, type BotCommand } from './Route';
import {
  requestArgs,
  readTarget,
  FAST,
  occupancy,
  type Observation,
  type Target,
} from './Protocol';
import { Snapshot } from './Snapshot';

export interface WasmProbe {
  pressure_guard(
    rows: Uint16Array,
    garbage: Uint16Array,
    queue: Uint8Array,
    args: Int32Array,
  ): Int32Array;
  pressure_probe(
    rows: Uint16Array,
    garbage: Uint16Array,
    queue: Uint8Array,
    args: Int32Array,
  ): Int32Array;
}

// -1 means that even a rise of zero would block the spawn. An unknown
// spawn has no numeric answer. The game never sends more than seven rows.
export function capacity(rows: Uint16Array, next?: Kind): number | null {
  if (!next) return null;
  for (let rise = 0; rise <= 7; rise++) {
    if (rows.subarray(20, 20 + rise).some(Boolean)) return rise - 1;
    const spawn = cells(next, 4, (next === 'O' ? 19 : 20) + rise, 0);
    if (spawn.some((id) => rows[Math.floor(id / 10)] & (1 << id % 10))) return rise - 1;
  }
  return 7;
}

// Once visible pieces run out, the public bag describes the first unseen
// draw only. A known last piece can take the plan into a new bag.
export function possibleSpawns(input: Pick<Observation, 'queue' | 'bag'>, next: number): Kind[] {
  const known = TETROMINO_KEYS[input.queue[next]];
  if (known) return [known];
  const mask = next === input.queue.length ? input.bag : 127;
  return TETROMINO_KEYS.filter((_, i) => mask & (1 << i));
}

// If the queue ends, the last lock must leave room for every possible
// spawn. Keep a most restrictive piece to test in an independent drill.
export function spawnLimit(
  rows: Uint16Array,
  input: Pick<Observation, 'queue' | 'bag'>,
  next: number,
) {
  let limit = 8;
  let piece: Kind | undefined;
  for (const kind of possibleSpawns(input, next)) {
    const value = capacity(rows, kind)!;
    if (value < limit) {
      limit = value;
      piece = kind;
    }
  }
  if (!piece) throw new Error('Invalid public bag.');
  return { capacity: limit, piece };
}

export interface Probe {
  one: number | null;
  two: number | null;
  single: Target | null;
  pair: [Target, Target] | null;
}

export function probe(wasm: WasmProbe, input: Observation): Probe {
  return readProbe(
    wasm.pressure_probe(
      input.rows,
      input.garbage,
      input.queue,
      requestArgs(input, 'Survival', FAST),
    ),
  );
}

export function guardedProbe(wasm: WasmProbe, input: Observation): Probe {
  const answer = readProbe(
    wasm.pressure_guard(
      input.rows,
      input.garbage,
      input.queue,
      requestArgs(input, 'Survival', FAST),
    ),
  );
  if (answer.one === null || (answer.two === null) !== (input.queue.length === 1))
    throw new Error('Incomplete pressure response.');
  return answer;
}

function readProbe(out: Int32Array): Probe {
  const [, one, two] = out;
  if (
    out[0] !== 1 ||
    one < -2 ||
    one > 7 ||
    two < -2 ||
    two > 7 ||
    out.length !== 3 + (one >= 0 ? 7 : 0) + (two >= 0 ? 14 : 0) ||
    (two >= 0 && one < 0)
  ) {
    throw new Error('Invalid pressure response');
  }
  return {
    one: one === -2 ? null : one,
    two: two === -2 ? null : two,
    single: one >= 0 ? readTarget(out, 3) : null,
    pair: two >= 0 ? [readTarget(out, 10), readTarget(out, 17)] : null,
  };
}

export interface LineStep {
  before: Uint16Array;
  garbage: Uint16Array;
  target: Target;
  commands: BotCommand[];
}

export interface PlanStep extends LineStep {
  after: { rows: Uint16Array; garbage: Uint16Array };
  clearedRows: number[];
  empty: boolean;
  dug: number;
  twist: boolean;
  headroom: number;
}

// Replay only the part of the line supported by public pieces. The disposable
// queue can spawn a filler after the last move. Never use it to advise a move.
export function traceLine(
  input: Observation,
  targets: Target[],
  guide?: Pick<Round, 'mode' | 'legacyKicks'>,
) {
  const game = new Snapshot('zen', { ...input, warning: null, incoming: 0 });
  game.legacyKicks = guide?.legacyKicks ?? false;
  const s = game.state;
  const path: PlanStep[] = [];
  let next = 0;
  for (const target of targets) {
    next += 1 + Number(target.hold && !s.heldTetromino);
    if (next > input.queue.length) break;
    const commands = route(s, target, game.legacyKicks);
    if (!commands) break;
    const step = { target, before: occupancy(s.board), garbage: s.garbage.slice(), commands };
    if (!commands.every((cmd) => game.apply(cmd, 'engine'))) break;
    const lock = game.last?.lock;
    const ids = cells(target.type, target.x, target.y, target.rotation);
    const complete =
      guide &&
      ((input.dig && !game.remaining) || (guide.mode === 'sprint' && s.totalLinesCleared >= 40));
    // Some interior nodes price only the cells. A real route to those
    // cells can finish on a T rotation. Show credit only after playing it.
    // A pressure witness and the selected root must always match exactly.
    if (guide && path.length && lock?.spin && !target.spin) step.target = { ...target, spin: true };
    if (
      !lock ||
      lock.typeKey !== target.type ||
      lock.spin !== step.target.spin ||
      lock.clearedRows.length !== target.lines ||
      (target.twist && !lock.twist) ||
      !lock.cells.every(({ x, y }, i) => ids[i] === y * 10 + x) ||
      game.status === 'hidden' ||
      (!complete &&
        next < input.queue.length &&
        (game.status !== 'playing' ||
          s.currentTetromino?.typeKey !== TETROMINO_KEYS[input.queue[next]]))
    )
      break;
    path.push({
      ...step,
      after: { rows: occupancy(s.board), garbage: s.garbage.slice() },
      clearedRows: lock.clearedRows,
      empty: lock.perfectClear,
      twist: !!lock.twist,
      dug: game.last!.dug,
      headroom: game.last!.headroom,
    });
    if (complete || (guide && path.length === input.warning?.in)) break;
  }
  return { path, next, game };
}

export function verifyPressure(input: Observation, targets: Target[], expected: number) {
  const { path, next } = traceLine(input, targets);
  const final = path.at(-1);
  // The snapshot may have drawn a filler at the end. Check the public
  // pieces against the locked field instead of relying on that spawn.
  const limit = final && spawnLimit(final.after.rows, input, next);
  if (
    !limit ||
    next > input.queue.length ||
    path.length !== targets.length ||
    expected < 0 ||
    limit.capacity !== expected
  ) {
    throw new Error('Could not verify the suggested line.');
  }
  return {
    steps: path.map(({ before, garbage, target, commands }) => ({
      before,
      garbage,
      target,
      commands,
    })),
    trialSpawn: next === input.queue.length ? limit.piece : undefined,
  };
}

export function witness(input: Observation, targets: Target[], expected: number): LineStep[] {
  const { steps, trialSpawn } = verifyPressure(input, targets, expected);
  if (trialSpawn) throw new Error('Could not verify the next piece.');
  return steps;
}

// Even if hold is unavailable now, an empty slot can consume an extra
// piece on turn two. The spawn after the wave has to be public too.
export function rescueWarning(input: Observation) {
  const warning = input.warning;
  if (!input.escape || warning?.in !== 2 || input.queue.length < 3 + Number(input.held < 0)) return;
  return warning;
}

export function rescueLine(wasm: WasmProbe, input: Observation) {
  const warning = rescueWarning(input);
  if (!warning) return;
  const { two, pair } = probe(wasm, input);
  if (two === null) return;
  const steps = pair && two >= warning.rows ? witness(input, pair, two) : [];
  return { steps, capacity: two, rows: warning.rows };
}
