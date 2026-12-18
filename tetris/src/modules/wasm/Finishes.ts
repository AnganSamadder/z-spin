import { goals, type Finish } from '../logic/Finish';
import { FAST, readTarget, requestArgs, type Observation, type Target } from './Protocol';

export interface WasmFinishes {
  finishes(
    rows: Uint16Array,
    garbage: Uint16Array,
    queue: Uint8Array,
    args: Int32Array,
  ): Int32Array;
}

export interface Choice {
  target: Target;
  goals: Finish[];
}

// This is a static, single-lock exercise. A candidate still needs to pass
// the regular host route proof before showing it or committing a move.
export function scanFinishes(wasm: WasmFinishes, input: Observation) {
  const out = wasm.finishes(
    input.rows,
    input.garbage,
    input.queue,
    requestArgs(input, 'Survival', FAST),
  );
  const error = new Error('Invalid finish response');
  if (
    (out[0] !== 1 && out[0] !== 2) ||
    out[1] < 0 ||
    out.length > 2 + 8 * (out[0] === 2 ? 6 : 5) ||
    (out.length - 2) % 8 ||
    out[1] < (out.length - 2) / 8
  ) {
    throw error;
  }
  const found = new Set<Finish>();
  const choices: Choice[] = [];
  for (let i = 2; i < out.length; i += 8) {
    const target = readTarget(out, i);
    const { type, spin, lines } = target;
    const flags = out[i + 7];
    const twist = (flags & 2) !== 0;
    const results = goals(lines, spin, (flags & 1) !== 0, twist);
    if (
      flags < 0 ||
      flags > (out[0] === 2 ? 3 : 1) ||
      (twist && (type === 'O' || type === 'T')) ||
      !lines ||
      (spin && (type !== 'T' || lines === 4)) ||
      (lines === 4 && type !== 'I') ||
      results.every((r) => found.has(r))
    )
      throw error;
    for (const goal of results) found.add(goal);
    choices.push({ target: twist ? { ...target, twist: true } : target, goals: results });
  }
  return { expanded: out[1], choices };
}
