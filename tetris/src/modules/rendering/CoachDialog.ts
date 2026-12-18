import type { Preferences } from '../input/Settings';
import { FINISHES, type Finish } from '../logic/Finish';
import type { Layout } from '../logic/Layout';
import type { Side } from '../logic/Match';
import { duel } from '../logic/Pressure';
import type { Playback } from '../logic/Playback';
import { replayScan } from './ReplayScan';
import { lessonAt, reviewFinishes, type CoachReport } from '../wasm/Coach';
import type { WasmFinishes } from '../wasm/Finishes';
import { cells } from '../wasm/Route';
import { button, dialog, element, quantity, select, text } from './Dom';
import { fieldFigure } from './FieldFigure';
import { describe } from './Hud';

const scan = replayScan('coach', reviewFinishes);
type Practice = (layout: Layout, cursor: number) => void;

function duelTip(
  { rise, canceled, sent }: NonNullable<ReturnType<typeof lessonAt>['trade']>,
  incoming: number,
) {
  let effect;
  if (canceled && sent) effect = 'This move cancels ' + canceled + ' and sends ' + sent + '.';
  else if (canceled) effect = 'This move cancels ' + quantity(canceled, 'row') + '.';
  else if (sent) effect = 'This move sends ' + quantity(sent, 'row') + '.';
  else
    effect = incoming ? 'This clear delays incoming rows for a turn.' : 'This clear sends no rows.';
  return (rise ? quantity(rise, 'row') + ' rose. ' : '') + effect;
}

function present(
  review: Playback,
  p: Preferences,
  report: CoachReport,
  wasm: WasmFinishes,
  practice?: Practice,
) {
  const { film } = review;
  const panel = dialog('coachDialog');
  const filter = select('coachGoal');
  const fields = element('coachFields');
  const prev = button('coachPrev'),
    next = button('coachNext');
  const choice = button('coachTry');
  const { checked, skipped, turns } = report;
  const paired = duel(film.mode);
  const label = (side: Side) => (paired ? (side ? 'Right · ' : 'Left · ') : '');
  const sides: Side[] = paired ? [0, 1] : [0];
  const summary =
    'Checked ' +
    quantity(checked, 'piece') +
    (paired ? ' across both boards' : '') +
    '.' +
    (skipped ? ' Skipped ' + skipped + ' after manual board changes.' : '');
  const kinds = sides.flatMap((side) =>
    (Object.keys(FINISHES) as Finish[])
      .map((goal) => ({
        side,
        goal,
        list: turns[goal].filter((point) => (typeof point === 'number' ? 0 : point.side) === side),
      }))
      .filter((option) => option.list.length),
  );
  if (!kinds.length) {
    text('coachStatus', summary + ' No other one-piece finish was available with these previews.');
    return;
  }
  text('coachStatus', paired ? summary : summary + ' Try a different clear on the same board.');
  filter.replaceChildren(
    ...kinds.map(
      ({ side, goal, list }) =>
        new Option(
          label(side) + FINISHES[goal] + ' · ' + list.length,
          (side ? 'right-' : '') + goal,
        ),
    ),
  );
  let index = 0;
  function show(at: number) {
    const { side, goal, list } = kinds[filter.selectedIndex];
    index = (at + list.length) % list.length;
    const lesson = lessonAt(film, p.nextQueueSize, list[index], goal, wasm);
    const { turn, trade, input, played, target, layout, commands } = lesson;
    text('coachTurn', label(side) + 'Piece ' + turn + ' · ' + (index + 1) + ' of ' + list.length);
    prev.disabled = next.disabled = list.length === 1;
    const old = played.cells.map(({ x, y }) => y * 10 + x);
    const ids = cells(target.type, target.x, target.y, target.rotation);
    const top = input.rows.findIndex(Boolean);
    const high = Math.min(...old, ...ids, top === -1 ? 40 : top);
    const height = Math.min(20, Math.max(7, 42 - high));
    const figure = (label: string, kind: typeof target.type, points: number[]) =>
      fieldFigure(label, input.rows, input.garbage, kind, points, p.patterns, height);
    fields.replaceChildren(
      figure('Played · ' + played.typeKey, played.typeKey, old),
      figure((target.hold ? 'Hold for ' : 'Try ') + target.type, target.type, ids),
    );
    const tip = target.twist
      ? 'Turn the ' +
        target.type +
        ' into the gap. It must be trapped on all four sides when you drop.'
      : target.spin
        ? 'Rotate into the final position. Drop without moving again.'
        : goal === 'perfect'
          ? 'Fill the gaps so every row clears together.'
          : 'Slide the vertical I into the four open cells.';
    text('coachTip', trade ? duelTip(trade, input.incoming) : tip);
    text(
      'coachNote',
      trade
        ? tip + ' Practice tests just the clear.'
        : paired
          ? 'Practice starts when the piece appears. The other board and incoming attacks stay in the replay.'
          : 'One drop, before any new rows arrive. A different clear can cost you a useful piece.' +
            (practice ? ' Pause or finish to return to the replay.' : ''),
    );
    element<HTMLDetailsElement>('coachDetails').open = false;
    text('coachRoute', describe({ commands }));
    button('coachJump').onclick = () => {
      review.seek(lesson.cursor);
      panel.close();
    };
    choice.hidden = !practice;
    choice.onclick = () => {
      panel.close();
      practice?.(layout, lesson.cursor);
    };
  }
  const nearest = () => {
    const { side, list: items } = kinds[filter.selectedIndex];
    const cursor = review.position.rounds[side]!.state.totalPiecesPlaced + 1;
    const i = items.findIndex((t) => (typeof t === 'number' ? t : t.turn) >= cursor);
    show(i < 0 ? items.length - 1 : i);
  };
  filter.onchange = nearest;
  prev.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  nearest();
  element('coachResult').hidden = false;
}

export function coachDialog(review: Playback, p: Preferences, practice?: Practice) {
  return scan(
    review,
    p.nextQueueSize,
    (report, wasm) => present(review, p, report, wasm, practice),
    () => {
      for (const id of ['coachTry', 'coachJump', 'coachNext', 'coachPrev'])
        button(id).onclick = null;
      select('coachGoal').onchange = null;
      element('coachFields').replaceChildren();
    },
  );
}
