import { MAX_STRIDE, Replay, type Match } from '../logic/Match';
import { survivalMode } from '../logic/Pressure';
import {
  occupancy,
  observe,
  solve,
  strength,
  type Analysis,
  type Search,
  type Observation,
  type WasmPlanner,
} from './Planner';
import { prove, type Proof } from './Proof';
import { cells } from './Route';

const NEARBY = 16;
export const LOOK_BACK = 80;
export const WIDE_BACK = 144;
export const BEYOND = 8;

export function canSave(film: Replay): boolean {
  return survivalMode(film.mode) && film.ended && film.length > 0;
}

export interface Save {
  alternative: Replay;
  played?: Pick<Proof['target'], 'type' | 'x' | 'y' | 'rotation'>;
  target: Proof['target'];
  wave?: { rows: number; before: number; after: number };
  turn: number;
  route: Proof['commands'];
  previews: number;
  steps: Analysis[];
}

// Only the replay clock is synthetic. Validate the inputs, the lock, the
// pressure and the next spawn by playing the same game as the original.
function play(match: Match, proof: Proof): void {
  const start = match.time;
  for (const [i, command] of proof.commands.entries()) {
    match.time = start + ((i + 1) * 500) / proof.commands.length;
    const result = match.act(0, command, 'engine', proof, i);
    if (result !== (i + 1 === proof.commands.length ? 'locked' : 'moved')) {
      throw Error('Could not verify the alternative move.');
    }
  }
}

// Finish each group before rewinding further. Most saves only need the
// narrow search. Try full Survival too before dropping eight more pieces.
function* retries<T>(positions: T[], full: Search) {
  // The narrow rescue keeps its conservative hole cost. It can find an
  // early exit that the longer search, willing to build ledges, misses.
  const fast = { ...full, width: 12, adaptive: false, continuations: false, priceTucks: false };
  for (let at = 0; at < positions.length; at += 8) {
    const batch = positions.slice(at, at + 8);
    for (const options of [fast, full]) {
      for (const position of batch) yield { position, options };
    }
  }
}

type Fork = {
  turn: number;
  match: Match;
  footprint?: string;
  played: Save['played'];
};

type Line = {
  attempt: Match;
  steps: Analysis[];
  route: Save['route'];
};

type Path = Line & { cost: number; position: Fork };

type Result = (Line & { position: Fork }) | null;
export type SaveProgress = { pass: number; total: number; piece: number; goal: number };
export type Query = {
  turn: number;
  inputs: Observation[];
  search: Search;
  progress?: SaveProgress;
};
type Inspect<T> = Generator<Query, T, Analysis[]>;

function* plan(turn: number, input: Observation, search: Search): Inspect<Analysis> {
  const [analysis] = yield { turn, inputs: [input], search };
  return analysis;
}

interface Pass {
  back: number;
  keep: number;
  width: number;
  penalty: number;
  depth: number;
  // A positive bonus gives a newly tried fork a chance to catch up
  // with the routes already in progress.
  bonus: number;
  carry: number;
  forecast?: boolean;
  adaptive?: boolean;
  anchor?: boolean;
  dig?: boolean;
}

// Spend little on nearby repairs. When very few pieces are visible, try
// several cheap two-piece continuations before paying for draw forecasts.
function* passes(short: boolean): Generator<Pass> {
  yield { back: 40, keep: 6, width: 12, penalty: 450, depth: 6, bonus: 1100, carry: 0.18 };
  if (short) {
    yield {
      back: LOOK_BACK,
      keep: 18,
      width: 3,
      penalty: 120,
      depth: 2,
      bonus: 0,
      carry: 0.12,
      anchor: true,
    };
  }
  yield {
    back: LOOK_BACK,
    keep: 12,
    width: 12,
    penalty: 700,
    depth: 6,
    bonus: 0,
    carry: 0.25,
    adaptive: true,
  };
  yield {
    back: LOOK_BACK,
    keep: 10,
    width: 8,
    penalty: 500,
    depth: 6,
    bonus: 1500,
    carry: 0.12,
    adaptive: true,
  };
}

