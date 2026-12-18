import { Highlights, type Highlight } from './Highlights';
import { COMPACT_LIMIT, MAX_STRIDE, compact, fittingCount, InputHistory, unpack } from './Compact';
import { duel, MODES, timed, type Mode } from './Pressure';
import { reconcile, Round, type Command, type Source } from './Round';
import { execute, type Execution, type Proof } from '../wasm/Proof';
import { readLayout, type Layout } from './Layout';

export type Side = 0 | 1;
export type Action = [
  at: number,
  side: Side,
  source: Source,
  command: Command,
  checkpoint?: number,
];

const OLD_KICKS_VERSION = 2;
export const REPLAY_VERSION = 3;
export { MAX_STRIDE };
export const MAX_REPLAY_BYTES = 32 * 1024 * 1024;

const recordings = new WeakMap<Match, InputHistory>();

export class Match {
  readonly rounds: [Round, Round?];
  private get history(): InputHistory {
    return recordings.get(this)!;
  }
  // A branch of a v2 run can start with inputs under its old quarter-turn rules.
  // Count controls, not locks. A player may take over in the middle of a piece.
  private legacyCount = 0;
  get legacyInputs(): number {
    return this.legacyCount;
  }
  get actions(): readonly Action[] {
    return this.history.actions;
  }
  readonly seed: number;
  readonly layout?: Layout;
  private waiting = [false, false];
  private clips: [Highlights, Highlights?] = [new Highlights(0)];
  get highlights(): readonly Highlight[] {
    return Object.freeze(this.clips.flatMap((c) => c!.list()));
  }
  private elapsed = 0;
  get time(): number {
    return this.elapsed;
  }
  set time(ms: number) {
    if (this.mode === 'rush') {
      const at = Math.round(ms);
      for (const g of this.rounds) if (g?.transit) g.incoming += g.transit.advance(at);
    }
    this.elapsed = ms;
  }
  ended = false;
  winner: 'left' | 'right' | 'draw' | null = null;

  constructor(
    readonly mode: Mode,
    seed: number,
    readonly duelCap = Infinity,
    layout?: Layout,
  ) {
    recordings.set(this, new InputHistory());
    if (
      duelCap !== Infinity &&
      (mode !== 'battle' || !Number.isInteger(duelCap) || duelCap < 1 || duelCap > 1000000)
    ) {
      throw new RangeError('Invalid duel limit');
    }
    if (mode === 'lab') this.layout = readLayout(layout);
    else if (layout !== undefined) throw Error('Custom boards require Board lab.');
    const left = new Round(mode, seed, undefined, duelCap, this.layout);
    if (this.layout && left.status !== 'playing')
      throw Error('The stack blocks the opening piece. Clear space at spawn.');
    this.seed = left.seed;
    if (duel(mode)) this.clips.push(new Highlights(1));
    this.rounds = duel(mode) ? [left, new Round(mode, seed, seed ^ 0x530b2173, duelCap)] : [left];
  }

  // A rescue can fork thousands of times. Copy the existing deal once,
  // without constructing a new opening or advancing the delivery clock.
  checkpoint(history: Action[] = []): Match {
    const rounds: Match['rounds'] = [this.rounds[0].clone()];
    const clips: Match['clips'] = [this.clips[0].clone()];
    if (this.rounds[1]) rounds.push(this.rounds[1].clone());
    if (this.clips[1]) clips.push(this.clips[1].clone());
    const copy = Object.assign(Object.create(Match.prototype) as Match, this, {
      rounds,
      clips,
      waiting: this.waiting.slice(),
    });
    recordings.set(copy, new InputHistory(MAX_STRIDE, [], history));
    return copy;
  }

  get lockCount(): number {
    const [first, second] = this.rounds;
    return (
      first.state.totalPiecesPlaced +
      (this.mode === 'rush' && second ? second.state.totalPiecesPlaced : 0)
    );
  }

  canAct(side: Side): boolean {
    return !this.ended && !this.waiting[side] && this.rounds[side]?.status === 'playing';
  }

