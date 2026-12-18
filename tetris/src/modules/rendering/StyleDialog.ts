import type { Comparison } from '../logic/Comparison';
import { MODES } from '../logic/Pressure';
import type { Round } from '../logic/Round';
import { newSeed } from '../state/Random';
import { compareStyles, STYLE_MODES, type StyleTrial } from '../wasm/StyleMatch';
import { button, dialog, element, input, onDismiss, quantity, select, text } from './Dom';
import { PLAY_STYLE_LABEL } from './Hud';

const measures = {
  twist: ['Twists', (g) => quantity(g.technique.twists.total, 'twist')],
  z: ['Z-spins', (g) => quantity(g.technique.twists.byPiece.Z, 'Z-spin')],
  t: ['T-spins', (g) => quantity(g.stats.spins, 'T-spin')],
  combo: ['Best combo', (g) => g.stats.maxCombo + ' in a row'],
  perfect: ['All clears', (g) => quantity(g.stats.perfect, 'all clear')],
  commands: ['Inputs', (g) => quantity(g.technique.inputs.total, 'input')],
  blocks: ['Pieces', (g) => quantity(g.state.totalPiecesPlaced, 'piece')],
  lines: ['Lines', (g) => quantity(g.state.totalLinesCleared, 'line')],
  quads: ['Quads', (g) => quantity(g.stats.quads, 'quad')],
  right: ['9–0 quads', (g) => g.technique.right.quads + ' from 9–0'],
  center: ['6–3 quads', (g) => g.technique.center.quads + ' from 6–3'],
  dug: ['Rows dug', (g) => g.stats.dug + ' dug'],
  room: ['Headroom', (g) => g.headroom + ' free'],
  score: ['Score', (g) => g.state.score.toLocaleString('en-US') + ' pts'],
} satisfies Record<string, [string, (round: Round) => string]>;

function initialMeasure({ mode, a, b }: StyleTrial): keyof typeof measures {
  if (mode === 'sprint' || mode === 'dig' || mode === 'deep') return 'blocks';
  if (mode !== 'zen') return 'dug';
  for (const style of [a, b]) {
    switch (style) {
      case 'Twist':
        return 'twist';
      case 'Spin':
        return 't';
      case 'Finesse':
        return 'commands';
      case 'Combo':
        return 'combo';
      case 'Perfect':
        return 'perfect';
      case 'NineZero':
      case 'Right':
        return 'right';
      case 'Center':
        return 'center';
    }
  }
  return 'lines';
}

export function watchStyles({ a, b }: StyleTrial) {
  const name = (profile: StyleTrial['a']) =>
    PLAY_STYLE_LABEL[profile].replace(
      /^Classic (.+)/,
      (_, s: string) => s[0].toUpperCase() + s.slice(1),
    );
  return ['A · ' + name(a), 'B · ' + name(b)];
}

export function measureStyles(trial: StyleTrial, refresh: () => void, signal: AbortSignal) {
  const menu = select('pairMetric');
  if (!menu.length)
    for (const [key, [label]] of Object.entries(measures)) menu.add(new Option(label, key));
  menu.value = initialMeasure(trial);
  menu.addEventListener('change', refresh, { signal });
  return (g: Round) => measures[menu.value as keyof typeof measures][1](g);
}

// Keep the selections between trials, never the live worker or returned games.
export function styleDialog(show: (pair: Comparison, trial: StyleTrial) => void) {
  const panel = dialog('styleDialog');
  const mode = select('trialMode'),
    a = select('trialA'),
    b = select('trialB'),
    seed = input('trialSeed');
  const form = element<HTMLFormElement>('trialForm');
  const setup = element<HTMLFieldSetElement>('trialSetup');
  const bar = element<HTMLProgressElement>('trialBar');
  const start = button('trialStart'),
    stop = button('trialCancel');
  const session = new AbortController();
  const { signal } = session;
  let active: AbortController | undefined;
  function defaults() {
    const sprint = mode.value === 'sprint';
    for (const side of [a, b]) {
      side.replaceChildren();
      for (const [key, label] of Object.entries(PLAY_STYLE_LABEL)) {
        if (key !== 'Sprint' || sprint) side.add(new Option(label, key));
      }
    }
    if (sprint) {
      a.value = 'Sprint';
      b.value = 'Finesse';
    } else if (mode.value === 'zen') {
      a.value = 'Twist';
      b.value = 'Combo';
    } else {
      a.value = 'Survival';
      b.value = ['dig', 'deep'].includes(mode.value) ? 'Cheese' : 'Tempo';
    }
  }
  if (!mode.length) {
    for (const key of STYLE_MODES) mode.add(new Option(MODES[key], key));
    defaults();
  }
  mode.addEventListener('change', defaults, { signal });
  button('trialShuffle').addEventListener(
    'click',
    () => {
      seed.value = String(newSeed());
      text('trialError', '');
    },
    { signal },
  );
  form.addEventListener('input', () => text('trialError', ''), { signal });

  function idle() {
    active?.abort();
    active = undefined;
    setup.disabled = false;
    start.hidden = start.disabled = false;
    element('trialWait').hidden = true;
    bar.value = 0;
  }
  idle();
  text('trialError', '');
  onDismiss(panel, () => {
    session.abort();
    idle();
  });
  stop.addEventListener(
    'click',
    () => {
      idle();
      start.focus();
    },
    { signal },
  );
  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault();
      if (active) return;
      const trial: StyleTrial = {
        mode: mode.value as StyleTrial['mode'],
        a: a.value as StyleTrial['a'],
        b: b.value as StyleTrial['b'],
        seed: /^\d{1,10}$/.test(seed.value) ? Number(seed.value) : NaN,
        limit: Number(select('trialLimit').value),
      };
      const run = (active = new AbortController());
      const current = () => panel.open && active === run && !run.signal.aborted;
      text('trialError', '');
      start.hidden = start.disabled = setup.disabled = true;
      element('trialWait').hidden = false;
      bar.max = 2 * trial.limit;
      stop.focus();
      try {
        const pair = await compareStyles(trial, run.signal, (side, pieces) => {
          if (!current()) return;
          bar.value = (side === 'b' ? trial.limit : 0) + pieces;
          text(
            'trialStatus',
            'Player ' + side.toUpperCase() + ' · ' + pieces + ' / ' + trial.limit,
          );
        });
        if (!current()) return;
        panel.close();
        show(pair, trial);
      } catch (error) {
        if (!current()) return;
        idle();
        text('trialError', error instanceof Error ? error.message : 'Could not compare styles.');
        start.focus();
      }
    },
    { signal },
  );
  return panel;
}
