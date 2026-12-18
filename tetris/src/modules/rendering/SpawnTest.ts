import type { Kind } from '../state/GameState';
import type { Observation, Target } from '../wasm/Protocol';
import type { Replay } from '../logic/Match';
import { forecast, recordedSpawn, testRise } from '../wasm/Spawn';
import { element, quantity } from './Dom';
import { tile } from './Tiles';
import { entryPath } from '../wasm/Route';
import { describe } from './Hud';

type Field = { rows: Uint16Array; garbage: Uint16Array };
type Result = ReturnType<typeof testRise>;

function draw(
  canvas: HTMLCanvasElement,
  field: Field,
  kind: Kind,
  result: Result,
  rise: number,
  patterns: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const size = canvas.width / 10;
  const { overflow, cells, blocked } = result;
  // Normally show the raised board with one hidden row. For an overflow
  // show the top seven rows before they rise, with the cut marked instead.
  const cut = overflow ? rise : 1;
  const top = overflow ? 20 : 19 + rise;
  ctx.fillStyle = '#080f24';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let j = 0; j < 8; j++) {
    const row = top + j;
    for (let x = 0; x < 10; x++) {
      const bit = 1 << x;
      if ((j > 0 || overflow) && field.rows[row] & bit) {
        tile(ctx, field.garbage[row] & bit ? 'rock' : 'wall', x * size, j * size, size);
      } else {
        ctx.fillStyle = '#354662';
        ctx.fillRect(x * size, j * size, 2, 2);
      }
    }
  }
  ctx.fillStyle = overflow ? '#ff536e38' : '#bac6df16';
  ctx.fillRect(0, 0, canvas.width, cut * size);
  ctx.fillStyle = overflow ? '#ff8398' : '#75edfb';
  ctx.fillRect(0, cut * size - 2, canvas.width, 4);
  if (overflow) return;
  for (const id of cells) {
    const x = (id % 10) * size,
      y = (Math.floor(id / 10) - 19) * size;
    if (!blocked.includes(id)) tile(ctx, kind, x, y, size, patterns);
    else {
      ctx.fillStyle = '#98183d';
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 8);
      ctx.lineTo(x + size - 8, y + size - 8);
      ctx.moveTo(x + size - 8, y + 8);
      ctx.lineTo(x + 8, y + size - 8);
      ctx.stroke();
    }
  }
}

// Describe the actual occupied cells even without seeing the diagram.
function landed(field: Field, kind: Kind, ids: number[], rise: number) {
  const rows = new Map<number, number[]>();
  for (const id of ids) {
    const row = Math.floor(id / 10);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row)!.push((id % 10) + 1);
  }
  let lines = 0;
  const parts = [];
  for (const [row, x] of rows) {
    const mask = x.reduce((m, c) => m | (1 << (c - 1)), field.rows[row + rise]);
    if (mask === 1023) lines++;
    parts.push('row ' + (row - 19) + (x.length === 1 ? ', column ' : ', columns ') + x.join(', '));
  }
  return {
    label: kind + ' landing. ' + parts.join('. ') + '.',
    summary: lines ? 'Clears ' + quantity(lines, 'line') + '.' : 'Lands without clearing.',
  };
}

function columns(ids: number[]) {
  return ids
    .filter((id) => id >= 200)
    .map((id) => (id % 10) + 1)
    .join(', ');
}

export function spawnTest(input: Observation, first: number, patterns: boolean) {
  const chart = inspector(patterns);
  return {
    panel: chart.panel,
    show(field: Field, path: Pick<Target, 'hold'>[]) {
      const draws = forecast(input, path);
      const source = input.warning
        ? 'Scheduled rise · +' + draws.rise + '.'
        : 'Hypothetical rise. No earlier waves assumed.';
      chart.show(field, draws, 'Piece ' + (first + path.length - 1), source);
    },
  };
}

