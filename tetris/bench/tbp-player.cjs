#!/usr/bin/env node
'use strict';
// Local TBP player. Keep stdin responsive while the synchronous WASM search runs.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { parseArgs } = require('node:util');
const { createInterface } = require('node:readline');

function options(args) {
  const keys = ['rules', 'profile', 'quality', 'previews', 'width', 'depth', 'budget'];
  const { values } = parseArgs({
    args, options: Object.fromEntries(keys.map(k => [k, { type: 'string' }])),
  });
  const { rules, profile = 'Tempo', quality = 'strong' } = values;
  if (rules !== undefined && rules !== 'intetrigence') throw Error('Invalid --rules');
  if (!['Tempo', 'Survival'].includes(profile) ||
      !['fast', 'quick', 'strong', 'max'].includes(quality)) throw Error('Invalid profile or quality');
  function number(key, min, max, fallback) {
    if (values[key] === undefined) return fallback;
    const n = Number(values[key]);
    if (!/^\d+$/.test(values[key]) || n < min || n > max) throw Error('Invalid --' + key);
    return n;
  }
  return { ...(rules && { rules }), profile, quality, previews: number('previews', 0, 5, 5), budget: number('budget', 0, 500, 0),
    width: number('width', 1, 128), depth: number('depth', 1, 6) };
}

function supported(rules) {
  // MVP leaves rules open. Recognize explicit conflicts when supplied.
  // Per 0001 a future randomizer name has the same status as "unknown".
  return (rules.randomizer === undefined || typeof rules.randomizer === 'string') &&
    !['uniform', 'general_bag'].includes(rules.randomizer) &&
    [rules.width, rules.board_width].every(n => n === undefined || n === 10) &&
    [rules.height, rules.board_height].every(n => n === undefined || n === 40) &&
    [rules.hold, rules.allow_180].every(flag => flag === undefined || flag === true);
}

function serve() {
  const Position = workerData.settings.rules === 'intetrigence'
    ? require('./tbp-intetrigence.cjs').Intetrigence
    : require('./tbp-position.cjs').Position;
  let ready = false;
  let position; // undefined while stopped, null after a rejected update
  parentPort.on('message', ({ revision, message }) => {
    function reply(value) { parentPort.postMessage({ revision, value }); }
    const { type } = message;
    if (type === 'quit') return parentPort.close();
    if (type === 'rules') {
      position = undefined;
      ready = supported(message);
      return reply(ready ? { type: 'ready' } : { type: 'error', reason: 'unsupported_rules' });
    }
    if (!ready) return;
    try {
      switch (type) {
        case 'stop': position = undefined; break;
        case 'start': position = new Position(message); break;
        case 'play': position?.play(message.move); break;
        case 'new_piece': position?.append(message.piece); break;
        case 'suggest':
          if (position !== undefined && revision === Atomics.load(workerData.current, 0)) {
            reply({ type: 'suggestion', moves: position?.suggest(workerData.settings) ?? [] });
          }
          break;
      }
    } catch (error) {
      // MVP has no invalid-position error. Forfeit until a new snapshot.
      position = null;
      console.error(type + ': ' + error.message);
      if (type === 'suggest') reply({ type: 'suggestion', moves: [] });
    }
  });
}

function main(args) {
  if (args.includes('--help')) {
    console.error(`node bench/tbp-player.cjs [--profile Tempo|Survival] [--quality fast|quick|strong|max]
  [--previews 0..5] [--width 1..128] [--depth 1..6] [--budget 0..500] [--rules intetrigence]
Default Tempo, strong, five previews, fixed work. See bench/tbp-player.md.`);
    return;
  }
  // Skip queued searches after a reset. A search already inside WASM can
  // still finish, so check its revision again before writing the answer.
  const current = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(__filename, { workerData: { current, settings: options(args) } });
  const send = value => process.stdout.write(JSON.stringify(value) + '\n');
  send({ type: 'info', name: 'Z-Spin', version: require('../package.json').version,
    author: 'Z-Spin contributors', features: ['randomizer'] });
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let quitting = false;
  worker.on('message', ({ revision: id, value }) => {
    if (value.type !== 'suggestion' || id === Atomics.load(current, 0)) send(value);
  });
  lines.on('line', line => {
    if (quitting) return;
    let message;
    try { message = JSON.parse(line); }
    catch {
      console.error('Invalid JSON, discarding position');
      message = { type: 'stop' };
    }
    if (typeof message?.type !== 'string') return;
    if (['rules', 'stop', 'start', 'play', 'new_piece', 'quit'].includes(message.type)) {
      Atomics.add(current, 0, 1);
    }
    if (message.type === 'quit') {
      quitting = true;
      lines.close();
      process.stdin.destroy();
    } else worker.postMessage({ revision: Atomics.load(current, 0), message });
  });
  // A piped transcript may end immediately after suggest. Drain it on EOF.
  lines.on('close', () => worker.postMessage({ message: { type: 'quit' } }));
}

if (require.main === module) {
  if (!isMainThread) serve();
  else {
    try { main(process.argv.slice(2)); }
    catch (error) { console.error(error.message); process.exitCode = 2; }
  }
}
module.exports = { options, supported };
