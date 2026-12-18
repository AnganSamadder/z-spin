import { newTechnique, recordInput, recordTechnique } from './Technique';
import { recordDig, type Dig } from './Dig';
import { puzzleFor, rescueFor, type Rescue } from './Puzzles';
import type { Layout } from './Layout';
import { achieved, isFinish } from './Finish';
import { GameState } from '../state/GameState';
import type { BotCommand } from '../wasm/Route';
import { Physics, type LockEvent, type LockResult } from './Physics';
import { Transit } from './Transit';
import { duel, exchange, offense, Pressure, type Mode, type Warning } from './Pressure';

export type Command = BotCommand | 'lock' | 'gravity' | 'soft_step' | 'cheese';
export type Source = 'player' | 'engine' | 'clock';
export type Status = 'playing' | 'cleared' | 'missed' | 'blocked' | 'hidden' | 'overflow';

export interface Turn {
  index: number;
  lock: LockEvent;
  label: string;
  dug: number;
  attack: number;
  canceled: number;
  sent: number;
  rise: number;
  headroom: number;
  status: Status;
}

// One source of truth for live controls, engine moves and replay. Time is
// external. Gravity and lock delay submit the same discrete inputs as a replay.
export class Round {
  readonly state: GameState;
  readonly physics: Physics;
  readonly seed: number;
  readonly puzzle?: ReturnType<typeof puzzleFor>;
  readonly rescue?: Rescue;
  get challenge() {
    return this.puzzle ?? this.rescue;
  }
  get finishGoal() {
    return isFinish(this.layout?.task) ? this.layout.task : undefined;
  }
  readonly pressure: Pressure;
  revision = 0;
  status: Status = 'playing';
  last: Turn | null = null;
  incoming = 0;
  quietLocks = 0;
  readonly transit?: Transit;
  private outbound = 0;
  readonly technique = newTechnique();
  readonly dig?: Dig;
  readonly stats = {
    dug: 0,
    quads: 0,
    spins: 0,
    perfect: 0,
    maxCombo: 0,
    maxB2B: 0,
    attack: 0,
    canceled: 0,
    sent: 0,
    received: 0,
    risen: 0,
    largestWave: 0,
  };

  constructor(
    readonly mode: Mode,
    seed: number,
    gapSeed?: number,
    readonly duelCap = Infinity,
    readonly layout?: Layout,
  ) {
    if (mode === 'rush') this.transit = new Transit();
    this.puzzle = mode === 'clear' ? puzzleFor(seed) : undefined;
    this.rescue = mode === 'rescue' ? rescueFor(seed) : undefined;
    this.seed = this.challenge?.seed ?? seed >>> 0;
    const s = (this.state = new GameState(this.seed, gapSeed));
    this.physics = new Physics(s);
    this.pressure = new Pressure(mode, this.seed, layout);
    if (layout) {
      this.setRows(layout.rows, layout.garbage);
      s.setOpening(layout.queue);
      s.heldTetromino = layout.hold && { typeKey: layout.hold };
    } else if (this.puzzle) {
      s.skipDraws(11 - this.puzzle.pieces, 0);
      s.heldTetromino = { typeKey: this.puzzle.held };
      this.setRows(this.puzzle.rows);
    } else if (mode === 'dig' || mode === 'deep') {
      s.addCheeseLines(mode === 'dig' ? 10 : 16);
    } else if (mode === 'triple') {
      this.setRows([63, 63, 63, 63, 63, 127, 63, 959, 831, 959]);
      s.setCurrentBag(['T', 'I', 'O', 'S', 'Z', 'L', 'J']);
      s.nextTetrominoQueue = [{ typeKey: 'T' }];
    } else if (this.rescue) {
      if ('queue' in this.rescue) {
        s.setOpening(this.rescue.queue);
        this.setRows(this.rescue.rows, this.rescue.garbage);
      } else {
        const { turn, gaps, stack, holes } = this.rescue;
        s.skipDraws(turn, gaps);
        this.setRows([...stack, ...holes.map((x) => 1023 ^ (1 << x))], holes.length);
      }
      s.heldTetromino = { typeKey: this.rescue.held };
    }
    if (mode === 'dig' || mode === 'deep' || layout?.task === 'dig') {
      this.dig = { gap: null, trail: [] };
      recordDig(this.dig, s, [], 0);
    }
    s.fillNextQueue();
    this.spawn();
  }