// The recorded piece is highlighted only after a completed move. The puzzle
// in Four doors deliberately withholds it so all shapes get equal billing.
export function replayTest(film: Replay, turn: number, patterns: boolean, lesson = false) {
  const recorded = recordedSpawn(film, turn);
  if (!recorded) return;
  const { actual, rise, status } = recorded;
  const chart = inspector(patterns);
  const title = lesson
    ? undefined
    : status === 'blocked'
      ? 'Blocked at spawn'
      : status === 'overflow'
        ? 'Overflow'
        : undefined;
  const context = lesson ? 'B · T-spin double on ' + turn : 'After piece ' + turn;
  const draw = lesson
    ? 'Try all four pieces.'
    : actual
      ? 'Next piece · ' + actual + '.'
      : 'No piece entered. Try a smaller rise.';
  chart.show(
    recorded,
    recorded,
    context,
    'Recorded rise · +' + rise + '. ' + draw,
    lesson ? undefined : actual,
    title,
  );
  return chart.panel;
}

// Compare the same incoming piece on both fields before advancing the replay.
// Switching fields restores the actual rise and draw on that side.
export function ceilingTest(a: Replay, b: Replay, turn: number, patterns: boolean) {
  const left = recordedSpawn(a, turn);
  const right = recordedSpawn(b, turn);
  if (!left?.actual || !right?.actual) return;
  const fields = [left, right];
  const chart = inspector(patterns);
  const sides = document.createElement('div');
  sides.className = 'spawn-side';
  sides.setAttribute('role', 'group');
  sides.setAttribute('aria-label', 'Field to test');
  const labels = ['A · Slide', 'B · Turn'];
  const buttons = labels.map((label, i) => {
    const option = document.createElement('button');
    option.textContent = label;
    option.onclick = () => select(i);
    return option;
  });
  function select(i: number) {
    for (const [j, button] of buttons.entries())
      button.setAttribute('aria-pressed', String(i === j));
    const field = fields[i];
    chart.show(
      field,
      field,
      labels[i][0] + ' · Piece ' + turn,
      'Recorded · +' + field.rise + ' rows, then ' + field.actual + '.',
      field.actual,
      'Can the ' + field.actual + ' land?',
    );
  }
  sides.append(...buttons);
  chart.panel.querySelector('.spawn-body')!.prepend(sides);
  select(0);
  return chart.panel;
}

