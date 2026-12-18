import type { Replay } from '../logic/Match';
import { survivalMode } from '../logic/Pressure';
import { observe, occupancy } from './Planner';
import type { Kind } from '../state/GameState';
import { possibleSpawns } from './Escape';
import type { Observation, Target } from './Protocol';
import { cells } from './Route';

// The active piece counts as draw zero. Only the first use of an empty
// hold consumes an extra draw, even if the guide swaps on every turn.
export function forecast(
  input: Pick<Observation, 'queue' | 'bag' | 'held' | 'warning'>,
  path: Pick<Target, 'hold'>[],
) {
  const extra = input.held < 0 && path.some((step) => step.hold);
  return {
    kinds: possibleSpawns(input, path.length + Number(extra)),
    rise: input.warning?.in === path.length ? input.warning.rows : 0,
  };
}

// Occupied rows after clearing, before the hypothetical rise. Overflow ends
// a round before spawn, so a piece has no collisions to mark in that case.
export function testRise(rows: Uint16Array, kind: Kind, rise: number) {
  const initial = cells(kind, 4, kind === 'O' ? 19 : 20, 0);
  const overflow = rows.subarray(20, 20 + rise).some(Boolean);
  const blocked = overflow
    ? []
    : initial.filter((id) => {
        const y = Math.floor(id / 10);
        return y >= 20 && rows[y + rise] & (1 << id % 10);
      });
  return { cells: initial, blocked, overflow, fits: !overflow && !blocked.length };
}

// A recording may include a hold, a timed lock or historical kicks. Start
// at the input immediately before the lock, after all of those choices.
// The replay's own referee moves the gray masks and checks the fingerprint.
export function recordedSpawn(film: Replay, turn: number) {
  const cursor = film.locks[turn - 1];
  if (!cursor || !survivalMode(film.mode)) return;
  const match = film.seek(cursor - 1);
  const game = match.rounds[0];
  const kinds = possibleSpawns(observe(game, 0), 1);
  const waiting = game.state.nextTetrominoQueue[0];
  film.advance(match, cursor);
  const event = game.last;
  if (!event || event.index !== turn || event.status === 'hidden') return;

  // Lifted cells can sit above the visible ceiling. Shift those back too.
  // Nothing from the newly introduced garbage belongs in this diagram.
  const { rise, status } = event;
  const restore = (field: Uint16Array) => {
    const before = new Uint16Array(field.length);
    before.set(field.subarray(0, field.length - rise), rise);
    return before;
  };
  return {
    rows: restore(occupancy(game.state.board)),
    garbage: restore(game.state.garbage),
    kinds,
    rise,
    status,
    actual: status === 'overflow' ? undefined : waiting.typeKey,
  };
}
