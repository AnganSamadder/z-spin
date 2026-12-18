import type { Preferences } from '../input/Settings';
import type { Match, Replay } from '../logic/Match';
import { compareDrops, testWave, type Drop, type DropStudy } from '../wasm/Landings';
import { button, dialog, element, onDismiss, quantity, select, text } from './Dom';
import { fieldFigure } from './FieldFigure';
import { describe } from './Hud';

function label(drop: Drop): string {
  const cols = drop.cells.map((id) => (id % 10) + 1),
    left = Math.min(...cols),
    right = Math.max(...cols);
  const range = left === right ? left : left + '–' + right;
  return (drop.recorded ? '★ ' : '') + (drop.hold ? 'Hold ' : '') + drop.type + ' · ' + range;
}

function outcome(drop: Drop): string {
  switch (drop.status) {
    case 'blocked':
      return 'Next piece blocked';
    case 'overflow':
      return 'Overflow';
    case 'hidden':
      return 'Locked above the field';
    case 'playing':
      return quantity(drop.room, 'row') + ' free';
    case 'cleared':
      return 'Rescued';
    case 'missed':
      return 'Missed';
  }
}

export function landingDialog(
  film: Replay,
  turn: number,
  p: Preferences,
  practice?: (cursor: number, retry: () => Match) => void,
) {
  const host = dialog('landingDialog'),
    fields = element('landingFields');
  const control = select('landingSelect'),
    panel = element('landingResult');
  const filter = button('onlySafe'),
    retry = button('practiceDrop'),
    keep = button('keepDrop');
  const prev = button('prevDrop'),
    next = button('nextDrop');
  const scan = compareDrops(film, turn),
    controller = new AbortController();
  const { signal } = controller;
  const waveSize = select('landingWave');
  waveSize.value = '0';
  waveSize.hidden = true;
  const n = turn.toLocaleString('en-US');
  text('landingTitle', 'Piece ' + n);
  text('landingCount', 'Checking reachable landings…');
  panel.hidden = true;
  const clear = () => {
    controller.abort();
    waveSize.hidden = true;
    panel.hidden = true;
    control.replaceChildren();
    fields.replaceChildren();
  };
  function ready(record: DropStudy) {
    let report = record;
    if (!report.options.length) {
      text('landingCount', 'No legal landing from the start of this piece.');
      return;
    }
    let choices = report.options,
      chosen = choices[0];
    panel.hidden = false;
    waveSize.hidden = false;
    function caption() {
      const lab = report !== record;
      waveSize.options[0].textContent = lab ? 'Recording' : 'Test wave';
      const wave = lab
        ? report.rise + '-row test'
        : report.rise
          ? report.rise + '-row wave'
          : 'No wave';
      text(
        'landingCount',
        wave +
          ' · ' +
          report.safe +
          ' of ' +
          report.options.length +
          (report.safe === 1 ? ' survives' : ' survive'),
      );
      text('practiceDrop', lab ? 'Try ' + quantity(report.rise, 'row') : 'Try piece ' + n);
      const star = report.options.some((o) => o.recorded);
      text(
        'landingNote',
        (star ? '★ Recorded landing. ' : '') +
          (lab
            ? 'One-drop practice uses the same pieces and fresh gaps.'
            : 'Hindsight uses the exact wave and next pieces. Inputs can differ.'),
      );
      filter.hidden = report.safe === 0 || report.safe === report.options.length;
      retry.hidden = !practice;
      keep.hidden = !practice || !report.options.some((drop) => drop.status === 'playing');
    }
    const show = (index: number) => {
      const i = (index + choices.length) % choices.length;
      chosen = choices[i];
      control.selectedIndex = i;
      prev.disabled = next.disabled = choices.length < 2;
      keep.disabled = chosen.status !== 'playing';
      const { afterGray, afterRows, type, rest, cells, lines } = chosen;
      const first = afterRows.findIndex(Boolean);
      const height = 40 - Math.min(20, first < 0 ? 20 : first, Math.floor(cells[0] / 10));
      fields.style.setProperty('--aspect', String(10 / height));
      const after = fieldFigure(
        chosen.rise ? 'After rise' : 'After lock',
        afterRows,
        afterGray,
        type,
        rest,
        p.patterns,
        height,
        true,
      );
      if (height > 20) {
        after.querySelector('figcaption')!.textContent = 'Above ceiling';
      }
      if (!rest.length)
        after.querySelector('canvas')!.setAttribute('aria-label', 'All four cells cleared');
      fields.replaceChildren(
        fieldFigure('Landing', report.rows, report.garbage, type, cells, p.patterns, height, true),
        after,
      );
      text(
        'landingState',
        outcome(chosen) + (lines ? ' · ' + quantity(lines, 'line') + ' cleared' : ''),
      );
      element('landingState').classList.toggle('lost', !chosen.safe);
      text('landingRoute', describe(chosen));
    };
    const update = (safe: boolean) => {
      filter.setAttribute('aria-pressed', String(safe));
      choices = safe ? report.options.filter((d) => d.safe) : report.options;
      control.replaceChildren(
        ...choices.map((drop, i) => {
          const option = new Option(i + 1 + '. ' + label(drop), String(i));
          if (drop.recorded)
            option.setAttribute('aria-label', 'Recorded landing, ' + label(drop).slice(2));
          return option;
        }),
      );
      show(Math.max(0, choices.indexOf(chosen)));
    };
    function play(drop?: Drop) {
      if (!practice) return;
      const retry = () => report.start(drop);
      host.close();
      practice(report.cursor, retry);
    }
    caption();
    update(false);
    waveSize.addEventListener(
      'change',
      () => {
        const rows = Number(waveSize.value);
        try {
          report = rows === 0 ? record : testWave(record, rows);
          const previous = chosen;
          chosen = report.options.find(
            (d) => d.hold === previous.hold && d.cells.every((id, i) => id === previous.cells[i]),
          )!;
          // Keep the same landing under the new wave, including a change from
          // a safe move to a losing one. The player can filter again.
          caption();
          update(false);
        } catch {
          clear();
          text('landingCount', 'Could not verify this wave. Reopen to see the recording.');
        }
      },
      { signal },
    );
    filter.addEventListener('click', () => update(choices === report.options), { signal });
    control.addEventListener('change', () => show(control.selectedIndex), { signal });
    prev.addEventListener('click', () => show(control.selectedIndex - 1), { signal });
    next.addEventListener('click', () => show(control.selectedIndex + 1), { signal });
    retry.addEventListener('click', () => play(), { signal });
    keep.addEventListener('click', () => play(chosen), { signal });
  }
  function step() {
    if (!host.open || signal.aborted) return;
    const until = performance.now() + 6;
    try {
      do {
        const item = scan.next();
        if (item.done) {
          ready(item.value);
          return;
        }
      } while (performance.now() < until);
      frame = requestAnimationFrame(step);
    } catch {
      clear();
      text('landingCount', 'Could not verify this piece. Choose a different turn.');
    }
  }
  let frame = requestAnimationFrame(step);
  onDismiss(host, () => {
    cancelAnimationFrame(frame);
    clear();
  });
  return host;
}