function* wider(positions: Fork[], stop: number, previews: number): Inspect<Result> {
  const attempts: Pass[] = [
    {
      back: WIDE_BACK,
      keep: 40,
      width: 12,
      penalty: 540,
      depth: 6,
      forecast: true,
      bonus: 400,
      carry: 0.4,
    },
  ];
  // Late Climb adds seven rows every eight locks. A clean-looking
  // surface alone won't help if too many gray rows are still buried.
  if (positions[0].match.mode === 'climb' && previews === 5) {
    attempts.push({
      back: WIDE_BACK,
      keep: 46,
      width: 10,
      depth: 4,
      penalty: 1150,
      bonus: 0,
      carry: 0.28,
      dig: true,
    });
  }
  // If deep searches agree on a losing setup, spend the remaining work
  // on more distinct fields, each with a cheaper two-lock lookahead.
  attempts.push({
    back: WIDE_BACK,
    keep: 88,
    width: 8,
    depth: 2,
    penalty: 465,
    bonus: 0,
    carry: 0.32,
  });
  for (const [i, pass] of attempts.entries()) {
    const result = yield* detour(positions, stop, previews, pass, {
      pass: i + 1,
      total: attempts.length,
    });
    if (result) return result;
  }
  return null;
}

// Each new fork can compete against the routes already in progress at
// that turn. All of them experience the same waves. A single greedy tail
// would miss lines that need more than one change to survive.
function* detour(
  positions: Fork[],
  stop: number,
  previews: number,
  pass: Pass,
  stage?: Pick<SaveProgress, 'pass' | 'total'>,
): Inspect<Result> {
  const { back, keep, width, penalty, depth, adaptive, bonus, carry } = pass;
  const forecast = pass.forecast ?? adaptive === true;
  const options: Search = {
    width,
    depth,
    forecast,
    continuations: forecast,
    exact: true,
    adaptive,
    priceTucks: forecast || !!stage,
  };
  let beam: Path[] = [];
  const last = stop - BEYOND;
  const first = positions[Math.min(back, positions.length) - 1].turn;
  for (let turn = first; turn <= stop; turn++) {
    if (turn <= last && (turn === first || !pass.anchor)) {
      const position = positions[last - turn];
      beam.push({ attempt: position.match, steps: [], route: [], cost: 0, position });
    }
    if (!beam.length) continue;
    const inputs = beam.map((path) => observe(path.attempt.rounds[0], previews));
    const progress = stage && { ...stage, piece: turn, goal: stop };
    const plans = yield { turn: beam[0].position.turn, inputs, search: options, progress };
    const moves = [];
    for (const [parent, path] of beam.entries()) {
      const plan = plans[parent];
      for (const [i, target] of plan.candidates.entries()) {
        if (
          !path.steps.length &&
          cells(target.type, target.x, target.y, target.rotation).join(',') ===
            path.position.footprint
        )
          continue;
        // Each analysis prices a board and orders its suggestions. Carry
        // some of the previous price to break ties across different boards.
        let cost = plan.cost + penalty * i + (path.steps.length ? path.cost * carry : -bonus);
        if (pass.dig) {
          const game = path.attempt.rounds[0];
          // Reward total progress. In the last five waves prefer routes
          // that have already removed the rows with the hardest gaps.
          cost +=
            Math.max(0, 40 - (stop - turn)) * 68 * game.remaining -
            400 * (game.state.totalLinesCleared + target.lines);
        }
        moves.push({ path, cost, plan, target });
      }
    }
    moves.sort((a, b) => a.cost - b.cost);
    beam = [];
    const boards = new Set<string>();
    for (const { path, cost, plan, target } of moves) {
      const attempt = path.attempt.checkpoint(path.attempt.actions.slice());
      const game = attempt.rounds[0];
      const proof = prove(game, observe(game, previews), { ...plan, candidates: [target] });
      if (!proof) continue;
      play(attempt, proof);
      if (attempt.ended) continue;
      // At equal lock counts, an occupied hold means exactly one extra
      // draw. Identical boards and reserves have the same remaining deal.
      const state = game.state;
      const key =
        String.fromCharCode(game.remaining, ...occupancy(state.board)) +
        (state.heldTetromino?.typeKey ?? '');
      if (boards.has(key)) continue;
      boards.add(key);
      const steps = [...path.steps, proof.analysis];
      const route = path.steps.length ? path.route : proof.commands;
      if (attempt.lockCount === stop) return { attempt, steps, route, position: path.position };
      beam.push({ attempt, steps, route, cost, position: path.position });
      if (beam.length === keep) break;
    }
  }
  return null;
}

