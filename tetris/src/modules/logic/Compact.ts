import type { Action, Match, Side } from './Match';
import type { Mode } from './Pressure';

// Version 3 compact controls. Keep these ids stable.
const commands = [
  'move_left',
  'move_right',
  'move_to_left',
  'move_to_right',
  'rotate',
  'rotate_ccw',
  'rotate_180',
  'soft_drop',
  'move_down',
  'hold',
  'hard_drop',
  'lock',
  'gravity',
  'soft_step',
  'cheese',
] as const;
const sources = ['player', 'engine', 'clock'] as const;
// Bound the expanded history even when each input needs only two bytes.
export const COMPACT_LIMIT = 4_000_000;
export const MAX_STRIDE = 1024;

// Encode at most one checkpoint interval. Each input is a control byte,
// a millisecond delta (unsigned LEB128) and an optional little-endian digest.
export function pack(
  rows: readonly Action[],
  start: number,
  end: number,
  previous = rows[start - 1]?.[0] ?? 0,
) {
  const bytes: number[] = [];
  let size = 0;
  // A full interval is at most 1024 * 13 bytes. Keep random access to
  // the variable-width controls and exact, safe-integer timestamps.
  const offsets = new Uint16Array(end - start + 1);
  const times =
    rows[end - 1]?.[0] <= 0xffffffff ? new Uint32Array(end - start) : new Float64Array(end - start);
  for (let i = start; i < end; i++) {
    const [at, side, source, command, digest] = rows[i];
    offsets[i - start] = bytes.length;
    times[i - start] = at;
    // Two brackets, three commas, four quotes, a seat digit and a separator.
    // Command names and sources are ASCII and never need escaping.
    size += 11 + String(at).length + source.length + command.length;
    const tag = commands.indexOf(command) | (side << 4) | (sources.indexOf(source) << 5);
    bytes.push(digest === undefined ? tag : tag | 128);
    let delta = at - previous;
    if (!Number.isSafeInteger(delta) || delta < 0) throw Error('Invalid compact clock');
    previous = at;
    while (delta >= 128) {
      bytes.push(128 | (delta & 127));
      delta = Math.floor(delta / 128);
    }
    bytes.push(delta);
    if (digest !== undefined) {
      size += 1 + String(digest).length;
      bytes.push(digest & 255, (digest >>> 8) & 255, (digest >>> 16) & 255, digest >>> 24);
    }
  }
  offsets[end - start] = bytes.length;
  return { raw: String.fromCharCode(...bytes), size, offsets, times };
}

type Block = ReturnType<typeof pack>;

function digestAt(raw: string, offset: number) {
  return (
    (raw.charCodeAt(offset) |
      (raw.charCodeAt(offset + 1) << 8) |
      (raw.charCodeAt(offset + 2) << 16) |
      (raw.charCodeAt(offset + 3) << 24)) >>>
    0
  );
}

// Only called on blocks packed locally after applying the controls.
function rowAt({ raw, offsets, times }: Block, index: number): Action {
  const tag = raw.charCodeAt(offsets[index]);
  const side = ((tag >> 4) & 1) as Side;
  const source = sources[(tag >> 5) & 3];
  const command = commands[tag & 15];
  const row: Action =
    tag & 128
      ? [times[index], side, source, command, digestAt(raw, offsets[index + 1] - 4)]
      : [times[index], side, source, command];
  return row;
}

// Comparison ignores the source bits and the clock, but needs the side,
// command, digest flag and all 32 digest bits.
function sameInput(a: Block, i: number, b: Block, j: number): boolean {
  const left = a.raw.charCodeAt(a.offsets[i]);
  const right = b.raw.charCodeAt(b.offsets[j]);
  return (
    (left & 0x9f) === (right & 0x9f) &&
    (!(left & 128) ||
      digestAt(a.raw, a.offsets[i + 1] - 4) === digestAt(b.raw, b.offsets[j + 1] - 4))
  );
}