  act(side: Side, command: Command, source: Source, proof?: Proof, index = 0): Execution {
    return this.apply(side, command, source, proof, index);
  }

  private apply(
    side: Side,
    command: Command,
    source: Source,
    proof?: Proof,
    index = 0,
    legacy = this.rounds[side]?.legacyKicks,
    recorded?: Action,
  ): Execution {
    if (!this.canAct(side)) return 'stale';
    const game = this.rounds[side]!;
    const revision = game.revision;
    const placed = game.state.totalPiecesPlaced;
    let result: Execution;
    if (proof) {
      if (command !== proof.commands[index] || source !== 'engine') return 'stale';
      result = execute(game, proof, index);
    } else {
      const success = game.apply(command, source, legacy);
      result = !success ? 'stale' : game.state.totalPiecesPlaced !== placed ? 'locked' : 'moved';
    }
    if (game.revision === revision) return result;
    let digest: number | undefined;
    if (game.state.totalPiecesPlaced !== placed || game.status !== 'playing') {
      this.finishTurn(side);
      digest = this.fingerprint();
    }
    if (recorded && recorded[4] !== digest) return 'stale';
    const action: Action = recorded ?? [Math.round(this.time), side, source, command];
    if (!recorded && digest !== undefined) action.push(digest);
    Object.freeze(action);
    const history = this.history;
    const cursor = history.length + 1;
    if (legacy) this.legacyCount = cursor;
    if (this.mode === 'battle') {
      // Both sides start and finish at the same exchange boundary.
      if (action.length === 5 && !this.waiting[side]) {
        this.clips[0].add(this.rounds[0].last, cursor);
        this.clips[1]!.add(this.rounds[1]!.last, cursor);
      }
    } else if (game.state.totalPiecesPlaced !== placed) {
      this.clips[side]!.add(game.last, cursor);
    }
    history.push(action, this);
    return result;
  }

  private finishTurn(side: Side): void {
    const [left, right] = this.rounds;
    if (!right) {
      this.ended = left.status !== 'playing';
      return;
    }
    if (this.mode === 'rush') {
      const [actor, other] = side ? [right, left] : [left, right];
      actor.deliver(other);
      this.ended = actor.status !== 'playing';
      if (this.ended) this.winner = side ? 'left' : 'right';
      return;
    }
    this.waiting[side] = true;
    if (!this.waiting[0] || !this.waiting[1]) return;
    reconcile(left, right);
    this.waiting.fill(false);
    const a = left.status === 'playing';
    const b = right.status === 'playing';
    this.ended = !a || !b || left.state.totalPiecesPlaced >= this.duelCap;
    if (this.ended) this.winner = a === b ? 'draw' : a ? 'left' : 'right';
  }

  // A deterministic cross-check for rule drift, not a security signature.
  fingerprint(): number {
    let h = 2166136261;
    function add(n: number) {
      h = Math.imul(h ^ n, 16777619);
    }
    add(this.seed);
    if (this.layout) {
      const layout = JSON.stringify(this.layout);
      for (let i = 0; i < layout.length; i++) add(layout.charCodeAt(i));
    }
    if (this.duelCap !== Infinity) add(this.duelCap);
    for (const round of this.rounds) {
      if (!round) continue;
      if (round.transit) {
        add(round.transit.now);
        for (const { at, rows } of round.transit.packets) {
          add(at);
          add(rows);
        }
      }
      const s = round.state;
      for (let y = 0; y < 40; y++) {
        for (const cell of s.board[y]) add(cell ?? -1);
        add(s.garbage[y]);
      }
      const p = s.currentTetromino;
      const text = JSON.stringify([
        round.status,
        round.incoming,
        p?.typeKey,
        p?.x,
        p?.y,
        p?.rotation,
        s.heldTetromino?.typeKey,
        s.canHold,
        s.nextTetrominoQueue.map((q) => q.typeKey),
        s.score,
        s.comboCount,
        s.backToBackCount,
        s.totalLinesCleared,
        s.totalPiecesPlaced,
        s.lastAction,
        s.lastKickOffset,
        s.lockResetsCount,
        round.stats,
      ]);
      for (let i = 0; i < text.length; i++) add(text.charCodeAt(i));
    }
    return h >>> 0;
  }

