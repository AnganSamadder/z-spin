import { PREVIEWS } from '../state/GameState';
import { replayScan } from './ReplayScan';
import type { Preferences } from '../input/Settings';
import type { Playback } from '../logic/Playback';
import type { Layout } from '../logic/Layout';
import { cells } from '../wasm/Route';
import {
  reviewPressure,
  pressureAt,
  exercise,
  TEST_ROWS,
  type PressureReport,
  type PressurePoint,
  type WasmProbe,
} from '../wasm/PressureReview';
import { button, dialog, element, input, quantity, text } from './Dom';
import { describe } from './Hud';
import { icon } from './Icons';
import { fieldFigure } from './FieldFigure';

const scan = replayScan('pressure', reviewPressure);
type Practice = (layout: Layout, cursor: number) => void;
function line(point: PressurePoint, p: Preferences, two: boolean, practice?: Practice) {
  const { input, actual } = point;
  const route = element('pressureRoute');
  const play = button('practicePressure');
  play.hidden = true;
  play.onclick = null;
  route.replaceChildren();
  const fields = element('pressureFields');
  fields.replaceChildren();
  button('reviewOne').setAttribute('aria-pressed', String(!two));
  button('reviewTwo').setAttribute('aria-pressed', String(two));
  fields.append(
    fieldFigure(
      'Played · ' + actual.lock.typeKey,
      input.rows,
      input.garbage,
      actual.lock.typeKey,
      actual.lock.cells.map((c) => c.y * 10 + c.x),
      p.patterns,
    ),
  );
  try {
    const result = exercise(point, two);
    if (!result) {
      route.textContent =
        p.nextQueueSize < 3
          ? 'No visible line guarantees room for the next spawn.'
          : 'No line this long left the next piece room to spawn.';
      return;
    }
    const { steps, layout } = result;
    if (practice && layout?.wave) {
      play.hidden = false;
      play.textContent = 'Try ' + quantity(layout.wave.rows, 'row');
      icon(play, 'play');
      play.onclick = () => {
        dialog('pressureDialog').close();
        practice(layout, point.cursor);
      };
    }
    for (const [i, step] of steps.entries()) {
      const { type, x, y, rotation, hold } = step.target;
      const name = (i ? 'Then' : 'Best') + ' · ' + (hold ? 'Hold ' : '') + type;
      fields.append(
        fieldFigure(name, step.before, step.garbage, type, cells(type, x, y, rotation), p.patterns),
      );
      const row = document.createElement('p');
      const chip = document.createElement('b');
      chip.textContent = type;
      row.append(chip, describe(step));
      route.append(row);
    }
    if (result.trialSpawn) {
      const note = document.createElement('p');
      note.textContent =
        'Practice tests the ' +
        result.trialSpawn +
        ' spawn, one of the tightest fits left in the bag.';
      route.append(note);
    }
  } catch {
    route.textContent =
      'Could not verify the suggested inputs. You can still visit the recorded position.';
  }
}

function chart(report: PressureReport) {
  const { checked, track, recoveries } = report;
  const single = report.point.two === null;
  text('pressureHorizon', single ? 'Room after one move' : 'Room after two moves');
  element('pressureTimeline').hidden = checked < 2;
  const canvas = element<HTMLCanvasElement>('pressureChart');
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const bars = Math.min(320, checked);
  ctx.clearRect(0, 0, width, height);
  const scale = height / 9;
  const w = width / bars;
  // Long runs use the lowest value within each pixel, so even a one-turn
  // warning remains visible. The slider still reaches every single piece.
  for (let i = 0; i < bars; i++) {
    let low = 7;
    for (let j = Math.floor((i * checked) / bars); j < Math.floor(((i + 1) * checked) / bars); j++)
      low = Math.min(low, track[j]);
    ctx.fillStyle = low < TEST_ROWS ? '#fb8297' : '#54cabb';
    const bar = (low + 1.5) * scale;
    ctx.fillRect(i * w, height - bar, Math.max(1, w - Math.min(w * 0.09, 3)), bar);
  }
  ctx.fillStyle = '#f2faff';
  for (let x = 0; x < width; x += 16) ctx.fillRect(x, height - (TEST_ROWS + 1) * scale, 8, 2);
  canvas.setAttribute(
    'aria-label',
    (single ? 'One' : 'Two') +
      '-move capacity for ' +
      checked +
      ' pieces. Dotted line at six rows. Recovered ' +
      quantity(recoveries, 'time') +
      '.',
  );
}

function story(p: PressurePoint, blind: boolean): string {
  const { actual, previousRise, played, one } = p;
  const before = previousRise ? quantity(previousRise, 'row') + ' rose before this piece. ' : '';
  const after = actual.rise ? quantity(actual.rise, 'row') + ' rose. ' : '';
  const loss =
    actual.status === 'hidden'
      ? 'The piece locked above the field. '
      : actual.status === 'overflow'
        ? 'The stack overflowed. '
        : actual.status === 'blocked'
          ? p.next
            ? 'The next ' + p.next + ' was blocked. '
            : 'The next piece was blocked. '
          : '';
  if (loss) {
    if (actual.status === 'hidden' && blind) return loss + 'The wave schedule was hidden.';
    const needed =
      actual.status === 'hidden' && p.input.warning?.in === 1 ? p.input.warning.rows : actual.rise;
    const save = one !== null && one >= needed;
    return (
      after +
      loss +
      (save
        ? 'Another placement would have kept the game alive.'
        : p.input.queue.length < 4
          ? 'No visible move guaranteed a safe spawn.'
          : 'No legal placement could save this turn.')
    );
  }
  if (actual.status === 'cleared') return after + 'You reached the goal.';
  const gap = one !== null && one >= 0 && played >= 0 ? one - played : 0;
  return (
    before +
    after +
    (gap > 0
      ? 'Another drop could leave room for ' + gap + ' more ' + (gap === 1 ? 'row.' : 'rows.')
      : p.input.queue.length < 4
        ? 'No visible move guaranteed more room.'
        : 'This drop matched the best one-move result.')
  );
}

