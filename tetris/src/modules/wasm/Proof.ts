import { traceLine, type PlanStep } from './Escape';
import { duel } from '../logic/Pressure';
import { TETROMINOES, TETROMINO_KEYS } from '../../constants';
import { objective, Round, type Status, type Turn } from '../logic/Round';
import type { GameState } from '../state/GameState';
import { cells, route, type BotCommand } from './Route';
import {
  currentObservation,
  knownDraws,
  lastDraw,
  occupancy,
  type Analysis,
  type Observation,
  type Target,
} from './Planner';

type Step = {
  x: number;
  y: number;
  rotation: number;
  type: string;
  held?: string;
  canHold: boolean;
  lastAction: string;
  score: number;
  landed: boolean;
  resets: number;
};

export interface Proof {
  game: Round;
  revision: number;
  input: Observation;
  target: Target;
  analysis: Analysis;
  commands: BotCommand[];
  before: Step[];
  result: Omit<Turn, 'status' | 'rise'> & { status: Status | null; rise: number | null };
  rows: Uint16Array;
  garbage: Uint16Array;
  score: number;
  held?: string;
}

function pose(s: GameState): Step {
  const p = s.currentTetromino!;
  return {
    x: p.x,
    y: p.y,
    rotation: p.rotation,
    type: p.typeKey,
    held: s.heldTetromino?.typeKey,
    canHold: s.canHold,
    lastAction: s.lastAction,
    score: s.score,
    landed: s.isPieceLanded,
    resets: s.lockResetsCount,
  };
}

function matches(s: GameState, expected: Step): boolean {
  const p = s.currentTetromino;
  return (
    !!p &&
    p.x === expected.x &&
    p.y === expected.y &&
    p.rotation === expected.rotation &&
    p.typeKey === expected.type &&
    s.heldTetromino?.typeKey === expected.held &&
    s.canHold === expected.canHold &&
    s.lastAction === expected.lastAction &&
    s.score === expected.score &&
    s.isPieceLanded === expected.landed &&
    s.lockResetsCount === expected.resets
  );
}

function matchesBoard(s: GameState, rows: Uint16Array, garbage: Uint16Array, shift = 0): boolean {
  for (let y = 0; y < 40; y++) {
    const line = s.board[y];
    let mask = 0;
    for (let x = 0; x < 10; x++) if (line[x] !== null) mask |= 1 << x;
    if (y + shift < 40) {
      if (mask !== rows[y + shift] || s.garbage[y] !== garbage[y + shift]) return false;
    } else {
      // Newly revealed holes were not available to the solver.
      const gap = 1023 ^ mask;
      if (mask !== s.garbage[y] || !gap || gap & (gap - 1)) return false;
    }
  }
  return true;
}

// Project an independent turn with the same physics, using only visible
// previews. The simulation's dummy generator cannot reveal real pieces.
function simulate(game: Round, input: Observation): Round {
  const shadow = new Round('zen', 1);
  shadow.legacyKicks = game.legacyKicks;
  const s = game.state;
  const deduced = lastDraw(input);
  Object.assign(shadow.state, {
    board: s.board.map((row) => row.slice()),
    garbage: s.garbage.slice(),
    currentTetromino: { ...s.currentTetromino! },
    heldTetromino: s.heldTetromino,
    nextTetrominoQueue:
      deduced === undefined
        ? s.nextTetrominoQueue.slice(0, input.queue.length - 1)
        : [{ typeKey: TETROMINO_KEYS[deduced] }],
    canHold: s.canHold,
    isPieceLanded: s.isPieceLanded,
    lockResetsCount: s.lockResetsCount,
    totalPiecesPlaced: s.totalPiecesPlaced,
    totalLinesCleared: s.totalLinesCleared,
    score: s.score,
    comboCount: s.comboCount,
    backToBackActive: s.backToBackActive,
    backToBackCount: s.backToBackCount,
    lastAction: s.lastAction,
    lastKickOffset: s.lastKickOffset,
  });
  return shadow;
}