  // Check the lock digest before committing a recorded row to a checkpoint.
  playRecorded(action: Action, legacy = false): void {
    const [at, side, source, command] = action;
    this.time = at;
    if (this.apply(side, command, source, undefined, 0, legacy, action) === 'stale') {
      throw new Error('Replay diverged at input ' + (this.history.length + 1));
    }
  }

  export(): string {
    return this.encode(Math.round(this.time), this.actions, this.fingerprint());
  }

  private encode(
    duration: number,
    actions: readonly Action[] | ReturnType<typeof compact>,
    digest: number,
    count = this.history.length,
  ): string {
    const legacyInputs = Math.min(this.legacyCount, count);
    const old = legacyInputs > 0 && legacyInputs === count && Array.isArray(actions);
    return JSON.stringify({
      game: 'z-spin',
      version: old ? OLD_KICKS_VERSION : REPLAY_VERSION,
      mode: this.mode,
      seed: this.seed,
      legacyInputs: old || !legacyInputs ? undefined : legacyInputs,
      layout: this.layout,
      duelCap: this.duelCap === Infinity ? undefined : this.duelCap,
      duration,
      actions,
      digest,
    });
  }

  // Reuse the immutable blocks on a branch. Only the last interval needs packing.
  private file(
    count: number,
    duration: number,
    digest: number,
    plainLimit = MAX_REPLAY_BYTES,
    blocks = this.history.blocks(count),
  ): string {
    // Each block counts a comma after every row. The last row needs none.
    const header = this.encode(duration, [], digest, count);
    const size = blocks.reduce((sum, b) => sum + b.size, header.length - 1);
    if (count <= MAX_PLAIN_ACTIONS && size <= plainLimit) {
      // Reuse the exact v2/v3 header above. Only the empty row list changes.
      return header.replace('"actions":[]', () => '"actions":' + this.history.plain(count, blocks));
    }
    const raw = blocks.map((b) => b.raw).join('');
    return this.encode(
      duration,
      compact(count, raw, this.mode, duration, Math.min(this.legacyCount, count)),
      digest,
      count,
    );
  }

  // Recent runs can switch to compact rows sooner to fit local storage.
  // Their reader, full input limit and download fallback stay identical.
  recording(plainLimit = MAX_REPLAY_BYTES): { data: string; locks: number; partial?: boolean } {
    const count = this.history.length;
    if (count <= MAX_STRIDE) {
      const data = this.export();
      if (data.length <= MAX_REPLAY_BYTES) return { data, locks: this.lockCount };
    }
    const limit = Math.min(count, COMPACT_LIMIT);
    const blocks = this.history.blocks(limit);
    if (count > MAX_STRIDE && count === limit && fittingCount(blocks, MAX_REPLAY_BYTES) === count) {
      const data = this.file(count, Math.round(this.time), this.fingerprint(), plainLimit, blocks);
      if (data.length <= MAX_REPLAY_BYTES) return { data, locks: this.lockCount };
    }
    // Reserve a worst-case ASCII header before cutting the prefix. A
    // shorter duration, digest, checksum or input count can only save bytes.
    const header = this.encode(
      Number.MAX_SAFE_INTEGER,
      { count: limit, packed: '', checksum: 0xffffffff },
      0xffffffff,
      limit,
    );
    const cap = fittingCount(blocks, MAX_REPLAY_BYTES - header.length);
    let end = 0,
      locks = 0,
      waiting = false;
    for (const i of this.history.digestIndices(cap)) {
      if (this.mode === 'battle') {
        waiting = !waiting;
        if (waiting) continue;
      }
      locks++;
      end = i + 1;
    }
    if (end) {
      const [at, , , , digest] = this.history.at(end - 1);
      return { data: this.file(end, at, digest!), locks, partial: true };
    }
    // Even a first piece with no lock yet has a playable position.
    const { stride, checkpoints } = this.history;
    const index = Math.min(checkpoints.length, Math.floor(cap / stride));
    const head = index
      ? checkpoints[index - 1].state.checkpoint()
      : new Match(this.mode, this.seed, this.duelCap, this.layout);
    for (let i = index * stride; i < cap; i++)
      head.playRecorded(this.history.at(i), i < this.legacyCount);
    return {
      data: this.file(cap, head.time, head.fingerprint()),
      locks: head.lockCount,
      partial: true,
    };
  }
}