function present(
  review: Playback,
  p: Preferences,
  report: PressureReport,
  wasm: WasmProbe,
  practice?: Practice,
) {
  const { point, previous, last, checked, danger, recoveries } = report;
  const single = point.two === null;
  element('pressurePair').hidden = single;
  element('pressureDepth').hidden = single;
  const slider = input('pressureTurn');
  slider.max = String(checked);
  const place = (current: PressurePoint) => {
    const { turn, actual, played, one, two } = current;
    slider.value = String(turn);
    const cap = two ?? one!;
    const room =
      cap === -1 ? (p.nextQueueSize < 3 ? 'no guarantee' : 'no safe line') : quantity(cap, 'row');
    const readout = turn + ' / ' + checked + ' · ' + room;
    text('pressureReadout', readout);
    slider.setAttribute('aria-valuetext', 'Piece ' + readout);
    button('weakPoint').setAttribute('aria-pressed', String(turn === point.turn));
    button('safePoint').setAttribute('aria-pressed', String(turn === previous?.turn));
    button('endPoint').setAttribute('aria-pressed', String(turn === last.turn));
    const unsalvageable =
      p.nextQueueSize >= 3 &&
      turn === checked &&
      turn >= 2 &&
      actual.rise > 0 &&
      current.previousRise === 0 &&
      one !== null &&
      one < actual.rise &&
      report.track[turn - 2] < actual.rise;
    const ending = unsalvageable ? ' The move before it was already too late.' : '';
    text(
      'pressureStory',
      'Piece ' + turn + ' · ' + story(current, review.film.mode === 'blind') + ending,
    );
    const value = (n: number | null) =>
      n === null
        ? 'Unknown'
        : n === -1
          ? p.nextQueueSize < 3
            ? 'At risk'
            : 'No spawn'
          : quantity(n, 'row');
    text('recordedCapacity', value(played));
    text('oneCapacity', value(one));
    text('twoCapacity', value(two));
    button('reviewOne').onclick = () => line(current, p, false, practice);
    button('reviewTwo').onclick = () => line(current, p, true, practice);
    line(
      current,
      p,
      !!current.pair && actual.rise === 0 && actual.status === 'playing' && one === played,
      practice,
    );
    const jump = button('jumpToPressure');
    jump.textContent = 'Jump to ' + turn;
    jump.setAttribute('aria-label', 'Jump to piece ' + turn);
    icon(jump, 'back');
    jump.onclick = () => {
      review.seek(current.cursor);
      dialog('pressureDialog').close();
    };
  };
  const trend = danger
    ? 'First below ' +
      TEST_ROWS +
      ' rows at piece ' +
      point.turn +
      '. ' +
      (recoveries ? 'Recovered ' + quantity(recoveries, 'time') + '.' : 'Stayed below six rows.')
    : (single ? 'One move' : 'Two moves') +
      ' could absorb ' +
      TEST_ROWS +
      ' rows at every checkpoint.';
  text(
    'pressureStatus',
    trend + (report.blockedHold ? ' A blocked hold ended the run after the last drop.' : ''),
  );
  chart(report);
  element('pressurePoints').hidden = !previous && point.turn === last.turn;
  button('safePoint').hidden = !previous;
  button('endPoint').hidden = point.turn === last.turn;
  if (previous) {
    text('safePoint', 'Before · ' + previous.turn);
    button('safePoint').onclick = () => place(previous);
  }
  text('weakPoint', (danger ? 'Risk' : 'Closest') + ' · ' + point.turn);
  text('endPoint', 'Last · ' + last.turn);
  button('weakPoint').onclick = () => place(point);
  button('endPoint').onclick = () => place(last);
  slider.oninput = () =>
    place(pressureAt(review.film, slider.valueAsNumber, p.nextQueueSize, wasm));
  place(point);
  const bounds =
    p.nextQueueSize < 3
      ? ' Only visible pieces can play. When the queue ends, every possible spawn must fit.'
      : ' The next piece must fit.';
  text(
    'pressureExplain',
    'With ' +
      quantity(p.nextQueueSize, 'preview') +
      ', test one rise of up to seven rows in place of scheduled waves.' +
      bounds +
      (practice ? ' Try it without a timer. Pause to return to this replay.' : ''),
  );
  element('pressureResult').hidden = false;
}

export function pressureDialog(review: Playback, p: Preferences, practice?: Practice) {
  const previews = review.position.rounds[0].challenge ? PREVIEWS : p.nextQueueSize;
  if (previews !== p.nextQueueSize) p = { ...p, nextQueueSize: previews };
  return scan(
    review,
    previews,
    (report, wasm) => present(review, p, report, wasm, practice),
    () => {
      for (const id of [
        'practicePressure',
        'jumpToPressure',
        'reviewOne',
        'reviewTwo',
        'safePoint',
        'weakPoint',
        'endPoint',
      ]) {
        button(id).onclick = null;
      }
      input('pressureTurn').oninput = null;
      element('pressureFields').replaceChildren();
      element('pressureRoute').replaceChildren();
    },
  );
}