// Only compare the originally revealed part of the queue. After empty hold
// the first preview is active and the new last preview is still private.
function matchesPublic(game: Round, input: Observation, drew: boolean): boolean {
  const s = game.state;
  const warning = game.warning;
  if ((game.mode === 'blind' ? game.quietLocks : undefined) !== input.quietLocks) return false;
  if (!drew && lastDraw(input) !== undefined && s.bagMask(0) !== input.bag) return false;
  if (
    s.totalLinesCleared !== input.lines ||
    game.incomingBy(input.settleAt) !== input.incoming ||
    warning?.in !== input.warning?.in ||
    warning?.rows !== input.warning?.rows ||
    s.comboCount !== input.combo ||
    s.backToBackActive !== input.b2b
  )
    return false;
  const start = drew ? 2 : 1;
  for (let i = start; i < input.queue.length; i++) {
    if (s.nextTetrominoQueue[i - start]?.typeKey !== TETROMINO_KEYS[input.queue[i]]) return false;
  }
  return true;
}

function nextDraw(input: Observation, target: Target) {
  return target.hold && input.held < 0 ? input.queue[2] : (input.queue[1] ?? lastDraw(input));
}

function projectedStatus(
  game: Round,
  shadow: Round,
  turn: Turn,
  rise: number | null,
  next: number | undefined,
): Status | null {
  if (turn.status === 'hidden') return 'hidden';
  if (rise === null) return null;
  if (turn.headroom < rise) return 'overflow';
  const goal = objective(
    game,
    turn.lock,
    shadow.remaining,
    shadow.state.totalLinesCleared,
    turn.index,
  );
  if (goal) return goal;
  // Future holes cannot reach the spawn rows. Translate the spawn into
  // coordinates on the cleared board, before the public rise.
  const kind = TETROMINO_KEYS[next ?? -1];
  if (!kind) return null;
  if (
    shadow.physics.checkCollision(
      4,
      (kind === 'O' ? 19 : 20) + rise,
      TETROMINOES[kind].shapes[0],
      kind,
    )
  )
    return 'blocked';
  return game.escape && rise ? 'cleared' : 'playing';
}

export function prove(game: Round, input: Observation, analysis: Analysis): Proof | null {
  const state = game.state;
  const active = state.currentTetromino;
  if (
    !currentObservation(game, input) ||
    game.status !== 'playing' ||
    !active ||
    input.queue[0] !== TETROMINO_KEYS.indexOf(active.typeKey) ||
    active.x !== input.x ||
    active.y !== input.y ||
    active.rotation !== input.rotation ||
    state.canHold !== input.canHold ||
    (state.lastAction === 'rotate') !== input.rotated ||
    (state.heldTetromino ? TETROMINO_KEYS.indexOf(state.heldTetromino.typeKey) : -1) !==
      input.held ||
    !matchesPublic(game, input, false) ||
    !matchesBoard(state, input.rows, input.garbage)
  )
    return null;
  for (const target of analysis.candidates) {
    const shadow = simulate(game, input);
    const commands = route(
      shadow.state,
      target.requireSpin ? { ...target, spin: true } : target,
      shadow.legacyKicks,
    );
    if (!commands) continue;
    const before: Step[] = [];
    let possible = true;
    for (const cmd of commands) {
      before.push(pose(shadow.state));
      if (target.requireSpin && cmd === 'hard_drop' && !shadow.physics.isTSpin()) {
        possible = false;
        break;
      }
      if (!shadow.apply(cmd, 'engine')) {
        possible = false;
        break;
      }
    }
    const result = shadow.last;
    if (
      !possible ||
      !result ||
      (target.requireSpin && result.lock.dropDistance !== 0) ||
      result.lock.clearedRows.length !== target.lines ||
      target.spin !== result.lock.spin ||
      (target.twist && !result.lock.twist)
    )
      continue;
    const goal = cells(target.type, target.x, target.y, target.rotation);
    if (!goal.every((cell, i) => cell === result.lock.cells[i].y * 10 + result.lock.cells[i].x))
      continue;
    let rise: number | null = input.warning?.in === 1 ? input.warning.rows : 0;
    if (game.mode === 'blind') rise = null;
    const trade = game.trade(result.attack, target.lines, result.index, input.incoming);
    const versus = duel(game.mode);
    if (versus) rise = trade.rise;
    if (result.status === 'hidden') rise = 0;
    const next = nextDraw(input, target);
    const status = projectedStatus(game, shadow, result, rise, next);
    if (game.finishGoal && status !== 'cleared') continue;
    if (
      analysis.depth > 0 &&
      (status === 'blocked' || status === 'hidden' || status === 'overflow')
    )
      continue;
    return {
      game,
      revision: game.revision,
      input,
      analysis,
      target,
      commands,
      before,
      result: { ...result, rise, status, canceled: trade.canceled, sent: versus ? trade.sent : 0 },
      rows: occupancy(shadow.state.board),
      garbage: shadow.state.garbage,
      score: shadow.state.score,
      held: shadow.state.heldTetromino?.typeKey,
    };
  }
  return null;
}

