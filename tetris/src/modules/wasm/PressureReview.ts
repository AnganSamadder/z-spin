import { TETROMINO_KEYS } from '../../constants';
import { reveal, type Kind } from '../state/GameState';
import { survivalMode, type Mode } from '../logic/Pressure';
import type { Match, Replay } from '../logic/Match';
import { fromPosition } from '../logic/Layout';
import type { Turn } from '../logic/Round';
import { observe, occupancy, type Observation } from './Planner';
import {
  capacity,
  possibleSpawns,
  spawnLimit,
  guardedProbe,
  verifyPressure,
  type Probe,
  type WasmProbe,
} from './Escape';
export { capacity, probe, witness, type WasmProbe, type LineStep } from './Escape';
import type { Proof } from './Proof';

export const TEST_ROWS = 6;
export function reviewable(mode: Mode) {
  return survivalMode(mode) || ['rescue', 'dig', 'deep', 'lab'].includes(mode);
}

// Count only rises the chosen landing can survive for every possible
// next spawn. An empty hold can also use up a deduced seventh piece.
export function hintCapacity({ input, rows, target, result }: Proof): number {
  if (result.status === 'hidden') return -1;
  const index = target.hold && input.held < 0 ? 2 : 1;
  return spawnLimit(rows, input, index).capacity;
}

// Treat the remaining intervals, wave sizes and public spawns as equally
// likely. Include overflow and a failed next spawn in one event. Never read
// the seed, an unrevealed piece, the actual rise or a later action.
export function blindOdds({
  input,
  target,
  result,
  rows,
}: Pick<Proof, 'input' | 'target' | 'result' | 'rows'>) {
  const age = input.quietLocks;
  if (age === undefined || !Number.isInteger(age) || age < 0 || age >= 15) return null;

  const intervals = 15 - Math.max(4, age);
  const due = age >= 4 ? intervals : 0;
  const next = target.hold && input.held < 0 ? 2 : 1;
  const pieces = possibleSpawns(input, next);
  if (!pieces.length) return null;
  const total = pieces.length * intervals * 7;
  if (result.status === 'hidden') return { lost: total, total, due };

  let lost = 0;
  for (const kind of pieces) {
    const room = capacity(rows, kind)!;
    // A blocked spawn without a rise loses on every remaining interval.
    // Otherwise at most one interval rises now, with seven possible sizes.
    if (room < 0) lost += intervals * 7;
    else if (due) lost += 7 - room;
  }
  return { lost, total, due };
}

export interface PressurePoint extends Probe {
  cursor: number;
  turn: number;
  input: Observation;
  previousRise: number;
  next: Kind | undefined;
  played: number;
  actual: Turn;
}
export interface PressureReport {
  checked: number;
  danger: boolean;
  previous: PressurePoint | null;
  point: PressurePoint;
  last: PressurePoint;
  recoveries: number;
  track: Int8Array;
  blockedHold: boolean;
}

// The drill reproduces the hypothetical rise. If the next spawn was
// unknown, use one limiting example from the public bag, never the replay.
export function exercise(point: PressurePoint, two: boolean) {
  const { input, single, pair } = point;
  const targets = two ? pair : single ? [single] : null;
  const rows = two ? point.two : point.one;
  if (!targets || rows === null) return null;
  const { steps, trialSpawn } = verifyPressure(input, targets, rows);
  const queue = trialSpawn
    ? Uint8Array.of(...input.queue, TETROMINO_KEYS.indexOf(trialSpawn))
    : input.queue;
  const layout =
    rows > 0
      ? fromPosition({ ...input, queue, dig: false, warning: { in: steps.length, rows } })
      : null;
  return { steps, layout, trialSpawn };
}

function readTurn(
  match: Match,
  film: Replay,
  end: number,
  previews: number,
  wasm: WasmProbe,
): PressurePoint | null {
  const g = match.rounds[0];
  const cursor = match.actions.length;
  const turn = g.state.totalPiecesPlaced + 1;
  const previousRise = g.last?.rise ?? 0;
  const input = observe(g, previews);
  const outlook = guardedProbe(wasm, input);
  const beforeHold = previews === 0 && input.held < 0 ? g.state.bagMask(0) : null;
  film.advance(match, end);
  const actual = g.last;
  // A blocked hold can end the round without placing another piece.
  if (!actual || actual.index !== turn) return null;
  // A newly filled hold consumed a preview. Avoid copying an entire long turn.
  const drew = input.held < 0 && g.state.heldTetromino !== null;
  const next = TETROMINO_KEYS[input.queue[drew ? 2 : 1]];
  // Undo only the recorded rise, including cells pushed into hidden
  // rows. Do not pass any newly revealed holes or pieces to the probe.
  const rows = new Uint16Array(40);
  rows.set(occupancy(g.state.board).subarray(0, 40 - actual.rise), actual.rise);
  // With no previews, an empty hold reveals its replacement to the
  // player. Use that fact to grade the recorded move only. Scripted
  // queues with an unknown draw order still require all seven spawns.
  const grade =
    drew && previews === 0
      ? { queue: input.queue, bag: reveal(beforeHold, actual.lock.typeKey) ?? 127 }
      : input;
  const played =
    actual.status === 'hidden'
      ? -1
      : spawnLimit(rows, grade, drew && previews > 0 ? 2 : 1).capacity;
  return { ...outlook, input, cursor, turn, played, previousRise, actual, next };
}

export function pressureAt(
  film: Replay,
  turn: number,
  previews: number,
  wasm: WasmProbe,
): PressurePoint {
  if (!reviewable(film.mode) || !Number.isInteger(turn) || turn < 1 || turn > film.locks.length)
    throw new RangeError('Invalid pressure turn');
  const match = film.seek(turn === 1 ? 0 : film.locks[turn - 2]);
  const p = readTurn(match, film, film.locks[turn - 1], previews, wasm);
  if (!p) throw new Error('No lock at this turn.');
  return p;
}

// Store one byte per piece plus a handful of full positions. The first
// weakness need not be fatal, so count recoveries and keep the final drop.
// The generator lets callers yield to the browser between positions.
export function* reviewPressure(
  film: Replay,
  previews: number,
  wasm: WasmProbe,
): Generator<number, PressureReport> {
  if (!reviewable(film.mode)) throw new Error('Choose a survival or digging replay.');
  const match = film.seek(0);
  const track = new Int8Array(film.locks.length);
  let previous: PressurePoint | null = null;
  let closest: PressurePoint | null = null;
  let first: PressurePoint | null = null;
  let last: PressurePoint | null = null;
  let recoveries = 0;
  const room = (p: PressurePoint) => p.two ?? p.one!;
  for (const end of film.locks) {
    const p = readTurn(match, film, end, previews, wasm);
    if (!p) throw new Error('No lock at this turn.');
    const cap = room(p);
    track[p.turn - 1] = cap;
    if (cap < TEST_ROWS && !first) {
      first = p;
      previous = last;
    }
    if (cap >= TEST_ROWS && last && room(last) < TEST_ROWS) recoveries++;
    if (!closest || cap < room(closest) || (cap === room(closest) && p.played <= closest.played))
      closest = p;
    last = p;
    yield p.turn;
  }
  if (!closest || !last) throw new Error('Play at least one piece to check pressure.');
  film.advance(match, film.length);
  const blockedHold = match.rounds[0].status === 'blocked' && match.actions.at(-1)?.[3] === 'hold';
  return {
    checked: last.turn,
    danger: !!first,
    point: first ?? closest,
    previous,
    last,
    recoveries,
    blockedHold,
    track: track.subarray(0, last.turn),
  };
}
