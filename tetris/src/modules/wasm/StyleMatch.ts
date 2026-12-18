import { Comparison } from '../logic/Comparison';
import { Match, Replay } from '../logic/Match';
import { PREVIEWS } from '../state/GameState';
import { resource } from './Assets';
import { observe, PROFILES, Recovery, strength, type EngineProfile } from './Planner';
import { prove } from './Proof';
import { request } from './SaveWorker';

export const STYLE_MODES = [
  'zen',
  'sprint',
  'dig',
  'deep',
  'burst',
  'blind',
  'pulse',
  'surge',
  'flood',
  'torrent',
  'climb',
] as const;

export type StyleTrial = {
  mode: (typeof STYLE_MODES)[number];
  seed: number;
  a: EngineProfile;
  b: EngineProfile;
  limit: number;
};

// Keep the referee, RNG and actual queue on the page. One worker at a
// time means neither run can reuse decisions cached during the other.
export async function compareStyles(
  trial: StyleTrial,
  signal: AbortSignal,
  progress: (side: 'a' | 'b', pieces: number) => void,
): Promise<Comparison> {
  const { mode, seed, a, b, limit } = trial;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error('Choose a seed from 0 to 4294967295.');
  if (!STYLE_MODES.includes(mode) || ![200, 500, 1000].includes(limit))
    throw Error('Choose a mode and length.');
  if (a === b) throw Error('Choose two different styles.');
  for (const profile of [a, b]) {
    if (!Object.hasOwn(PROFILES, profile) && !(mode === 'sprint' && profile === 'Sprint')) {
      throw Error('Choose styles available in this mode.');
    }
  }

  async function play(side: 'a' | 'b', style: EngineProfile) {
    signal.throwIfAborted();
    const match = new Match(mode, seed);
    const round = match.rounds[0];
    const recovery = new Recovery();
    const worker = new Worker(resource('planner.worker.js'), { type: 'module' });
    try {
      progress(side, 0);
      while (match.lockCount < limit && !match.ended) {
        signal.throwIfAborted();
        const turn = match.lockCount;
        const profile = recovery.select(round, style, false);
        const search = strength(profile, 'strong', mode, style, PREVIEWS);
        const input = observe(round, PREVIEWS);
        const [plan] = await request(
          worker,
          { id: turn + 1, inputs: [input], profile, search },
          signal,
        );
        signal.throwIfAborted();
        const proof = !plan.interrupted && prove(round, input, plan);
        if (!proof) throw Error('Could not verify piece ' + (turn + 1) + '.');
        const { commands } = proof;
        for (const [i, command] of commands.entries()) {
          // Four pieces per second is the replay clock. The search has
          // a fixed work limit and never depends on a monitor's refresh.
          match.time = (turn + (i + 1) / commands.length) * 250;
          const expected = i === commands.length - 1 ? 'locked' : 'moved';
          if (match.act(0, command, 'engine', proof, i) !== expected)
            throw Error('The replay diverged on piece ' + (turn + 1) + '.');
        }
        if (match.lockCount !== turn + 1) throw Error('The piece did not lock.');
        progress(side, match.lockCount);
      }
      return Replay.read(match.export());
    } finally {
      worker.terminate();
    }
  }
  const left = await play('a', a);
  const right = await play('b', b);
  signal.throwIfAborted();
  return new Comparison(left, right);
}