// The payload is base64 of the concatenated blocks, padded only at the end.
export function fittingCount(blocks: Block[], available: number): number {
  let room = 3 * Math.floor(available / 4);
  let count = 0;
  for (const { raw, offsets } of blocks) {
    if (raw.length > room) {
      let n = 0;
      while (offsets[n + 1] <= room) n++;
      return count + n;
    }
    room -= raw.length;
    count += offsets.length - 1;
  }
  return count;
}

// The board digests can agree even after a source or timestamp changes.
// Cover the encoded inputs and idle time as well. This detects damage only.
function checksum(raw: string, mode: Mode, duration: number, legacyInputs: number): number {
  let h = 2166136261 ^ legacyInputs;
  for (const text of [mode, String(duration), raw]) {
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function compact(
  count: number,
  raw: string,
  mode: Mode,
  duration: number,
  legacyInputs = 0,
) {
  return { count, packed: btoa(raw), checksum: checksum(raw, mode, duration, legacyInputs) };
}

export function* unpack(
  data: ReturnType<typeof compact>,
  mode: Mode,
  duration: number,
  legacyInputs = 0,
): Generator<Action> {
  const { count, packed } = data ?? {};
  // A control, up to eight bytes of safe-integer time and four digest bytes.
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > COMPACT_LIMIT ||
    typeof packed !== 'string' ||
    packed.length > 4 * Math.ceil((13 * count) / 3)
  )
    throw Error('Invalid compact recording');
  const raw = atob(packed);
  if (raw.length < 2 * count || btoa(raw) !== packed) throw Error('Invalid compact recording');
  if (checksum(raw, mode, duration, legacyInputs) !== data.checksum)
    throw Error('Invalid compact checksum');
  let offset = 0;
  let at = 0;
  for (let i = 0; i < count; i++) {
    const tag = raw.charCodeAt(offset++);
    const side = ((tag >> 4) & 1) as Side;
    const source = sources[(tag >> 5) & 3];
    const command = commands[tag & 15];
    if (!command || !source) throw Error('Invalid compact control');
    let factor = 1;
    for (;;) {
      const byte = raw.charCodeAt(offset++);
      if (offset > raw.length || factor > Number.MAX_SAFE_INTEGER || (byte === 0 && factor > 1)) {
        throw Error('Invalid compact clock');
      }
      at += (byte & 127) * factor;
      if (byte < 128) break;
      factor *= 128;
    }
    if (!Number.isSafeInteger(at) || at > duration) throw Error('Invalid compact clock');
    if (tag & 128) {
      if (offset + 4 > raw.length) throw Error('Missing compact digest');
      const digest = digestAt(raw, offset);
      offset += 4;
      yield [at, side, source, command, digest];
    } else yield [at, side, source, command];
  }
  if (offset !== raw.length) throw Error('Unexpected compact input');
}

type Mark = { state: Match; block: Block };

// Small games keep the original frozen rows. After 32K inputs, checkpoints
// own the prefix and only the unfinished interval needs an array of rows.
export class InputHistory {
  private view?: readonly Action[];

  constructor(
    readonly stride = MAX_STRIDE,
    readonly checkpoints: Mark[] = [],
    private rows: Action[] = [],
    private offset = 0,
  ) {}

  get length(): number {
    return this.offset + this.rows.length;
  }

  private blockAt(i: number) {
    return this.checkpoints[Math.floor(i / this.stride)].block;
  }

  at(i: number): Action {
    if (i >= this.offset) return this.rows[i - this.offset];
    const row = rowAt(this.blockAt(i), i % this.stride);
    Object.freeze(row);
    return row;
  }

  timeAt(i: number): number {
    if (i >= this.offset) return this.rows[i - this.offset][0];
    return this.blockAt(i).times[i % this.stride];
  }

  commandAt(i: number): Action[3] {
    if (i >= this.offset) return this.rows[i - this.offset][3];
    const { raw, offsets } = this.blockAt(i);
    return commands[raw.charCodeAt(offsets[i % this.stride]) & 15];
  }

  same(i: number, other: InputHistory): boolean {
    if (i < this.offset && i < other.offset) {
      return sameInput(this.blockAt(i), i % this.stride, other.blockAt(i), i % other.stride);
    }
    const a = this.at(i),
      b = other.at(i);
    return a[1] === b[1] && a[3] === b[3] && a[4] === b[4];
  }

  // Only locks and terminal controls can contribute to a turn boundary.
  *digestIndices(count = this.length) {
    for (let start = 0; start < Math.min(count, this.offset); start += this.stride) {
      const { raw, offsets } = this.blockAt(start);
      const size = Math.min(this.stride, count - start);
      for (let i = 0; i < size; i++) if (raw.charCodeAt(offsets[i]) & 128) yield start + i;
    }
    for (let i = this.offset; i < count; i++) if (this.at(i)[4] !== undefined) yield i;
  }

  // Preserve read-only array operations without expanding a game to read
  // its length or a single turn. Use slice() before structured cloning.
  get actions(): readonly Action[] {
    if (!this.offset) return this.rows;
    if (this.view) return this.view;
    const index = (key: PropertyKey) =>
      typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < this.length;
    return (this.view = new Proxy<Action[]>([], {
      get: (target, key, receiver) => {
        if (key === 'length') return this.length;
        return index(key) ? this.at(Number(key)) : Reflect.get(target, key, receiver);
      },
      has: (target, key) => index(key) || key in target,
      ownKeys: () =>
        Array.from({ length: this.length + 1 }, (_, i) =>
          i === this.length ? 'length' : String(i),
        ),
      getOwnPropertyDescriptor: (target, key) => {
        if (key === 'length') return { value: this.length, writable: true };
        if (index(key))
          return { value: this.at(Number(key)), configurable: true, enumerable: true };
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
      set: () => false,
      deleteProperty: () => false,
      defineProperty: () => false,
    }));
  }

  // Copy either a whole game or a prefix ending at a checkpoint.
  snapshot(count = this.length): InputHistory {
    const offset = Math.min(this.offset, count);
    const marks = this.checkpoints.slice(0, Math.floor(count / this.stride));
    return new InputHistory(this.stride, marks, this.rows.slice(0, count - offset), offset);
  }

  push(action: Action, match: Match): void {
    this.rows.push(action);
    const end = this.length;
    if (end !== (this.checkpoints.length + 1) * this.stride) return;
    const state = match.checkpoint();
    state.time = action[0];
    const previous = this.checkpoints.at(-1)?.state.time;
    const block = pack(this.rows, this.rows.length - this.stride, this.rows.length, previous);
    this.checkpoints.push({ state, block });
    if (end >= 32 * MAX_STRIDE) {
      this.offset = end;
      this.rows = [];
    }
  }

  // Serialize plain JSON one interval at a time. Avoid walking a proxy
  // or materializing an entire long history just to write a file.
  plain(count: number, blocks: Block[]): string {
    if (!this.offset)
      return JSON.stringify(count === this.length ? this.rows : this.rows.slice(0, count));
    const chunks = blocks.map((block) => {
      const rows: Action[] = [];
      for (let i = 0; i < block.times.length; i++) rows.push(rowAt(block, i));
      return JSON.stringify(rows).slice(1, -1);
    });
    return '[' + chunks.join(',') + ']';
  }

  blocks(count: number): Block[] {
    const blocks = this.checkpoints
      .slice(0, Math.floor(count / this.stride))
      .map((mark) => mark.block);
    for (let i = blocks.length * this.stride; i < count; i += this.stride) {
      blocks.push(pack(this.actions, i, Math.min(i + this.stride, count)));
    }
    return blocks;
  }
}
