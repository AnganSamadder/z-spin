import type { Highlight } from '../logic/Highlights';
import type { Replay } from '../logic/Match';
import type { Playback } from '../logic/Playback';
import { twistName } from '../logic/Twists';
import { duel } from '../logic/Pressure';
import { button, element, quantity, text } from './Dom';
import { moves } from './Hud';
import { icon } from './Icons';
import { drawPreview } from './Tiles';

function label({ kind, value, piece }: Highlight): string {
  switch (kind) {
    case 'spin':
      return ['T-spin', 'T-spin single', 'T-spin double', 'T-spin triple'][value];
    case 'twist':
      return piece ? twistName(piece, value) : 'Twist · ' + quantity(value, 'line');
    case 'combo':
      return value + ' in a row';
    case 'perfect':
      return 'All clear';
    case 'quad':
      return 'Four lines';
    case 'escape':
      return quantity(value, 'row') + ' to spare';
    case 'dig':
      return 'Dug ' + quantity(value, 'row');
    case 'attack':
      return 'Sent ' + quantity(value, 'row');
    case 'cancel':
      return 'Canceled ' + value;
    case 'finish':
      return 'Finish';
  }
}

function priority({ kind, value }: Highlight): number {
  if (kind === 'combo' && value >= 8) return 0;
  if ((kind === 'spin' || kind === 'twist') && value >= 2) return 1;
  return (
    [
      'perfect',
      'escape',
      'attack',
      'dig',
      'cancel',
      'finish',
      'quad',
      'spin',
      'twist',
      'combo',
    ].indexOf(kind) + 2
  );
}

// An all clear can also finish a race. Show one button per setup on
// the field. The full list in Move analysis includes both annotations.
export function highlights(root: HTMLElement, film: Replay, compact = false): void {
  root.replaceChildren();
  const clips = [...film.highlights].sort((a, b) => priority(a) - priority(b) || a.turn - b.turn);
  // Keep all five buttons together when a solo recording has the full set.
  const triples = clips.filter((c) => c.kind === 'twist' && c.value === 3);
  const set = compact && !duel(film.mode) && triples.length === 5;
  const shown = new Set<number>();
  for (const clip of set ? triples : clips) {
    if (compact && shown.has(clip.from)) continue;
    const part = document.createElement('button');
    part.dataset.clip = String(film.highlights.indexOf(clip));
    part.dataset.from = String(clip.from);
    const first = clip.kind === 'combo' ? clip.turn - clip.value + 1 : clip.turn;
    const range = first === clip.turn ? String(first) : first + '–' + clip.turn;
    const name = (duel(film.mode) ? (clip.side ? 'Right · ' : 'Left · ') : '') + label(clip);
    part.setAttribute(
      'aria-label',
      name + ', ' + (first === clip.turn ? 'piece ' : 'pieces ') + range + '. Show setup',
    );
    const title = document.createElement('span');
    title.textContent = name;
    const tag = document.createElement('b');
    tag.textContent = '#' + range;
    const arrow = document.createElement('i');
    icon(arrow, 'right');
    if (clip.piece) {
      const shape = document.createElement('canvas');
      drawPreview(shape, clip.piece);
      shape.setAttribute('aria-hidden', 'true');
      part.append(shape);
    }
    part.append(title, tag, arrow);
    root.append(part);
    shown.add(clip.from);
    if (compact && !set && shown.size === 4) break;
  }
}

export function showClip(
  review: Playback,
  target: EventTarget | null,
  panel?: HTMLDialogElement,
): void {
  if (!(target instanceof Element)) return;
  const index = target.closest<HTMLButtonElement>('button[data-clip]')?.dataset.clip;
  if (index === undefined) return;
  const clip = review.film.highlights[Number(index)];
  if (!clip) return;
  review.cue(clip);
  panel?.close();
  element('field').focus({ preventScroll: true });
  element('well').scrollIntoView({ block: 'nearest' });
}

export function prepareReview(film: Replay): void {
  const root = element('highlights');
  delete root.dataset.cursor;
  highlights(root, film, true);
  text(
    'clipHelp',
    root.childElementCount === 5
      ? 'Press Play to watch a triple or Play from here to try it.'
      : root.childElementCount
        ? 'Pick a setup and press Play. Press J to jump to a piece.'
        : 'No highlights yet. Step through the inputs or play from here.',
  );
}

export function showInput(review: Playback): void {
  const root = element('highlights');
  if (root.dataset.cursor === String(review.cursor)) return;
  root.dataset.cursor = String(review.cursor);
  const next = review.nextInput;
  const turn = review.position.lockCount;
  text('inputPiece', next ? 'Piece ' + (turn + 1) : 'End');
  text('nextMove', next ? moves[next[3]] : 'Replay over');
  button('nextInput').setAttribute(
    'aria-label',
    next ? 'Play next input, ' + moves[next[3]] : 'Replay over',
  );
  button('nextInput').disabled = !next;
  button('prevInput').disabled = !review.cursor;
  for (const clip of Array.from(root.children)) {
    const active = Number((clip as HTMLButtonElement).dataset.from) === review.cursor;
    if (active !== clip.hasAttribute('aria-current')) {
      if (active) clip.setAttribute('aria-current', 'true');
      else clip.removeAttribute('aria-current');
    }
  }
}
