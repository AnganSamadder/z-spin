import type { Turn } from '../logic/Round';
import { achieved, type Finish } from '../logic/Finish';
import { fromPosition } from '../logic/Layout';
import { MAX_STRIDE, Match, type Replay, type Side } from '../logic/Match';
import { duel } from '../logic/Pressure';
import { scanFinishes, type WasmFinishes } from './Finishes';
import { observe, type Observation, type Target } from './Planner';
import { cells, route } from './Route';

export function canStudy(film: Replay): boolean {
  return film.locks.length > 0;
}

// Only the position before the turn travels to Board lab. A practice
// attempt ends on the lock, before a wave or the next queue spawn.
function verify(input: Observation, task: Finish, target: Target) {
  const layout = fromPosition({ ...input, finish: task, warning: null, dig: false });
  const trial = new Match('lab', 1, Infinity, layout);
  const round = trial.rounds[0];
  const commands = route(round.state, target);
  const error = new Error('Could not verify the proposed finish.');
  if (!commands) throw error;
  for (const c of commands) if (trial.act(0, c, 'player') === 'stale') throw error;
  const lock = round.last?.lock;
  const ids = cells(target.type, target.x, target.y, target.rotation);
  if (
    !lock ||
    round.status !== 'cleared' ||
    lock.spin !== target.spin ||
    lock.clearedRows.length !== target.lines ||
    lock.cells.some(({ x, y }, i) => ids[i] !== 10 * y + x)
  )
    throw error;
  return { layout, commands, target };
}

// A Duel lock index counts exchanges. Live duel indexes individual locks,
// so a player can still be on the same piece after several rival turns.
type DuelTurn = { side: Side; turn: number; cursor: number; end: number };
export type Opportunity = number | DuelTurn;
export interface CoachReport {
  checked: number;
  skipped: number;
  turns: Record<Finish, Opportunity[]>;
}
function alternatives(input: Observation, played: Turn, wasm: WasmFinishes) {
  const done = new Set(achieved(played.lock));
  const lessons = new Map<Finish, ReturnType<typeof verify>>();
  for (const { target, goals } of scanFinishes(wasm, input).choices) {
    for (const goal of goals)
      if (!done.has(goal) && !lessons.has(goal)) lessons.set(goal, verify(input, goal, target));
  }
  return lessons;
}

function changed(film: Replay, start: number, end: number) {
  if (film.mode === 'zen')
    for (let i = start; i < end; i++) if (film.inputAt(i)?.[3] === 'cheese') return true;
  return false;
}

// Reconstruct just the chosen opportunity. An opponent can move between
// two inputs in Live duel, but their lock cannot change this opening pose.
export function lessonAt(
  film: Replay,
  previews: number,
  point: Opportunity,
  goal: Finish,
  wasm: WasmFinishes,
) {
  const solo = typeof point === 'number';
  const { turn, side, cursor, end } = solo
    ? {
        turn: point,
        side: 0 as const,
        cursor: film.locks[point - 2] ?? 0,
        end: film.locks[point - 1],
      }
    : point;
  if (
    !canStudy(film) ||
    solo === duel(film.mode) ||
    !Number.isInteger(turn) ||
    turn < 1 ||
    turn > film.locks.length ||
    !(cursor < end && end <= film.length) ||
    changed(film, cursor, end)
  )
    throw new RangeError('Invalid replay turn.');
  const before = film.seek(cursor);
  const g = before.rounds[side];
  if (!g || g.state.totalPiecesPlaced !== turn - 1 || !before.canAct(side))
    throw new RangeError('Invalid replay turn.');
  const input = observe(g, previews);
  // Short turns can continue directly on the verified replay. A long gap
  // between Live duel locks may span many rival moves, so seek in that case.
  const recorded = film.mode === 'battle' || end - cursor > MAX_STRIDE ? film.seek(end) : before;
  if (recorded === before) film.advance(recorded, end);
  const actual = recorded.rounds[side]?.last;
  const lesson = actual?.index === turn ? alternatives(input, actual, wasm).get(goal) : null;
  if (!actual || !lesson) throw new Error('This finish is unavailable.');
  let trade;
  if (film.mode === 'battle') {
    // Both players make their choices before the exchange. Apply the same
    // inputs to the real side to include its chain and pending rows.
    for (const c of lesson.commands)
      if (before.act(side, c, 'player') === 'stale') throw Error('Could not replay the defense.');
    const e = g.last;
    if (e?.index !== turn || !achieved(e.lock).includes(goal))
      throw Error('Could not verify the defense.');
    trade = { rise: actual.rise, canceled: e.canceled, sent: e.sent };
  }
  return { turn, side, cursor, input, played: actual.lock, trade, ...lesson };
}

export function* reviewFinishes(
  film: Replay,
  previews: number,
  wasm: WasmFinishes,
): Generator<number, CoachReport> {
  if (!canStudy(film)) throw new Error('Choose a replay with at least one complete turn.');
  const report: CoachReport = {
    checked: 0,
    skipped: 0,
    turns: { perfect: [], quad: [], spin1: [], spin2: [], spin3: [], twist: [] },
  };
  const match = film.seek(0);
  const opening = (side: Side) => ({
    turn: match.rounds[side]!.state.totalPiecesPlaced + 1,
    cursor: match.actions.length,
    input: observe(match.rounds[side]!, previews),
  });
  const starts = [opening(0), ...(duel(film.mode) ? [opening(1)] : [])];
  const both: Side[] = [0, 1];
  for (const [index, end] of film.locks.entries()) {
    const sides = film.mode === 'battle' ? both : [film.inputAt(end - 1)![1]];
    film.advance(match, end);
    for (const side of sides) {
      const { turn, cursor, input } = starts[side];
      const actual = match.rounds[side]!.last;
      // A blocked hold ends a Duel exchange without a new placement.
      if (actual?.index !== turn) continue;
      if (changed(film, cursor, end)) report.skipped++;
      else {
        report.checked++;
        const ref = duel(film.mode) ? { side, turn, cursor, end } : turn;
        for (const kind of alternatives(input, actual, wasm).keys()) report.turns[kind].push(ref);
      }
      if (index + 1 < film.locks.length && match.canAct(side)) starts[side] = opening(side);
    }
    yield index + 1;
  }
  return report;
}
