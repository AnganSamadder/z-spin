import type { Playback } from '../logic/Playback';
import { BEYOND, findSave, LOOK_BACK, WIDE_BACK, type Save } from '../wasm/FindSave';
import { button, dialog, element, quantity, text } from './Dom';
import { workerSave } from '../wasm/SaveWorker';
import { replayScan } from './ReplayScan';

// Cache each answer separately. Reopening a missed scan should offer the
// extra work again, without quietly paying its cost on every recording.
const scan = replayScan('save', findSave, workerSave);
const wider = replayScan(
  'save',
  (film, previews, wasm) => findSave(film, previews, wasm, true),
  (film, previews, progress, signal) => workerSave(film, previews, progress, signal, true),
);

export function saveDialog(
  review: Playback,
  previews: number,
  compare: (save: Save) => void,
  ending: () => void,
) {
  const panel = dialog('saveDialog');
  const open = button('saveEnding');
  const retry = button('saveWider');
  const last = review.film.turnCount;
  const span = (back: number) => quantity(Math.min(last, back), 'turn');
  const release = () => {
    open.onclick = retry.onclick = null;
  };
  function show(save: Save | null, wide: boolean) {
    if (save) {
      panel.close();
      compare(save);
      return;
    }
    text('saveStatus', 'No save found in the last ' + span(wide ? WIDE_BACK : LOOK_BACK) + '.');
    text(
      'savePlan',
      wide
        ? 'The search tried a limited set of moves. Review the ending to try your own route.'
        : 'Try more routes over the last ' +
            span(WIDE_BACK) +
            '. A wider search can take several seconds.',
    );
    retry.hidden = wide;
    element('saveResult').hidden = false;
  }
  open.onclick = () => {
    panel.close();
    ending();
  };
  retry.onclick = () => {
    panel.querySelector<HTMLButtonElement>('[data-close]')?.focus();
    wider(review, previews, (save) => show(save, true), release);
    text(
      'savePlan',
      'Checking more routes with ' +
        quantity(previews, 'preview') +
        ' per move. You can close this window to stop.',
    );
  };
  text(
    'savePlan',
    'Each move uses ' +
      quantity(previews, 'preview') +
      '. The replay checks whether that line survives ' +
      BEYOND +
      ' pieces beyond the loss.',
  );
  return scan(review, previews, (save) => show(save, false), release);
}
