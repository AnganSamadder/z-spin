import type { GameState } from '../state/GameState';
import type { LockEvent } from './Physics';
import type { Command, Source } from './Round';

// Each depth is measured from the floor of the player's stack. A column
// covered anywhere above that floor cannot accept a vertical I directly.
export function well(s: GameState, column: 6 | 9) {
  let depth = 0;
  let occupied = false;
  let contiguous = true;
  for (let y = 39; y >= 20; y--) {
    if (s.garbage[y]) continue;
    const row = s.board[y];
    if (row[column] !== null) return { status: 'covered' as const, depth: 0 };
    let filled = 0;
    for (const cell of row) filled += Number(cell !== null);
    occupied ||= filled > 0;
    if (contiguous && filled === 9) depth++;
    else contiguous = false;
  }
  return { status: occupied ? ('open' as const) : ('empty' as const), depth };
}

const stack = () => ({ open: 0, streak: 0, longest: 0, ready: 0, quads: 0 });

export function newTechnique() {
  return {
    right: stack(),
    center: stack(),
    tees: 0,
    spins: [0, 0, 0],
    twists: { total: 0, multi: 0, triples: 0, byPiece: { Z: 0, S: 0, J: 0, L: 0, I: 0 } },
    inputs: { total: 0, short: 0, long: 0, descents: 0, count: 0, lowered: false },
  };
}
export type Technique = ReturnType<typeof newTechnique>;

// Count accepted commands, including repeated movements and the final
// hard drop. Compare complete turns only, even mid-piece in a replay.
export function recordInput({ inputs }: Technique, command: Command, source: Source): void {
  if (source !== 'clock' && command !== 'cheese') {
    inputs.count++;
    if (command === 'soft_drop' || command === 'soft_step' || command === 'move_down')
      inputs.lowered = true;
  }
  if (command !== 'lock' && command !== 'hard_drop') return;
  inputs.total += inputs.count;
  if (inputs.count <= 2) inputs.short++;
  if (inputs.count >= 4) inputs.long++;
  if (inputs.lowered) inputs.descents++;
  inputs.count = 0;
  inputs.lowered = false;
}

function track(
  record: ReturnType<typeof stack>,
  s: GameState,
  lock: LockEvent,
  column: 6 | 9,
): void {
  const slot = well(s, column);
  if (slot.status === 'open') {
    record.open++;
    record.streak++;
    record.longest = Math.max(record.longest, record.streak);
    if (slot.depth >= 4) record.ready++;
  } else record.streak = 0;
  if (lock.clearedRows.length === 4 && lock.cells.every((cell) => cell.x === column))
    record.quads++;
}

// Derived from the same pre-rise field on a live turn and in a replay.
// The selected engine style never grants credit for a different move.
export function recordTechnique(record: Technique, s: GameState, lock: LockEvent): void {
  if (lock.typeKey === 'T') record.tees++;
  if (lock.spin) record.spins[lock.clearedRows.length - 1]++;
  if (lock.twist && lock.typeKey !== 'O' && lock.typeKey !== 'T') {
    const { twists } = record;
    twists.total++;
    twists.byPiece[lock.typeKey]++;
    if (lock.clearedRows.length >= 2) twists.multi++;
    if (lock.clearedRows.length === 3) twists.triples++;
  }
  track(record.right, s, lock, 9);
  track(record.center, s, lock, 6);
}
