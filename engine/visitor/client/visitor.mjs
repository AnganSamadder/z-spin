/** A fresh instance is isolated from every other player. Send only public observations. */
export async function visitor(bytes, options = '@strong') {
  const { instance } = await WebAssembly.instantiate(bytes, {timing: {now_ms: () => performance.now()}});
  const api = instance.exports;
  function reset(config = options) {
    if (typeof config !== 'string') throw new TypeError('Expected a visitor option string');
    const encoded = new TextEncoder().encode(config);
    if (encoded.length > 2048) throw new RangeError('Settings exceed 2048 bytes');
    const start = api.settings();
    new Uint8Array(api.memory.buffer, start, encoded.length).set(encoded);
    if (!api.configure(encoded.length)) throw new TypeError('Unknown or invalid visitor option');
    options = config;
  }
  reset();
  function position(row) {
    if (row?.length !== 57) throw new TypeError('A visitor position requires 57 integers');
    const cells = new Int32Array(api.memory.buffer, api.position(), 57);
    // Array.every skips holes, which would read back as empty squares.
    for (let i = 0; i < 57; i++) {
      const n = row[i];
      if ((n | 0) !== n) throw new TypeError('A visitor position requires 57 integers');
      cells[i] = n;
    }
  }
  function play(row, maxMilliseconds) {
    if (maxMilliseconds !== undefined) {
      if (!Number.isFinite(maxMilliseconds) || maxMilliseconds < 0 || maxMilliseconds > 60000)
        throw new RangeError('Choose a budget between 0 and 60000 milliseconds');
      if (!api.visit_for) throw new TypeError('This visitor was built without a clock');
    }
    position(row);
    const length = maxMilliseconds === undefined
      ? api.visit()
      : api.visit_for(Math.floor(maxMilliseconds * 1000));
    if (!length) return null;
    const out = api.answer();
    return new Int32Array(api.memory.buffer, out, length).slice();
  }
  function review(row) {
    position(row);
    const length = api.inspect();
    if (!length) return null;
    const out = api.answer();
    return describe(new Int32Array(api.memory.buffer, out, length).slice());
  }
  return { play, reset, review };
}
const names = ['hold', 'moveLeft', 'moveRight', 'dasLeft', 'dasRight',
  'rotateCW', 'rotateCCW', 'rotate180', 'softDrop', 'hardDrop'];

export function describe(data) {
  const invalid = () => { throw new RangeError('Incomplete or invalid visitor analysis'); };
  if (!(data instanceof Int32Array) || data.length < 3) invalid();
  const [positions, depth, candidates] = data;
  if (positions < 0 || depth < 1 || candidates < 1) invalid();
  let seen = 0;
  const moves = [];
  for (let at = 3; at < data.length;) {
    if (data.length - at < 26) invalid();
    const mask = data[at++], height = data[at++], count = data[at++];
    if (mask < 1 || mask > 31 || (mask & seen) || height < 0 || count < 1 || count > data.length - at - 23) invalid();
    if (at === 6 && !(mask & 1)) invalid();
    seen |= mask;
    const d = data.subarray(at, at += 23);
    const commands = Array.from(data.subarray(at, at += count), k => names[k]);
    if (d[0] < 0 || d[0] > 6 || d[1] < 0 || d[1] > 1 || d[2] < 0 || d[2] > 2 ||
        commands.includes(undefined) || commands[count - 1] !== 'hardDrop') invalid();
    const roles = ['selected','alternative','send','low','cancel'].filter((_, i) => mask & (1 << i));
    moves.push({
      piece: 'IOTSZJL'[d[0]], useHold: !!d[1], spin: ['none', 'mini', 'full'][d[2]],
      lines: d[3], attack: d[4], sent: d[5], canceled: d[6], rise: d[7], surge: d[8],
      chain: d[10], combo: d[11],
      cells: [15, 17, 19, 21].map(i => [d[i], d[i + 1]]), height, commands, roles,
    });
  }
  if ((seen & 9) !== 9) invalid();
  return {positions, depth, candidates, moves};
}