function* search(positions: Fork[], full: Search, previews: number, last: number): Inspect<Result> {
  for (const { position, options } of retries(positions.slice(0, NEARBY), full)) {
    const { turn, match, footprint } = position;
    const root = yield* plan(turn, observe(match.rounds[0], previews), options);
    const tried = new Set([footprint]);
    for (const target of root.candidates) {
      const key = cells(target.type, target.x, target.y, target.rotation).join(',');
      if (tried.has(key)) continue;
      const attempt = match.checkpoint();
      const game = attempt.rounds[0];
      const first = prove(game, observe(game, previews), { ...root, candidates: [target] });
      if (!first) continue;
      tried.add(key);
      const steps: Analysis[] = [first.analysis];
      play(attempt, first);
      while (!attempt.ended && attempt.lockCount < last + BEYOND) {
        const input = observe(game, previews);
        const proof = prove(game, input, yield* plan(turn, input, options));
        if (!proof) break;
        // Keep only the chosen public target. Proofs retain an old round
        // and must never be reused on the player's live practice board.
        steps.push({ ...proof.analysis, candidates: [proof.target] });
        play(attempt, proof);
      }
      if (attempt.ended || attempt.lockCount !== last + BEYOND) continue;

      return { attempt, steps, position, route: first.commands };
    }
  }
  for (const pass of passes(previews < 2)) {
    const escape = yield* detour(positions, last + BEYOND, previews, pass);
    if (escape) return escape;
  }
  return null;
}

// Search from the end so the player keeps as much of their own game as
// possible. Each planner call sees only a public observation. The replay
// settles the outcome, so a line that works here may depend on the seed.
export function* findSave(
  film: Replay,
  previews: number,
  wasm: WasmPlanner,
  wide = false,
): Generator<number | SaveProgress, Save | null> {
  const work = inspectSave(film, previews, wide);
  let step = work.next();
  while (!step.done) {
    const { turn, inputs, search, progress } = step.value;
    const results: Analysis[] = [];
    if (!inputs.length) yield turn;
    for (const input of inputs) {
      yield progress ?? turn;
      results.push(solve(wasm, input, 'Survival', search));
    }
    step = work.next(results);
  }
  return step.value;
}

// The caller can solve a group of public observations in a worker. The
// recording, seed, deal and pressure generator stay on the host.
export function* inspectSave(film: Replay, previews: number, wide = false): Inspect<Save | null> {
  if (!canSave(film)) return null;
  const locks = film.locks;
  const last = film.turnCount;
  const start = Math.max(1, last - (wide ? WIDE_BACK : LOOK_BACK) + 1);
  // These recovery passes were measured with the original field price.
  // Keep their existing lessons stable when live Survival is retuned.
  const full = {
    ...strength('Survival', 'strong', film.mode, 'Survival', previews),
    carryCosts: false,
    blindRisk: false,
    widenTucks: false,
  };
  // Keep only tiny state snapshots per turn, even for a million-input run.
  let original = film.seek(locks[start - 2] ?? 0);
  let mark = original.actions.length;
  const positions: Fork[] = [];
  for (let turn = start; turn <= last; turn++) {
    const match = original.checkpoint();
    const to = locks[turn - 1] ?? film.length;
    // A single turn can contain thousands of sideways taps.
    if (to - mark >= MAX_STRIDE) {
      yield { turn: last, inputs: [], search: full };
      mark = to;
    }
    if (to - original.actions.length > MAX_STRIDE) original = film.seek(to);
    else film.advance(original, to);
    const lock = turn <= locks.length ? original.rounds[0].last?.lock : undefined;
    const footprint = lock?.cells.map(({ x, y }) => y * 10 + x).join(',');
    const played = lock && { type: lock.typeKey, x: lock.x, y: lock.y, rotation: lock.rotation };
    positions.push({ turn, match, footprint, played });
  }

  positions.reverse();
  // The optional retry keeps more independent routes in play and skips
  // the first review's nearby scan.
  const found = wide
    ? yield* wider(positions, last + BEYOND, previews)
    : yield* search(positions, full, previews, last);
  if (!found) return null;
  const {
    attempt,
    steps,
    route,
    position: { turn, played },
  } = found;
  const target = steps[0].candidates[0];
  // Reuse the original seek checkpoints and the correct legacy prefix.
  // Replay every new action a second time without the planner.
  const branch = film.seek(locks[turn - 2] ?? 0);
  let wave: Save['wave'];
  const lost = original.rounds[0].last;
  for (const action of attempt.actions) {
    branch.playRecorded(action);
    if (action[4] === undefined || !lost?.rise || lost.index !== last) continue;
    const escape = branch.rounds[0].last;
    if (escape?.index === last && escape.rise === lost.rise) {
      wave = { rows: lost.rise, before: lost.headroom, after: escape.headroom };
    }
  }
  return {
    alternative: Replay.capture(branch),
    turn,
    played,
    target,
    route,
    previews,
    steps: steps.map((analysis, i) => ({
      ...analysis,
      lesson: { turn: turn + i, step: i + 1, count: steps.length },
    })),
    wave,
  };
}
