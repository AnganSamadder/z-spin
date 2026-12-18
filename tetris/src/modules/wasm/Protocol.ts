import { TETROMINO_KEYS } from '../../constants';
import { duel, survivalMode, type Mode, type Warning } from '../logic/Pressure';
import type { Landing } from './Route';
import type { Finish } from '../logic/Finish';

export const PROFILES = {
  Survival: 'Survival',
  Right: '9–0 stack',
  Center: '6–3 stack',
  Spin: 'Spin',
  Twist: 'Twist',
  Tempo: 'Versus',
  Finesse: 'Finesse',
  Perfect: 'All clear',
  Combo: 'Combo',
  Balanced: 'Classic balanced',
  Aggressive: 'Classic aggressive',
  Defensive: 'Classic defensive',
  NineZero: 'Classic 9–0',
  Cheese: 'Classic cheese',
};
export type Profile = keyof typeof PROFILES;
// Sprint has its own goal and appears only in 40 lines.
export type EngineProfile = Profile | 'Sprint';
export type Policy = EngineProfile | 'NineZeroRecovery';
export type Quality = 'quick' | 'strong' | 'max';
const IDS: Record<Policy, number> = {
  Survival: 0,
  Right: 1,
  Center: 2,
  Spin: 3,
  Tempo: 4,
  Finesse: 5,
  Perfect: 6,
  Sprint: 8,
  Combo: 9,
  Twist: 19,
  Balanced: 10,
  Aggressive: 11,
  Defensive: 12,
  NineZero: 13,
  NineZeroRecovery: 14,
  Cheese: 15,
};

export type Search = {
  width: number;
  depth: number;
  forecast: boolean;
  exact: boolean;
  reuse?: boolean;
  continuations?: boolean;
  adaptive?: boolean;
  shortForecast?: boolean;
  priceTucks?: boolean;
  widenTucks?: boolean;
  showLine?: boolean;
  carryCosts?: boolean;
  blindRisk?: boolean;
  climb?: boolean;
};

export const SHORT_SURVIVAL = 16;
const LATE_CLIMB = 17;
const TUCK_SURVIVAL = 18;
const FITTED_SURVIVAL = 21;
const WIDE_TUCKS = 23;
export const FAST: Search = { width: 6, depth: 3, forecast: false, exact: false };
export function strength(
  profile: Policy,
  quality: Quality,
  mode?: Mode,
  requested: Policy = profile,
  previews?: number,
): Search {
  if (profile === 'Sprint')
    return { ...strength('Finesse', quality, mode, requested, previews), depth: 6, forecast: true };
  if (profile === 'Finesse') return strength('Survival', quality, mode, requested, previews);
  if (profile === 'Perfect') {
    const search = strength('Survival', quality, mode, requested, previews);
    return { ...search, depth: 6, forecast: search.forecast || !mode || mode === 'zen' };
  }
  if (IDS[profile] >= 10 && IDS[profile] <= 15)
    return { width: 4, depth: 1, forecast: false, exact: true };
  if (quality === 'quick') {
    const direct =
      profile === 'Survival' && requested === 'Survival' && !!mode && survivalMode(mode);
    if (!direct || previews === undefined)
      return { width: 12, depth: 5, forecast: false, exact: true };
    // With the full queue, search through the six known pieces when hold
    // is filled. Otherwise compare one possible draw beyond the visible
    // pieces. Narrow the three-preview beam to cover the cost of that draw.
    return {
      width: previews === 3 ? 11 : 12,
      depth: previews === 5 ? 6 : 5,
      forecast: previews < 5,
      exact: true,
      ...(previews >= 2 && { priceTucks: true }),
    };
  }
  const wide = profile === 'Tempo' || profile === 'Survival';
  const survival = profile === 'Survival' && !!mode && (survivalMode(mode) || mode === 'lab');
  const versus = profile === 'Tempo' && (!mode || duel(mode));
  const digging =
    profile === 'Survival' && requested === 'Survival' && (mode === 'deep' || mode === 'dig');
  const blind = survival && mode === 'blind' && requested === 'Survival';
  // Full-preview Max spends some of the beam budget on comparing risky fields.
  const wideBlind = blind && quality === 'max' && previews === 5;
  const maxWidth = wideBlind
    ? 64
    : survival && (mode === 'torrent' || mode === 'climb' || mode === 'burst')
      ? 112
      : wide
        ? 80
        : 48;
  return {
    width: quality === 'max' ? maxWidth : profile === 'Tempo' ? 48 : 24,
    depth: 6,
    forecast: profile === 'Survival' || versus || (profile === 'Twist' && previews === 0),
    continuations: survival || versus || digging,
    adaptive: survival && mode !== 'pulse' && mode !== 'surge',
    ...(survival &&
      mode === 'climb' &&
      requested === 'Survival' &&
      quality === 'strong' &&
      previews === 5 && { climb: true }),
    ...(survival &&
      requested === 'Survival' &&
      previews === 5 &&
      (mode === 'blind' || (mode === 'torrent' && quality === 'strong')) && { carryCosts: true }),
    ...(survival &&
      mode === 'torrent' &&
      requested === 'Survival' &&
      quality === 'strong' &&
      (previews === 3 || previews === 4) && { widenTucks: true }),
    ...((wideBlind ||
      (blind && quality === 'strong' && (previews === 3 || previews === 4 || previews === 5))) && {
      blindRisk: true,
    }),
    // Recovery in another profile still uses its original Survival search.
    ...(survival &&
      requested === 'Survival' &&
      (mode === 'torrent' || mode === 'burst' || mode === 'blind' || mode === 'climb') &&
      (previews === undefined || previews >= 2) && { priceTucks: true }),
    ...(survival &&
      requested === 'Survival' &&
      (mode === 'burst' || mode === 'blind') &&
      (previews === undefined || previews <= 1) && { shortForecast: true }),
    exact: true,
  };
}

