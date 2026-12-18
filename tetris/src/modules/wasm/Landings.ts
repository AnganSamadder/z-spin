import {
  BOARD_WIDTH_BLOCKS as W,
  LOGICAL_BOARD_HEIGHT_BLOCKS as H,
  TETROMINOES,
} from '../../constants';
import { Match, type Replay } from '../logic/Match';
import { survivalMode } from '../logic/Pressure';
import type { Status } from '../logic/Round';
import type { Kind } from '../state/GameState';
import { occupancy } from './Protocol';
import { observe } from './Planner';
import { fromPosition } from '../logic/Layout';
import { cells, route, type BotCommand } from './Route';

export function canCompareDrops(film: Replay) {
  return (
    film.turnCount > 0 && (survivalMode(film.mode) || film.mode === 'rescue' || !!film.layout?.wave)
  );
}

export interface Drop {
  type: Kind;
  hold: boolean;
  commands: BotCommand[];
  cells: number[];
  rest: number[];
  afterRows: Uint16Array;
  afterGray: Uint16Array;
  recorded: boolean;
  safe: boolean;
  room: number;
  lines: number;
  status: Status;
  rise: number;
}

export interface DropStudy {
  turn: number;
  cursor: number;
  rows: Uint16Array;
  garbage: Uint16Array;
  rise: number;
  safe: number;
  options: Drop[];
  start: (drop?: Drop) => Match;
}

function perform(match: Match, commands: BotCommand[], target: number[]) {
  for (const [i, command] of commands.entries()) {
    if (match.act(0, command, 'engine') !== (i === commands.length - 1 ? 'locked' : 'moved')) {
      throw Error('The landing route changed.');
    }
  }
  const g = match.rounds[0],
    event = g.last;
  if (!event || event.lock.cells.some(({ x, y }, i) => target[i] !== y * W + x)) {
    throw Error('The landing changed.');
  }
  return event;
}

// Review only. Use the real future wave and next spawn, including an empty
// hold. Group by occupied squares and hold choice. Rotation and points can
// depend on the route, while surviving the rise in these modes cannot.
export function* compareDrops(film: Replay, turn: number): Generator<void, DropStudy> {
  if (!canCompareDrops(film) || !Number.isInteger(turn) || turn < 1 || turn > film.turnCount) {
    throw new RangeError('Pick a piece in a Survival or rescue replay.');
  }
  const cursor = film.locks[turn - 2] ?? 0;
  const original = film.seek(cursor),
    { state: s, physics } = original.rounds[0];
  const end = film.locks[turn - 1];
  const actual = end ? film.seek(end).rounds[0].last : null;
  let held = false;
  if (end) {
    for (let i = cursor; i < end; i++) {
      if (film.inputAt(i)?.[3] === 'hold') {
        held = true;
        break;
      }
      if ((i - cursor) % 1024 === 1023) yield;
    }
  }
  // Lock-out can happen before a wave, even for every landing. Inspect
  // the schedule on a copy so no candidate consumes another one's wave.
  const wave = original.checkpoint().rounds[0].pressure.arrive(turn);
  const notes = placements(original);
  const types = [
    s.currentTetromino?.typeKey,
    (s.heldTetromino ?? s.nextTetrominoQueue[0])?.typeKey,
  ];
  for (const hold of [false, true]) {
    const type = types[Number(hold)];
    if (!type || (hold && !s.canHold)) continue;
    const seen = new Set<string>();
    const { pivot, shapes } = TETROMINOES[type];
    for (const [rotation, shape] of shapes.entries()) {
      // A pivot can sit outside the well. Bound the occupied cells instead.
      for (let x = pivot.c - shape[0].length + 1; x < W + pivot.c; x++) {
        for (let y = H - 1 + pivot.r; y >= 0; y--) {
          if (
            physics.checkCollision(x, y, shape, type) ||
            !physics.checkCollision(x, y + 1, shape, type)
          )
            continue;
          const ids = cells(type, x, y, rotation);
          const key = ids.join('.');
          if (!ids.length || seen.has(key)) continue;
          seen.add(key);
          yield;
          const commands = route(s, { type, x, y, rotation, hold, spin: false });
          if (!commands) continue;
          notes.add({
            type,
            hold,
            commands,
            cells: ids,
            recorded:
              held === hold &&
              actual?.index === turn &&
              actual.lock.cells.every(({ x, y }, i) => x + y * W === ids[i]),
          });
        }
      }
    }
  }
  return notes.finish(turn, cursor, wave, () => film.seek(cursor));
}

// Reuse the legal routes because the field is identical until the lock.
// A simulated wave is a new one-piece Board lab exercise. The game starts
// a fresh gap stream and never splices those rows into the saved game.
export function testWave(source: DropStudy, rows: number): DropStudy {
  if (!Number.isInteger(rows) || rows < 1 || rows > 7)
    throw new RangeError('Choose a test wave of one to seven rows.');
  const original = source.start();
  const view = observe(original.rounds[0], 5);
  const setup = fromPosition({ ...view, dig: false, warning: { in: 1, rows } });
  const start = () => new Match('lab', original.seed, Infinity, setup);
  const notes = placements(start());
  for (const item of source.options) notes.add(item);
  return notes.finish(source.turn, source.cursor, rows, start);
}

function placements(original: Match) {
  const s = original.rounds[0].state;
  const options: Drop[] = [];
  const digests = new Map<Drop, number>();
  const before = occupancy(s.board);
  function add({
    type,
    hold,
    cells: ids,
    commands,
    recorded,
  }: Pick<Drop, 'type' | 'hold' | 'cells' | 'commands' | 'recorded'>) {
    const match = original.checkpoint(),
      g = match.rounds[0];
    const { status, lock, rise } = perform(match, commands, ids);
    const cleared = lock.clearedRows;
    const rest = lock.cells
      .filter(({ y }) => !cleared.includes(y))
      .map(({ x, y }) => x + W * (y + cleared.filter((row) => row > y).length - rise))
      .filter((id) => id >= 0);
    const drop = {
      type,
      hold,
      commands: commands.slice(),
      cells: ids.slice(),
      rest,
      rise,
      status,
      room: g.headroom,
      recorded,
      safe: status === 'playing' || status === 'cleared',
      lines: cleared.length,
      afterRows: occupancy(g.state.board),
      afterGray: g.state.garbage.slice(),
    };
    options.push(drop);
    digests.set(drop, match.fingerprint());
  }
  function finish(turn: number, cursor: number, wave: number, replay: () => Match): DropStudy {
    options.sort(
      (a, b) =>
        Number(b.recorded) - Number(a.recorded) ||
        Number(b.safe) - Number(a.safe) ||
        b.room - a.room ||
        a.commands.length - b.commands.length ||
        a.cells[0] - b.cells[0],
    );
    return {
      turn,
      cursor,
      options,
      rows: before,
      garbage: s.garbage.slice(),
      safe: options.filter((d) => d.safe).length,
      rise: wave,
      start(drop) {
        const branch = replay();
        if (drop) {
          if (!digests.has(drop)) throw Error('Unknown landing.');
          perform(branch, drop.commands, drop.cells);
          if (branch.fingerprint() !== digests.get(drop))
            throw Error('The landing result changed.');
        }
        return branch;
      },
    };
  }
  return { add, finish };
}
