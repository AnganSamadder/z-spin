import type { LockEvent } from './Physics';

export const FINISHES = {
  perfect: 'All clear',
  spin3: 'T-spin triple',
  spin2: 'T-spin double',
  spin1: 'T-spin single',
  quad: 'Quad',
  twist: 'Twist clear',
} as const;
export type Finish = keyof typeof FINISHES;

export function isFinish(task: unknown): task is Finish {
  return typeof task === 'string' && Object.hasOwn(FINISHES, task);
}

export function goals(lines: number, spin: boolean, perfect: boolean, twist = false): Finish[] {
  const result: Finish[] = [];
  if (perfect) result.push('perfect');
  if (lines === 4) result.push('quad');
  if (spin && lines > 0 && lines < 4)
    result.push(lines === 3 ? 'spin3' : lines === 2 ? 'spin2' : 'spin1');
  if (twist && lines > 0) result.push('twist');
  return result;
}

export function achieved(lock: LockEvent): Finish[] {
  return goals(lock.clearedRows.length, lock.spin, lock.perfectClear, lock.twist);
}
