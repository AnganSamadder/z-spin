import { setup, TWISTS } from '../logic/Twists';
import { TETROMINO_KEYS } from '../../constants';
import { fromPosition, readLayout, type Layout } from '../logic/Layout';
import { Match } from '../logic/Match';
import type { Preferences } from '../input/Settings';
import { PREVIEWS } from '../state/GameState';
import { observe } from '../wasm/Planner';
import { button, dialog, element, input, quantity, select, text } from './Dom';
import { download } from './Menus';
import { drawPreview } from './Tiles';

interface Drawing {
  rows: number[];
  garbage: number;
}

function editor(host: HTMLDialogElement, change: () => void) {
  const grid = element('labGrid');
  const heading = host.querySelector('.lab-heading');
  const history: Drawing[] = [];
  let field: Drawing;
  let cursor = 190;
  const cells = Array.from({ length: 200 }, (_, i) => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.tabIndex = cursor === i ? 0 : -1;
    cell.onfocus = () => {
      cells[cursor].tabIndex = -1;
      cursor = i;
      cell.tabIndex = 0;
    };
    cell.onclick = (e) => {
      if (e.detail) return; // Pointer strokes already began on pointerdown.
      remember();
      paint(i, !filled(i));
    };
    return cell;
  });
  grid.replaceChildren(...cells);
  grid.onkeydown = (e) => {
    const x = cursor % 10;
    const next =
      e.key === 'ArrowUp'
        ? cursor - 10
        : e.key === 'ArrowDown'
          ? cursor + 10
          : e.key === 'ArrowLeft' && x > 0
            ? cursor - 1
            : e.key === 'ArrowRight' && x < 9
              ? cursor + 1
              : e.key === 'Home'
                ? cursor - x
                : e.key === 'End'
                  ? cursor - x + 9
                  : null;
    if (next !== null) {
      e.preventDefault();
      const target = cells[next];
      if (!target) return;
      // Native focus scrolling can lag a keypress behind in WebKit.
      // Move only the dialog and leave pointer strokes undisturbed.
      target.focus({ preventScroll: true });
      const cell = target.getBoundingClientRect();
      const top = host.getBoundingClientRect().top + host.clientTop;
      const start = Math.max(top, heading?.getBoundingClientRect().bottom ?? top);
      const end = top + host.clientHeight;
      if (cell.top < start) host.scrollTop -= Math.ceil(start - cell.top);
      else if (cell.bottom > end) host.scrollTop += Math.ceil(cell.bottom - end);
    }
  };

  const filled = (i: number) => !!(field.rows[Math.floor(i / 10)] & (1 << i % 10));
  function drawRow(y: number) {
    const gray = y >= 20 - field.garbage;
    for (let x = 0; x < 10; x++) {
      const i = 10 * y + x;
      const cell = cells[i];
      cell.className = gray ? 'gray' : '';
      cell.setAttribute('aria-pressed', String(filled(i)));
      cell.setAttribute(
        'aria-label',
        'Column ' +
          (x + 1) +
          ', row ' +
          (20 - y) +
          ' from bottom' +
          (gray ? (filled(i) ? ', move gap here' : ', gap') : filled(i) ? ', block' : ', empty'),
      );
    }
  }
  function refresh() {
    for (let y = 0; y < 20; y++) drawRow(y);
    text('grayCount', quantity(field.garbage, 'gray row'));
    button('addGray').disabled = !!field.rows[0];
    button('removeGray').disabled = field.garbage === 0;
    button('undoDraw').disabled = !history.length;
  }
  function remember() {
    if (history.length >= 64) history.shift();
    history.push({ rows: [...field.rows], garbage: field.garbage });
    button('undoDraw').disabled = false;
    change();
  }
  function paint(i: number, fill: boolean) {
    const y = Math.floor(i / 10);
    const bit = 1 << i % 10;
    const old = field.rows[y];
    field.rows[y] = y >= 20 - field.garbage ? 1023 ^ bit : fill ? old | bit : old & ~bit;
    drawRow(y);
    button('addGray').disabled = !!field.rows[0];
  }
  function at(e: PointerEvent) {
    const b = grid.getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) * 10) / b.width);
    const y = Math.floor(((e.clientY - b.top) * 20) / b.height);
    return x >= 0 && x < 10 && y >= 0 && y < 20 ? 10 * y + x : -1;
  }
  let stroke: { id: number; fill: boolean; last: number } | null = null;
  grid.onpointerdown = (e) => {
    if (e.button !== 0 || stroke) return;
    const i = at(e);
    if (i < 0) return;
    e.preventDefault();
    grid.setPointerCapture(e.pointerId);
    cells[i].focus({ preventScroll: true });
    stroke = { id: e.pointerId, fill: !filled(i), last: i };
    remember();
    paint(i, stroke.fill);
  };
  grid.onpointermove = (e) => {
    if (stroke?.id !== e.pointerId) return;
    const next = at(e),
      last = stroke.last;
    stroke.last = next;
    if (next < 0 || last === next) return;
    if (last < 0) {
      paint(next, stroke.fill);
      return;
    }
    // A fast swipe can skip browser events between adjacent cells.
    const x = last % 10,
      y = Math.floor(last / 10);
    const dx = (next % 10) - x,
      dy = Math.floor(next / 10) - y;
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    for (let k = 1; k <= n; k++) {
      paint(Math.round(x + (dx * k) / n) + 10 * Math.round(y + (dy * k) / n), stroke.fill);
    }
  };
  grid.onlostpointercapture = (e) => {
    if (e.pointerId === stroke?.id) stroke = null;
  };
  button('undoDraw').onclick = () => {
    const prior = history.pop();
    if (prior) {
      field = prior;
      change();
      refresh();
    }
  };
  button('addGray').onclick = () => {
    if (field.rows[0]) return;
    remember();
    field.rows.shift();
    field.rows.push(1023 ^ (1 << (9 + field.garbage * 7) % 10));
    field.garbage++;
    refresh();
  };
  button('removeGray').onclick = () => {
    if (!field.garbage) return;
    remember();
    field.rows.pop();
    field.rows.unshift(0);
    field.garbage--;
    refresh();
  };
  return {
    set(layout: Layout) {
      history.length = 0;
      field = { rows: [...layout.rows], garbage: layout.garbage };
      refresh();
    },
    get: () => field,
  };
}

