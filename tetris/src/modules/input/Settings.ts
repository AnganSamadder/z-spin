import type { Mode } from '../logic/Pressure';
import { PROFILES, type EngineProfile, type Profile, type Quality } from '../wasm/Planner';

export const BINDINGS = {
  moveLeft: ['ArrowLeft', 'KeyA'],
  moveRight: ['ArrowRight', 'KeyD'],
  rotateCW: ['KeyX', 'Quote'],
  rotateCCW: ['KeyZ', 'Semicolon'],
  softDrop: ['ArrowDown', 'KeyS'],
  hardDrop: ['ArrowUp', 'KeyW'],
  holdPiece: ['KeyC', 'Space'],
  rotate180: ['ShiftLeft', 'Enter'],
  resetGame: ['KeyR', '-'],
  pause: ['KeyP', '-'],
  toggle: ['KeyB', '-'],
  hint: ['KeyH', '-'],
  step: ['KeyN', '-'],
};
export type ActionName = keyof typeof BINDINGS;
export const ACTIONS = Object.keys(BINDINGS) as ActionName[];
export const LABELS: Record<ActionName, string> = {
  moveLeft: 'Move left',
  moveRight: 'Move right',
  rotateCW: 'Clockwise',
  rotateCCW: 'Counterclockwise',
  softDrop: 'Soft drop',
  hardDrop: 'Hard drop',
  holdPiece: 'Hold',
  rotate180: 'Half turn',
  resetGame: 'Retry seed',
  pause: 'Pause',
  toggle: 'Toggle engine',
  hint: 'Show hint',
  step: 'One move',
};

const defaults = {
  ghostPieceEnabled: true,
  gravityValue: 500,
  arr: 0,
  das: 90,
  dcd: 0,
  sdf: 0,
  nextQueueSize: 5,
  masterVolume: 0.7,
  sfxVolume: 0.8,
  musicVolume: 0.18,
  muted: false,
  music: false,
  patterns: false,
  practice: false,
  effects: true,
  sprint: false,
  profile: 'Survival' as Profile,
  opponent: 'Tempo' as Profile,
  quality: 'strong' as Quality,
  pps: 4,
  opponentPps: 2,
  keybinds: BINDINGS,
};
export type Preferences = typeof defaults;
// Choosing Sprint preserves the player's selection outside 40 lines.
export function playStyle(p: Preferences, mode: Mode): EngineProfile {
  if (mode === 'clear') return 'Perfect';
  if (mode === 'triple') return 'Spin';
  if (mode === 'rescue') return 'Survival';
  return mode === 'sprint' && p.sprint ? 'Sprint' : p.profile;
}

const STORAGE = 'zspin.settings.v2';

export function preferences(raw: unknown = {}): Preferences {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const settings = structuredClone(defaults);
  for (const key of [
    'ghostPieceEnabled',
    'muted',
    'music',
    'patterns',
    'effects',
    'practice',
    'sprint',
  ] as const) {
    if (typeof data[key] === 'boolean') settings[key] = data[key];
  }
  const number = (key: keyof Preferences, low: number, high: number, integer = true) => {
    const v = data[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) return Number(defaults[key]);
    return Math.min(high, Math.max(low, integer ? Math.round(v) : v));
  };
  settings.gravityValue = number('gravityValue', 0, 3000);
  settings.arr = number('arr', 0, 200);
  settings.das = number('das', 0, 400);
  settings.dcd = number('dcd', 0, 200);
  settings.sdf = number('sdf', 0, 80);
  settings.nextQueueSize = number('nextQueueSize', 0, 5);
  settings.pps = number('pps', 1, 30);
  settings.opponentPps = number('opponentPps', 1, 30);
  for (const key of ['masterVolume', 'sfxVolume', 'musicVolume'] as const)
    settings[key] = number(key, 0, 1, false);
  for (const key of ['profile', 'opponent'] as const) {
    const name = data[key] ?? (key === 'profile' ? data.aiStrategy : null);
    if (typeof name === 'string' && Object.hasOwn(PROFILES, name)) settings[key] = name as Profile;
  }
  if (data.quality === 'quick' || data.quality === 'strong' || data.quality === 'max')
    settings.quality = data.quality;
  const keys = data.keybinds as Partial<typeof BINDINGS> | undefined;
  if (keys && typeof keys === 'object') {
    const draft = structuredClone(BINDINGS);
    const used = new Set<string>();
    for (const action of ACTIONS) {
      const list = keys[action];
      if (
        Array.isArray(list) &&
        list.length === 2 &&
        list.some((k) => k !== '-') &&
        list.every(validCode)
      ) {
        draft[action] = [...list];
      }
      for (const code of draft[action]) {
        if (code === '-') continue;
        if (used.has(code)) return settings;
        used.add(code);
      }
    }
    settings.keybinds = draft;
  }
  return settings;
}

function validCode(key: string): boolean {
  return (
    typeof key === 'string' &&
    (key === '-' ||
      /^(Key[A-Z]|Digit[0-9]|Numpad[A-Za-z0-9]+|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right)|Enter|Quote|Semicolon|Bracket(Left|Right)|Backquote|Minus|Equal|Backslash|Comma|Period|Slash|Home|End|PageUp|PageDown|Insert|CapsLock)$/.test(
        key,
      ))
  );
}

export function rebind(
  p: Preferences,
  action: ActionName,
  index: number,
  code: string,
): string | null {
  if (!validCode(code)) return 'Choose a letter, arrow, number or punctuation key.';
  const list = p.keybinds[action];
  if (code === list[index]) return null;
  if (code === '-' && list[1 - index] === '-') return 'Keep at least one binding.';
  const conflict = ACTIONS.find((a) => p.keybinds[a].includes(code));
  if (conflict && code !== '-') return 'Already used for ' + LABELS[conflict].toLowerCase() + '.';
  list[index] = code;
  return null;
}

export function formatKey(key: string): string {
  const labels: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ShiftLeft: 'L Shift',
    ShiftRight: 'R Shift',
    Quote: "'",
    Semicolon: ';',
    BracketLeft: '[',
    BracketRight: ']',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
    Minus: '−',
    Equal: '=',
    Backslash: '\\',
    '-': '—',
  };
  return labels[key] ?? key.replace(/^(Key|Digit)/, '');
}

function read(storage?: Pick<Storage, 'getItem'>): Preferences {
  const raw = (storage ?? localStorage).getItem(STORAGE);
  try {
    return preferences(JSON.parse(raw ?? '{}'));
  } catch {
    return preferences();
  }
}

export function load(storage?: Pick<Storage, 'getItem'>): Preferences {
  try {
    return read(storage);
  } catch {
    return preferences();
  }
}

// A failed read can fall back to defaults for play. Never write those
// defaults over settings we could not retrieve. Keep the edit for retry.
export function saveChanges(
  changes: Partial<Preferences>,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): boolean {
  try {
    return save({ ...read(storage), ...changes }, storage);
  } catch {
    return false;
  }
}

export function save(p: Preferences, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? localStorage).setItem(STORAGE, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