  // For replay checkpoints only. Planners receive a public observation
  // instead, keeping both generator states and concealed warnings private.
  clone(): Round {
    const state = this.state.clone();
    const { last, technique } = this;
    return Object.assign(Object.create(Round.prototype) as Round, this, {
      state,
      physics: new Physics(state),
      pressure: this.pressure.clone(),
      transit: this.transit?.clone(),
      last: last && {
        ...last,
        lock: {
          ...last.lock,
          cells: last.lock.cells.map((cell) => ({ ...cell })),
          clearedRows: last.lock.clearedRows.slice(),
        },
      },
      stats: { ...this.stats },
      technique: {
        ...technique,
        right: { ...technique.right },
        center: { ...technique.center },
        spins: technique.spins.slice(),
        inputs: { ...technique.inputs },
        twists: { ...technique.twists, byPiece: { ...technique.twists.byPiece } },
      },
      dig: this.dig && structuredClone(this.dig),
    });
  }

  private setRows(rows: readonly number[], garbage = 0): void {
    const s = this.state;
    rows.forEach((mask, i) => {
      const y = s.board.length - rows.length + i;
      for (let x = 0; x < 10; x++) if (mask & (1 << x)) s.board[y][x] = 0x808080;
      if (i >= rows.length - garbage) s.garbage[y] = mask;
    });
  }

  get remaining(): number {
    let rows = 0;
    for (const mask of this.state.garbage) if (mask) rows++;
    return rows;
  }

  get placementLimit(): number | undefined {
    return this.puzzle?.pieces;
  }
  get escape(): boolean {
    return this.mode === 'rescue' || this.layout?.task === 'rescue';
  }
  get untimed(): boolean {
    return !!(this.challenge || this.layout);
  }

  get warning(): Warning | null {
    return this.status === 'playing'
      ? this.pressure.warning(this.state.totalPiecesPlaced + 1)
      : null;
  }

  get headroom(): number {
    const y = this.state.board.findIndex((row) => row.some((cell) => cell !== null));
    return y < 0 ? 20 : Math.max(0, y - 20);
  }

  private finish(status: Status): void {
    this.status = status;
    this.state.canManipulatePiece = false;
    this.state.gameOver = status !== 'cleared';
  }

  private spawn(): void {
    if (!this.physics.spawnNewTetromino().success) this.finish('blocked');
  }

  // Only the offline referee opts an entire round into historical move proofs.
  // In-game review supplies the rule per input, so takeover always plays today’s rules.
  legacyKicks = false;

  apply(command: Command, source: Source = 'player', legacyKicks = this.legacyKicks): boolean {
    const s = this.state;
    const p = s.currentTetromino;
    if (!p || !s.canManipulatePiece || this.status !== 'playing') return false;
    const grounded = s.isPieceLanded;
    const before = p.y;
    const previousB2B = s.backToBackActive;
    const physics = this.physics;
    let accepted = true;
    switch (command) {
      case 'move_left':
        accepted = physics.moveBlockLeft().success;
        break;
      case 'move_right':
        accepted = physics.moveBlockRight().success;
        break;
      case 'move_to_left':
        accepted = physics.moveAllTheWayLeft().success;
        break;
      case 'move_to_right':
        accepted = physics.moveAllTheWayRight().success;
        break;
      case 'rotate':
        accepted = physics.rotate('clockwise', legacyKicks).success;
        break;
      case 'rotate_ccw':
        accepted = physics.rotate('counter-clockwise', legacyKicks).success;
        break;
      case 'rotate_180':
        accepted = physics.rotate('180', legacyKicks).success;
        break;
      case 'soft_drop':
        physics.moveToBottom();
        accepted = before !== p.y;
        break;
      case 'gravity':
      case 'soft_step':
      case 'move_down':
        physics.moveBlockDown(command === 'soft_step');
        accepted = before !== p.y;
        break;
      case 'hold': {
        const held = physics.performHold();
        accepted = held.success;
        if (held.gameOver) this.finish('blocked');
        break;
      }
      case 'cheese':
        if (this.mode !== 'zen') return false;
        if (s.addCheeseLines(10)) this.finish('overflow');
        else if (physics.checkCollision(p.x, p.y, p.shape)) this.finish('blocked');
        else s.isPieceLanded = physics.checkCollision(p.x, p.y + 1, p.shape);
        break;
      case 'hard_drop':
      case 'lock': {
        const result = command === 'lock' ? physics.lockTetromino() : physics.performHardDrop();
        if (!result.lock) return false;
        this.resolve(result, result.lock, previousB2B);
        break;
      }
      default:
        return false;
    }
    if (!accepted) return false;
    recordInput(this.technique, command, source);
    if (grounded && s.currentTetromino === p && s.isPieceLanded && command !== 'cheese') {
      s.lockResetsCount = Math.min(s.maxLockResets, s.lockResetsCount + 1);
    }
    if (source !== 'clock') {
      s.totalKeyPresses++;
      if (source === 'engine') s.engineKeyPresses++;
      else s.humanKeyPresses++;
    }
    this.revision++;
    return true;
  }