function inspector(patterns: boolean) {
  const template = element<HTMLTemplateElement>('spawnTemplate');
  const panel = template.content.firstElementChild!.cloneNode(true) as HTMLDetailsElement;
  const label = panel.querySelector('summary span')!;
  const adjust = panel.querySelector<HTMLElement>('.spawn-adjust')!;
  const [less, more, reset] = Array.from(adjust.querySelectorAll('button'));
  const draws = panel.querySelector<HTMLElement>('.spawn-draws')!;
  const canvas = panel.querySelector('canvas')!;
  const count = panel.querySelector('[role=status] strong')!;
  const note = panel.querySelector('p')!;
  const path = panel.querySelector<HTMLElement>('.spawn-path')!;
  const toggle = panel.querySelector<HTMLButtonElement>('.spawn-view')!;
  let prove: () => void;
  panel.ontoggle = () => {
    if (panel.open) {
      prove();
      panel.scrollIntoView({ block: 'nearest' });
    }
  };

  function show(
    field: Field,
    { kinds, rise: expected }: ReturnType<typeof forecast>,
    context: string,
    caption: string,
    initial?: Kind,
    title?: string,
  ) {
    let rise = expected;
    const start = initial ? kinds.indexOf(initial) : 0;
    if (initial && kinds.length > 1) reset.setAttribute('aria-label', 'Reset rise and piece');
    let selected = start;
    const options = kinds.map((_, i) => {
      const button = document.createElement('button');
      button.onclick = () => {
        selected = i;
        paint();
      };
      return button;
    });
    draws.replaceChildren(...options);
    draws.hidden = options.length === 1;
    panel.querySelector('small')!.textContent = caption + ' Tested without Hold.';
    function paint() {
      const tests = kinds.map((k) => testRise(field.rows, k, rise));
      const check = tests[selected];
      const kind = kinds[selected];
      const original = rise === expected && (!initial || selected === start);
      if (title) panel.querySelector('summary b')!.textContent = original ? title : 'What if?';
      label.textContent = context + ' · +' + rise;
      // Keep keyboard focus on the control that just reached a limit.
      less.setAttribute('aria-disabled', String(rise === 0));
      more.setAttribute('aria-disabled', String(rise === 7));
      reset.setAttribute('aria-disabled', String(original));
      adjust.querySelector('strong')!.textContent = '+' + quantity(rise, 'row');
      for (const [i, b] of options.entries()) {
        b.setAttribute('aria-pressed', String(selected === i));
        b.setAttribute(
          'aria-label',
          kinds[i] +
            (tests[i].fits
              ? ' fits'
              : check.overflow
                ? ' cannot enter after overflow'
                : ' blocked'),
        );
        b.textContent = kinds[i] + (tests[i].fits ? ' ✓' : ' ×');
        b.classList.toggle('miss', !tests[i].fits);
      }
      const fits = tests.filter((t) => t.fits).length;
      const many = kinds.length > 1;
      const state = kind + (check.fits ? ' fits' : ' is blocked');
      const outcome = check.overflow
        ? 'Stack overflows'
        : many
          ? fits + ' of ' + tests.length + ' fit'
          : state;
      const reason = check.overflow
        ? 'Before the rise, tiles above the red line would cross the ceiling. The game ends before spawn.'
        : check.fits
          ? 'Room at the ceiling in columns ' + columns(check.cells) + '.'
          : (check.blocked.length === 1 ? 'Blocked column ' : 'Blocked columns ') +
            columns(check.blocked) +
            '.';
      count.textContent = outcome;
      const description = (many && check.fits ? state + '. ' : '') + reason;
      const base =
        (check.overflow ? outcome : state) + ' with ' + quantity(rise, 'row') + ' added. ' + reason;
      count.classList.toggle('miss', !check.fits);
      // The entry verdict, including blocked columns, must be ready before
      // the details element opens. Its toggle event is a later task.
      note.textContent = description;
      canvas.setAttribute('aria-label', base);
      draw(canvas, field, kind, check, rise, patterns);
      path.textContent = '';
      path.hidden = toggle.hidden = true;
      toggle.onclick = null;
      // Search only the first time this selection is shown.
      prove = () => {
        if (!check.fits || !path.hidden) return;
        const proof = entryPath(field.rows, kind, rise);
        path.hidden = false;
        path.classList.toggle('miss', !proof);
        path.textContent = proof ? 'Land in view · ' + describe(proof) : 'No visible landing.';
        const ids = proof?.landing;
        // The cutaway ends after seven visible rows. Never clip a piece,
        // show the identical pose twice or guess where a new gap will be.
        if (!ids || ids[3] >= 270 || ids.every((id, i) => id === check.cells[i])) return;
        const end = landed(field, kind, ids, rise);
        toggle.hidden = false;
        toggle.textContent = 'Show landing';
        let final = false;
        toggle.onclick = () => {
          final = !final;
          note.textContent = final ? kind + ' in place. ' + end.summary : description;
          canvas.setAttribute('aria-label', final ? end.label + ' ' + end.summary : base);
          toggle.textContent = final ? 'Show entry' : 'Show landing';
          draw(canvas, field, kind, final ? { ...check, cells: ids } : check, rise, patterns);
        };
      };
      if (panel.open) prove();
    }
    less.onclick = () => {
      if (!rise) return;
      rise--;
      paint();
    };
    more.onclick = () => {
      if (rise === 7) return;
      rise++;
      paint();
    };
    reset.onclick = () => {
      if (initial) selected = start;
      rise = expected;
      paint();
    };
    paint();
  }
  return { panel, show };
}
