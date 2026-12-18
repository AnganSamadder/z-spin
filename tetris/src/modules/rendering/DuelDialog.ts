import type { Preferences } from '../input/Settings';
import { TurnClock } from '../logic/Comparison';
import type { Replay, Side } from '../logic/Match';
import { Playback } from '../logic/Playback';
import { button, dialog, element, text } from './Dom';
import { GameRenderer } from './GameRenderer';
import { transport } from './ComparisonDialog';

// Names and commentary belong to the curated pair, never to a seed or
// an imported file. "Play from here" starts a new game against a local bot.
export const guests = {
  cc1: { name: 'Cold Clear', seed: 1291479, starts: [26, 57] },
  cc2: { name: 'Cold Clear 2', seed: 1291197, starts: [50, 100] },
} as const;
export type Guest = keyof typeof guests;
export type DuelExample = { guest: Guest; other: Replay };

function commentary(guest: Guest, swapped: boolean, turn: number): string {
  if (guest === 'cc1') {
    if (swapped) {
      if (turn < 57) return 'Z-Spin is on the right. Watch the pressure build on the left.';
      if (turn < 59) return 'Cold Clear has two rows free. Where can the J clear three?';
      return 'Cold Clear sent two on turn 59. Watch where the gaps open on the right.';
    }
    if (turn < 26) return 'On turn 26, Cold Clear sends three. Watch Z-Spin’s field on the left.';
    if (turn < 27) return 'Two rows free. Three incoming. Can a T-spin save the left side?';
    if (turn < 30)
      return 'The T-spin erased two. Count how many more rows Z-Spin cancels by turn 30.';
    if (turn < 31) return 'Five canceled in four turns. Now what can Z-Spin send?';
    return 'Turn 31 sent two rows back. Swap seats to see a different finish on the same seed.';
  }
  if (swapped) {
    if (turn < 100) return 'Keep an eye on the top row of Cold Clear 2’s field on the left.';
    if (turn < 101) return 'Zero free rows. A piece can still spawn. Where can the L go?';
    return 'The L cleared two rows on turn 101. Can Cold Clear 2 keep that space?';
  }
  if (turn < 50) return 'Watch how the right side uses its last few rows of space.';
  if (turn < 51) return 'One row free on the right. Both players have an I. Who can use it now?';
  if (turn < 59) return 'The right side’s double started the counterattack. Watch the left field.';
  return 'By turn 59, Z-Spin had one row free and four pending. Swap seats to see the return game.';
}

export function duelDialog(
  film: Replay,
  at: number,
  settings: Preferences,
  open: (view: Playback) => void,
  example?: DuelExample,
) {
  const panel = dialog('comparisonDialog');
  panel.classList.add('exchanges', 'guided');
  panel.classList.remove('trial');
  element('pairTools').hidden = true;
  const split = button('pairSplit');
  const finish = button('pairFinish');
  const review = button('pairGuide');
  split.hidden = review.hidden = false;
  text('pairTitle', 'Duel replay');
  text('pairInfo', 'Seed ' + film.seed + ' · Take over on the left against a local engine.');
  text('pairFinish', example ? 'Swap seats' : 'End');
  text('pairGuide', 'Open in Replays');
  const stop = new AbortController();
  const { signal } = stop;
  const guest = example && guests[example.guest];
  let swapped = false;
  let view = new Playback(film);
  let clock = new TurnClock([view]);
  const focus = () => (guest ? guest.starts[swapped ? 1 : 0] : at);
  function setup(id: 'A' | 'B', side: Side) {
    const renderer = new GameRenderer(element('pair' + id));
    const result = element('pair' + id + 'Result');
    return () => {
      const { winner, rounds } = view.position;
      const g = rounds[side]!;
      const name = guest ? (swapped === !!side ? 'Z-Spin' : guest.name) : side ? 'Right' : 'Left';
      text('pair' + id + 'Name', name);
      const latest = g.last;
      const trade = latest
        ? latest.sent + ' sent · ' + latest.canceled + ' canceled'
        : 'No moves yet';
      const stats = g.headroom + ' free · ' + g.incoming + ' pending\n' + trade;
      text('pair' + id + 'Stats', stats);
      renderer.render(g, settings, performance.now(), undefined, false);
      renderer.canvas.setAttribute(
        'aria-label',
        name +
          '. ' +
          stats +
          '. Active ' +
          (g.state.currentTetromino?.typeKey ?? 'none') +
          '. Hold ' +
          (g.state.heldTetromino?.typeKey ?? 'empty') +
          '.',
      );
      result.hidden = !winner;
      if (winner)
        result.textContent =
          winner === 'draw' ? 'Draw' : winner === (side ? 'right' : 'left') ? 'Winner' : 'Out';
    };
  }
  const left = setup('A', 0),
    right = setup('B', 1);
  function draw() {
    left();
    right();
    split.textContent = 'Turn ' + focus();
    const turn = Math.floor(clock.at);
    const unfinished = clock.at === clock.limit && view.completedTurns < clock.limit;
    text(
      'pairNote',
      unfinished
        ? 'The recording stops partway through this exchange.'
        : example
          ? commentary(example.guest, swapped, turn)
          : 'Free rows and pending garbage show the current position. Sent and canceled count each player’s last move.',
    );
  }
  clock.seek(focus());
  const redraw = transport(clock, draw, stop, true);
  split.addEventListener(
    'click',
    () => {
      clock.seek(focus());
      redraw();
    },
    { signal },
  );
  finish.addEventListener(
    'click',
    () => {
      if (example) {
        swapped = !swapped;
        view = new Playback(swapped ? example.other : film);
        clock = new TurnClock([view]);
        clock.seek(focus());
      } else clock.seek(clock.limit);
      redraw(clock);
    },
    { signal },
  );
  review.addEventListener(
    'click',
    () => {
      panel.close();
      open(view);
    },
    { signal },
  );
  return panel;
}