const MAX_PLAIN_ACTIONS = 1_000_000;

export class Replay {
  readonly locks: number[] = [];
  private finish: number | null = null;
  private completed = false;
  get ended(): boolean {
    return this.completed;
  }
  private clips: readonly Highlight[] = [];
  get highlights(): readonly Highlight[] {
    return this.clips;
  }
  get timeToBeat(): number | null {
    return this.finish;
  }

  private waiting = false;
  private constructor(
    readonly mode: Mode,
    readonly seed: number,
    readonly duration: number,
    private readonly history: InputHistory,
    readonly duelCap = Infinity,
    readonly layout?: Layout,
    private readonly legacyInputs = 0,
  ) {}

  // Only verified inputs carrying a digest reach this point. A Duel step
  // includes both seats. Live duel counts individual locks on either side.
  private index(command: Command, cursor: number): void {
    if (this.mode === 'battle') {
      this.waiting = !this.waiting;
      if (!this.waiting) this.locks.push(cursor);
    } else if (command === 'lock' || command === 'hard_drop') {
      // A practice overflow or blocked hold can end play without a lock.
      this.locks.push(cursor);
    }
  }

  get length(): number {
    return this.history.length;
  }

  // One more turn can start without reaching a lock, e.g. a blocked hold.
  get turnCount(): number {
    return this.locks.length + Number(this.length > (this.locks.at(-1) ?? 0));
  }

  inputAt(cursor: number): Readonly<Action> | undefined {
    return Number.isInteger(cursor) && cursor >= 0 ? this.history.at(cursor) : undefined;
  }

  // Compare controls and their results. Changing the input source or the
  // clock alone does not change where to rewind in single-player practice.
  firstDifferentPiece(other: Replay): number | null {
    let turn = 1;
    for (let i = 0; i < Math.min(this.length, other.length); i++) {
      if (!this.history.same(i, other.history)) return turn;
      if (this.locks[turn - 1] === i + 1) turn++;
    }
    return this.length === other.length ? null : turn;
  }

  // Share completed intervals. Continuing or undoing a piece on either
  // branch cannot change the other branch's cursor or open interval.
  static capture(match: Match): Replay {
    const history = recordings.get(match)!.snapshot();
    const film = new Replay(
      match.mode,
      match.seed,
      Math.round(match.time),
      history,
      match.duelCap,
      match.layout,
      match.legacyInputs,
    );
    for (const i of history.digestIndices()) film.index(history.commandAt(i), i + 1);
    film.markFinish(match);
    return film;
  }

  static read(data: string): Replay {
    const check = Replay.verify(data);
    let step = check.next();
    while (!step.done) step = check.next();
    return step.value;
  }