export type Observation = {
  rows: Uint16Array;
  garbage: Uint16Array;
  queue: Uint8Array;
  x: number;
  y: number;
  rotation: number;
  held: number;
  canHold: boolean;
  rotated: boolean;
  bag: number;
  combo: number;
  b2b: boolean;
  incoming: number;
  settleAt?: number; // Match time at the planned lock, in milliseconds.
  deliveries?: number[]; // Newly cancelable sizes on the five following locks.
  lines: number;
  warning: Warning | null;
  quietLocks?: number; // Locks since the last observed Blind rise, or since the start.
  goal?: number; // Placements left in Clear lab.
  finish?: Finish; // A single-lock objective in Board lab.
  dig?: true; // Removing the last gray row ends a timed dig before spawn.
  escape?: true; // A successful spawn after the single wave ends the drill.
};

export function occupancy(board: (number | null)[][]): Uint16Array {
  return Uint16Array.from(board, (row) =>
    row.reduce<number>((mask, cell, x) => (cell === null ? mask : mask | (1 << x)), 0),
  );
}

// An external player can request a T-spin even when no row will clear.
export type Target = Landing & { lines: number; requireSpin?: boolean };

export function readTarget(out: Int32Array, i: number): Target {
  const type = TETROMINO_KEYS[out[i]];
  const rotation = out[i + 3];
  const lines = out[i + 6];
  if (
    !type ||
    rotation < 0 ||
    rotation > 3 ||
    lines < 0 ||
    lines > 4 ||
    ![0, 1].includes(out[i + 4]) ||
    ![0, 1].includes(out[i + 5])
  )
    throw new Error('Invalid landing response');
  return {
    type,
    x: out[i + 1],
    y: out[i + 2],
    rotation,
    hold: !!out[i + 4],
    spin: !!out[i + 5],
    lines,
  };
}

export function requestArgs(s: Observation, profile: Policy, options: Search): Int32Array {
  // A pressure probe can reuse a Dig board with an incoming packet.
  // Only a static field can finish by removing its last gray row.
  const digging = s.dig && profile === 'Survival' && !s.incoming && !s.warning && !s.deliveries;
  const short =
    profile === 'Survival' &&
    options.shortForecast === true &&
    options.forecast &&
    options.continuations &&
    s.queue.length <= 2 &&
    !s.deliveries &&
    !s.incoming &&
    !s.dig;
  // The actual public queue decides when the caller did not specify a cap.
  const tucks =
    profile === 'Survival' &&
    options.priceTucks &&
    s.queue.length >= 3 &&
    !s.deliveries &&
    !s.incoming &&
    !s.dig;
  // Four rows every eight pieces marks the start of level three.
  const climb =
    tucks &&
    options.climb &&
    options.forecast &&
    options.exact &&
    options.continuations &&
    options.adaptive &&
    s.queue.length === 6 &&
    s.warning &&
    s.warning.in <= 8 &&
    s.warning.rows >= 4;
  const fitted =
    tucks &&
    options.carryCosts &&
    options.forecast &&
    options.exact &&
    options.continuations &&
    options.adaptive &&
    s.queue.length === 6;
  const wide =
    tucks &&
    options.widenTucks &&
    options.forecast &&
    options.exact &&
    options.continuations &&
    options.adaptive &&
    s.warning &&
    (s.queue.length === 4 || s.queue.length === 5);
  const policy = digging
    ? 7
    : short
      ? SHORT_SURVIVAL
      : climb
        ? LATE_CLIMB
        : fitted
          ? FITTED_SURVIVAL
          : wide
            ? WIDE_TUCKS
            : tucks
              ? TUCK_SURVIVAL
              : IDS[profile];
  const sprint = profile === 'Sprint';
  if (
    sprint &&
    (s.deliveries ||
      s.dig ||
      s.goal !== undefined ||
      s.incoming ||
      s.warning ||
      s.garbage.some(Boolean) ||
      !Number.isInteger(s.lines) ||
      s.lines < 0 ||
      s.lines >= 40)
  ) {
    throw new Error('Invalid Sprint observation');
  }
  const partialRisk =
    policy === TUCK_SURVIVAL &&
    options.blindRisk &&
    options.forecast &&
    options.exact &&
    options.continuations &&
    options.adaptive &&
    (s.queue.length === 4 || s.queue.length === 5);
  const age = partialRisk || (fitted && options.blindRisk) ? s.quietLocks : undefined;
  if (age !== undefined && (s.warning || !Number.isInteger(age) || age < 0 || age >= 15)) {
    throw new Error('Invalid Blind observation');
  }
  return Int32Array.of(
    age !== undefined ? 7 : sprint ? 6 : s.deliveries ? 5 : 4,
    s.x,
    s.y,
    s.rotation,
    s.held,
    +s.canHold,
    +s.rotated,
    s.bag,
    s.combo,
    +s.b2b,
    s.incoming,
    s.warning?.in ?? 0,
    s.warning?.rows ?? 0,
    policy,
    options.width,
    options.depth,
    +options.forecast,
    +options.exact,
    +(options.reuse !== false),
    +(options.continuations === true),
    +(options.adaptive === true),
    ...(age !== undefined ? [age] : sprint ? [s.lines] : (s.deliveries ?? [])),
  );
}