  private resolve(result: LockResult, lock: LockEvent, previousB2B: boolean): void {
    const s = this.state;
    const stats = this.stats;
    const index = s.totalPiecesPlaced;
    const dug = s.clearGarbage(lock.clearedRows);
    if (this.dig) recordDig(this.dig, s, lock.clearedRows, dug);
    recordTechnique(this.technique, s, lock);
    const headroom = this.headroom;
    const lines = result.clearedLines;
    const attack = offense(lines, lock.spin, lock.perfectClear, previousB2B, lock.comboCount);
    const versus = duel(this.mode);
    const trade = this.trade(attack, lines, index);
    const rise = result.gameOver ? 0 : versus ? trade.rise : this.pressure.arrive(index);
    const sent = versus ? trade.sent : 0;
    this.outbound = sent;
    if (versus && !result.gameOver) this.incoming = trade.waiting;
    stats.dug += dug;
    stats.quads += Number(lines === 4);
    stats.spins += Number(lock.spin);
    stats.perfect += Number(lock.perfectClear);
    stats.maxCombo = Math.max(stats.maxCombo, lock.comboCount);
    stats.maxB2B = Math.max(stats.maxB2B, lock.b2bCount);
    stats.attack += attack;
    stats.canceled += trade.canceled;
    stats.sent += sent;
    stats.risen += rise;
    if (this.mode === 'blind') this.quietLocks = rise ? 0 : this.quietLocks + 1;
    if (result.gameOver) this.finish('hidden');
    else if (rise && s.addCheeseLines(rise)) this.finish('overflow');
    else {
      const end = objective(this, lock, this.remaining, s.totalLinesCleared, index);
      if (end) this.finish(end);
      else {
        this.spawn();
        if (this.status === 'playing' && this.escape && rise) this.finish('cleared');
      }
    }
    if (this.status === 'playing' || this.status === 'cleared') {
      stats.largestWave = Math.max(stats.largestWave, rise);
    }
    this.last = {
      index,
      lock,
      label: result.displayInfo?.clearType ?? '',
      dug,
      attack,
      sent,
      canceled: trade.canceled,
      rise,
      headroom,
      status: this.status,
    };
  }

  incomingBy(at?: number): number {
    return this.incoming + (at !== undefined && this.transit ? this.transit.due(at) : 0);
  }

  // The study ends after the final attacks cross, before another rise.
  // Uncapped live duels apply the ordinary clear delay on every turn.
  trade(attack: number, lines: number, index: number, waiting = this.incoming) {
    return exchange(waiting, attack, lines > 0 || index >= this.duelCap);
  }

  deliver(other: Round): void {
    if (this.outbound === 0) return;
    other.stats.received += this.outbound;
    if (other.transit) other.transit.send(this.outbound);
    else {
      other.incoming += this.outbound;
      other.revision++;
    }
    this.outbound = 0;
  }
}

export function objective(
  { mode, placementLimit, dig, finishGoal }: Round,
  lock: LockEvent,
  remaining: number,
  lines: number,
  index: number,
) {
  if (finishGoal) return achieved(lock).includes(finishGoal) ? 'cleared' : 'missed';
  if (placementLimit !== undefined)
    return lock.perfectClear ? 'cleared' : index >= placementLimit ? 'missed' : null;
  if (mode === 'triple') return lock.spin && lock.clearedRows.length === 3 ? 'cleared' : 'missed';
  if (dig && !remaining) return 'cleared';
  if (mode === 'sprint' && lines >= 40) return 'cleared';
  return null;
}

export function reconcile(a: Round, b: Round): void {
  a.deliver(b);
  b.deliver(a);
}