export function projectLine(proof: Proof): PlanStep[] {
  const { game, input, analysis, target } = proof;
  const line = analysis.line;
  if (
    !line ||
    line[0] !== target ||
    duel(game.mode) ||
    input.incoming ||
    input.finish ||
    input.goal ||
    game.challenge ||
    game.escape ||
    game.mode === 'triple'
  )
    return [];
  return traceLine(knownDraws(input), line, game).path;
}

function confirmed(game: Round, proof: Proof): boolean {
  const actual = game.last;
  const expected = proof.result.lock;
  const s = game.state;
  const turn = proof.result;
  if (
    !actual ||
    (turn.rise !== null && turn.rise !== actual.rise) ||
    (turn.status !== null && turn.status !== actual.status) ||
    turn.index !== actual.index ||
    turn.attack !== actual.attack ||
    turn.sent !== actual.sent ||
    turn.canceled !== actual.canceled ||
    turn.dug !== actual.dug ||
    turn.headroom !== actual.headroom ||
    s.score !== proof.score ||
    s.heldTetromino?.typeKey !== proof.held ||
    !matchesBoard(s, proof.rows, proof.garbage, actual.rise)
  )
    return false;
  const lock = actual.lock;
  if (
    lock.typeKey !== expected.typeKey ||
    lock.spin !== expected.spin ||
    lock.twist !== expected.twist ||
    lock.perfectClear !== expected.perfectClear ||
    lock.scoreDelta !== expected.scoreDelta ||
    lock.comboCount !== expected.comboCount ||
    lock.b2bCount !== expected.b2bCount ||
    lock.clearedRows.length !== expected.clearedRows.length ||
    !expected.clearedRows.every((y, i) => y === lock.clearedRows[i]) ||
    !expected.cells.every(({ x, y }, i) => x === lock.cells[i].x && y === lock.cells[i].y)
  )
    return false;

  const spawned =
    game.status === 'playing' ||
    game.status === 'blocked' ||
    (game.escape && game.status === 'cleared');
  if (!spawned) return !s.currentTetromino;
  const queue = proof.input.queue;
  const i = proof.target.hold && proof.input.held < 0 ? 2 : 1;
  // Compare only the known prefix. Newly drawn queue entries are observations.
  for (let j = i + 1; j < queue.length; j++) {
    if (s.nextTetrominoQueue[j - i - 1]?.typeKey !== TETROMINO_KEYS[queue[j]]) return false;
  }
  const kind =
    TETROMINO_KEYS[nextDraw(proof.input, proof.target) ?? -1] ?? s.currentTetromino?.typeKey;
  if (!kind) return game.status === 'blocked';
  const y = kind === 'O' ? 19 : 20;
  const blocked = game.physics.checkCollision(4, y, TETROMINOES[kind].shapes[0], kind);
  if (blocked) return game.status === 'blocked' && !s.currentTetromino;
  const p = s.currentTetromino;
  return !!p && p.typeKey === kind && p.x === 4 && p.y === y && p.rotation === 0 && s.canHold;
}

export type Execution = 'stale' | 'mismatch' | 'moved' | 'locked';

export function execute(game: Round, proof: Proof, index: number): Execution {
  const s = game.state;
  if (
    game !== proof.game ||
    proof.revision + index !== game.revision ||
    !proof.before[index] ||
    game.status !== 'playing' ||
    !matches(s, proof.before[index]) ||
    !matchesPublic(game, proof.input, index > 0 && proof.target.hold && proof.input.held < 0) ||
    !matchesBoard(s, proof.input.rows, proof.input.garbage)
  )
    return 'stale';
  if (proof.commands[index] === 'hard_drop' && proof.input.incoming !== game.incoming)
    return 'stale';
  if (!game.apply(proof.commands[index], 'engine')) return 'mismatch';
  if (index + 1 === proof.commands.length) return confirmed(game, proof) ? 'locked' : 'mismatch';
  return matches(s, proof.before[index + 1]) ? 'moved' : 'mismatch';
}