  // Files and stored runs use the same validation. Long imports can yield between
  // batches or stop if the player closes the dialog or selects another file.
  static *verify(data: string): Generator<void, Replay> {
    if (data.length > MAX_REPLAY_BYTES) throw new Error('Replay exceeds 32 MB');
    const file = JSON.parse(data);
    const old = file?.version === OLD_KICKS_VERSION;
    const packed = !old && !Array.isArray(file?.actions);
    const count = packed ? file?.actions?.count : file?.actions?.length;
    const legacyInputs = old ? count : (file?.legacyInputs ?? 0);
    if (
      file?.game !== 'z-spin' ||
      (!old && file.version !== REPLAY_VERSION) ||
      (file.legacyInputs !== undefined &&
        (old || !Number.isInteger(legacyInputs) || legacyInputs < 1 || legacyInputs > count)) ||
      typeof file.mode !== 'string' ||
      !Object.hasOwn(MODES, file.mode) ||
      !Number.isInteger(file.seed) ||
      file.seed < 0 ||
      file.seed > 4294967295 ||
      !Number.isSafeInteger(file.duration) ||
      file.duration < 0 ||
      (file.duelCap !== undefined && !Number.isInteger(file.duelCap)) ||
      (!packed && (!Array.isArray(file.actions) || file.actions.length > MAX_PLAIN_ACTIONS))
    ) {
      throw new Error('Unsupported replay or rules version');
    }
    yield;
    const end = new Match(file.mode, file.seed, file.duelCap, file.layout);
    // Index the private match as it grows. Compact inputs are decoded,
    // executed and checked one at a time. Only verified inputs enter the history.
    const stride = packed
      ? MAX_STRIDE
      : Math.min(MAX_STRIDE, Math.max(192, Math.ceil(file.actions.length / 96)));
    const history = new InputHistory(stride);
    const film = new Replay(
      file.mode,
      file.seed,
      file.duration,
      history,
      end.duelCap,
      end.layout,
      legacyInputs,
    );
    recordings.set(end, history);
    const inputs: Iterable<Action> = packed
      ? unpack(file.actions, file.mode, file.duration, legacyInputs)
      : file.actions;
    let time = 0;
    for (const action of inputs) {
      if (
        !packed &&
        (!Array.isArray(action) ||
          (action.length !== 4 && action.length !== 5) ||
          !Number.isSafeInteger(action[0]) ||
          action[0] < time ||
          action[0] > file.duration ||
          (action[1] !== 0 && action[1] !== 1) ||
          !['player', 'engine', 'clock'].includes(action[2]) ||
          typeof action[3] !== 'string')
      )
        throw new Error('Invalid replay input');
      time = action[0];
      end.playRecorded(action, film.length < legacyInputs);
      if (action[4] !== undefined) film.index(action[3], film.length);
      if (film.length % stride === 0) yield;
    }
    end.time = file.duration;
    if (end.fingerprint() !== file.digest || end.seed !== file.seed)
      throw new Error('Replay diverged at finish');
    film.markFinish(end);
    return film;
  }

  private markFinish(end: Match): void {
    this.completed = end.ended;
    this.clips = end.highlights;
    // Only the actual winning drop counts. The recording can include idle
    // time after that input, or end before the goal was reached.
    const time = this.inputAt(this.length - 1)?.[0];
    if (timed(this.mode) && end.rounds[0].status === 'cleared' && time) this.finish = time;
  }

  positionAt(time: number): number {
    let lo = 0,
      hi = this.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.history.timeAt(mid) <= time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  seek(index: number, clock?: number): Match {
    if (!Number.isInteger(index) || index < 0 || index > this.length)
      throw new RangeError('Invalid replay cursor');
    const { stride, checkpoints } = this.history;
    const block = Math.min(checkpoints.length, Math.floor(index / stride));
    const match = block
      ? checkpoints[block - 1].state.checkpoint()
      : new Match(this.mode, this.seed, this.duelCap, this.layout);
    recordings.set(match, this.history.snapshot(block * stride));
    this.advance(match, index, clock);
    return match;
  }

  // A timed replay can reach the last input before play actually stopped.
  advance(
    match: Match,
    index: number,
    clock = index === this.length ? this.duration : undefined,
  ): void {
    if (
      match.mode !== this.mode ||
      match.seed !== this.seed ||
      match.duelCap !== this.duelCap ||
      !Number.isInteger(index) ||
      (this.layout && JSON.stringify(match.layout) !== JSON.stringify(this.layout)) ||
      index < match.actions.length ||
      index > this.length
    )
      throw new RangeError('Invalid replay cursor');
    for (let i = match.actions.length; i < index; i++)
      match.playRecorded(this.history.at(i), i < this.legacyInputs);
    if (clock !== undefined) match.time = clock;
  }
}