export function boardLab(current: Match, settings: Preferences, begin: (m: Match) => void) {
  const host = dialog('labDialog'),
    source = select('labSource'),
    task = select('labTask');
  const hold = select('labHold'),
    queue = input('labQueue'),
    seed = input('labSeed');
  const height = select('labHeight'),
    interval = select('labInterval');
  const pasted = element<HTMLTextAreaElement>('labInput');
  const preview = element('labPreviews');
  const error = (value: unknown) =>
    text('labError', value instanceof Error ? value.message : String(value));
  const changed = () => {
    source.value = 'custom';
    error('');
  };
  const drawing = editor(host, changed);
  const switchPane = (pane: 'draw' | 'setup') => {
    host.dataset.pane = pane;
    button('labDraw').setAttribute('aria-pressed', String(pane === 'draw'));
    button('labSetup').setAttribute('aria-pressed', String(pane === 'setup'));
    host.scrollTop = 0;
  };
  button('labDraw').onclick = () => switchPane('draw');
  button('labSetup').onclick = () => switchPane('setup');
  button('labContinue').onclick = () => {
    switchPane('setup');
    button('labSetup').focus();
  };
  switchPane('draw');
  if (hold.options.length === 1) {
    for (const kind of TETROMINO_KEYS) hold.add(new Option(kind, kind));
    for (let n = 1; n <= 7; n++) height.add(new Option(quantity(n, 'row'), String(n)));
    for (let n = 1; n <= 15; n++) interval.add(new Option(quantity(n, 'piece'), String(n)));
  }
  function opening() {
    preview.replaceChildren();
    for (const letter of queue.value.toUpperCase()) {
      const kind = TETROMINO_KEYS.find((k) => k === letter);
      if (!kind) continue;
      const shape = document.createElement('canvas');
      drawPreview(shape, kind, settings.patterns);
      preview.append(shape);
    }
  }
  function challenge() {
    element('labWave').hidden = task.value !== 'waves' && task.value !== 'rescue';
    text('labWhen', task.value === 'waves' ? 'Every' : 'After');
  }
  function showPaste(open: boolean) {
    element('pastePanel').hidden = !open;
    button('pastePosition').setAttribute('aria-expanded', String(open));
    if (open) pasted.focus();
  }
  const currentSeed = current.seed;
  function load(layout: Layout) {
    drawing.set(layout);
    seed.value = String(currentSeed);
    queue.value = layout.queue;
    hold.value = layout.hold ?? '';
    task.value = layout.task;
    height.value = String(layout.wave?.rows ?? 4);
    interval.value = String(layout.wave?.in ?? 8);
    error('');
    showPaste(false);
    opening();
    challenge();
  }
  const original = current.layout;
  const live = current.rounds[0];
  const option = (value: string) =>
    source.querySelector<HTMLOptionElement>('option[value="' + value + '"]')!;
  option('current').disabled = live.status !== 'playing';
  option('opening').hidden = !original;
  option('custom').disabled = true;
  source.value = original ? 'opening' : live.status === 'playing' ? 'current' : 'empty';
  const preset = () => {
    const drill = TWISTS.find((d) => d.piece === source.value);
    if (drill) load(setup(drill));
    else if (source.value === 'opening' && original) load(original);
    else if (source.value === 'current') {
      load(
        fromPosition(observe(live, live.challenge ? PREVIEWS : settings.nextQueueSize), original),
      );
    } else if (source.value === 'triple' || source.value === 'rescue') {
      const start = new Match(source.value, 1);
      const layout = fromPosition(observe(start.rounds[0], 5));
      load(source.value === 'triple' ? { ...layout, task: 'spin3' } : layout);
      seed.value = String(start.seed);
    } else {
      const well = source.value === 'well';
      const rows = Array(20).fill(0);
      const wall = source.value === 'wall';
      if (well || wall) rows.fill(511, -4);
      load(
        readLayout({
          rows,
          garbage: well ? 4 : 0,
          queue: well ? 'I' : 'T',
          hold: null,
          task: well ? 'dig' : wall ? 'spin1' : 'free',
        }),
      );
    }
  };
  source.onchange = preset;
  preset();
  for (const control of [hold, queue, height, interval, seed, task]) control.oninput = changed;
  queue.oninput = () => {
    changed();
    opening();
  };
  task.onchange = challenge;
  pasted.value = '';
  button('pastePosition').onclick = () => showPaste(element('pastePanel').hidden);
  button('loadPosition').onclick = () => {
    try {
      const data = JSON.parse(pasted.value);
      load(fromPosition(data?.observation ?? data?.input ?? data));
      source.value = 'custom';
      pasted.value = '';
      source.focus();
    } catch (e) {
      error(e instanceof SyntaxError ? 'Paste the JSON from Copy position.' : e);
    }
  };
  function use(save: boolean) {
    try {
      if (!/^\d{1,10}$/.test(seed.value) || Number(seed.value) > 4294967295) {
        throw Error('Choose a seed from 0 to 4,294,967,295.');
      }
      const layout = readLayout({
        ...drawing.get(),
        hold: hold.value || null,
        queue: queue.value.toUpperCase(),
        task: task.value,
        wave: element('labWave').hidden
          ? undefined
          : { in: Number(interval.value), rows: Number(height.value) },
      });
      const match = new Match('lab', Number(seed.value), Infinity, layout);
      if (save) {
        download('board-' + seed.value, match.export());
        text('labNote', 'Open this board in Replays, then choose Play from here.');
        error('');
      } else {
        host.close();
        begin(match);
      }
    } catch (e) {
      error(e);
    }
  }
  button('playLab').onclick = () => use(false);
  button('saveLab').onclick = () => use(true);
  text('labNote', 'Pieces start at spawn. Scores reset. No gravity or personal records.');
  host.scrollTop = 0;
  return host;
}
