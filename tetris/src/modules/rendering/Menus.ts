import { drillFor, setup, TWISTS, twistName } from '../logic/Twists';
import type { Layout } from '../logic/Layout';
import type { Highlight } from '../logic/Highlights';
import { highlights, showClip } from './ReplayPanel';
import { resource } from '../wasm/Assets';
import { canCompareDrops } from '../wasm/Landings';
import { canSave } from '../wasm/FindSave';
import { canStudy } from '../wasm/Coach';
import { duel, MODES, survivalMode, type Mode } from '../logic/Pressure';
import { PUZZLES, RESCUES } from '../logic/Puzzles';
import { PREVIEWS } from '../state/GameState';
import { MAX_REPLAY_BYTES, Replay, type Match } from '../logic/Match';
import { GhostRace } from '../logic/GhostRace';
import { guests, type DuelExample } from './DuelDialog';
import { Comparison } from '../logic/Comparison';
import { comparisons, type ComparisonExample } from './ComparisonDialog';
import { digGap } from '../logic/Dig';
import type { Playback } from '../logic/Playback';
import type { Round } from '../logic/Round';
import { newSeed } from '../state/Random';
import { matchesFinish, type Book } from '../state/Records';
import { playStyle, type Preferences } from '../input/Settings';
import { observe, PROFILES, strength, type Profile } from '../wasm/Planner';
import { projectLine, type Proof } from '../wasm/Proof';
import { drawPreview } from './Tiles';
import type { Pilot, Diagnostic } from '../wasm/Pilot';
import { button, dialog, element, input, onDismiss, select, text, time, quantity } from './Dom';
import { GOAL, describe, PLAY_STYLE_LABEL, precise } from './Hud';
import { icon } from './Icons';
import { fieldFigure } from './FieldFigure';
import { cells } from '../wasm/Route';
import { finesse } from '../wasm/Finesse';
import { blindOdds, hintCapacity } from '../wasm/PressureReview';
import { spawnTest, replayTest } from './SpawnTest';

function item<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  label: string | number,
  className = '',
) {
  const el = document.createElement(tag);
  el.textContent = String(label);
  el.className = className;
  return el;
}

export function prepareMenus(): void {
  for (const drill of TWISTS) {
    select('spinDrill').add(new Option(drill.name, drill.piece));
    select('labSource').add(new Option(drill.name, drill.piece));
  }
  for (let i = 1; i <= 30; i++) select('rivalRate').add(new Option(i + ' PPS', String(i)));
  for (const id of ['profile', 'opponent']) {
    for (const [key, label] of Object.entries(PROFILES)) select(id).add(new Option(label, key));
  }
  document.querySelectorAll<HTMLDialogElement>('dialog').forEach((host) => {
    host.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => host.close();
    host.addEventListener('pointerdown', (e) => {
      if (e.target !== host) return;
      const b = host.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        host.close();
    });
  });
}

export function modes(
  game: Match,
  demo: boolean,
  p: Preferences,
  book: Book,
  play: (mode: Mode, seed: number, opponent: Profile, opponentPps: number, setup?: Layout) => void,
) {
  const host = dialog('modeDialog'),
    list = element('modeList'),
    seed = input('seed');
  const other = select('opponent');
  const drill = drillFor(game.layout);
  const spin = select('spinDrill');
  spin.value = drill?.piece ?? 'T';
  const puzzle = select('puzzle');
  const chosenPuzzle = new Map<Mode, number>();
  const current = game.rounds[0].challenge;
  if (current) chosenPuzzle.set(game.mode, current.seed);
  function choosePuzzle(mode: 'clear' | 'rescue') {
    const pack = mode === 'clear' ? PUZZLES : RESCUES;
    const completed = pack.filter(({ seed }) => book.puzzleStatus(seed));
    const solo = completed.filter(({ seed }) => book.puzzleStatus(seed) === 'solo').length;
    puzzle.replaceChildren();
    for (const { seed, number, name, pieces } of pack) {
      const status = book.puzzleStatus(seed);
      const label =
        number + '. ' + name + ' · ' + quantity(pieces, 'piece') + (status ? ' · ' + status : '');
      puzzle.add(new Option(label, String(seed)));
    }
    puzzle.value = String(
      chosenPuzzle.get(mode) ?? pack.find((p) => !book.puzzleStatus(p.seed))?.seed ?? pack[0].seed,
    );
    function progress() {
      const value = Number(puzzle.value);
      chosenPuzzle.set(mode, value);
      const status = book.puzzleStatus(value);
      text(
        'puzzleProgress',
        completed.length +
          ' / ' +
          pack.length +
          ' solved · ' +
          solo +
          ' solo · ' +
          (status === 'solo' ? 'Solved solo' : status ? 'Solved with help' : 'New puzzle'),
      );
    }
    puzzle.onchange = progress;
    progress();
  }
  let mode: Mode = drill ? 'triple' : game.mode === 'lab' ? 'zen' : game.mode;
  let chosen = demo ? String(newSeed()) : String(game.seed);
  other.value = p.opponent;
  const pace = select('rivalRate');
  pace.value = String(p.opponentPps);
  seed.value = chosen;
  list.replaceChildren();
  const update = () => {
    text('modeError', '');
    text('modeInfo', GOAL[mode]);
    list
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    element('opponentRow').hidden = !duel(mode);
    element('spinRow').hidden = mode !== 'triple';
    pace.hidden = mode !== 'rush';
    const challenge = mode === 'clear' || mode === 'rescue';
    element('puzzleRow').hidden = !challenge;
    element('puzzleProgress').hidden = !challenge;
    element('seedRow').hidden = challenge;
    seed.disabled = button('randomSeed').disabled = challenge;
    seed.value = chosen;
    if (mode === 'rescue' || mode === 'clear') choosePuzzle(mode);
    if (host.open) list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  };
  for (const key of [
    'burst',
    'blind',
    'climb',
    'zen',
    'pulse',
    'surge',
    'flood',
    'torrent',
    'dig',
    'deep',
    'sprint',
    'clear',
    'battle',
    'rush',
    'triple',
    'rescue',
  ] as const) {
    const tile = item('button', '', 'mode-tile');
    tile.append(item('strong', MODES[key]), item('span', GOAL[key]));
    tile.dataset.mode = key;
    tile.autofocus = key === mode;
    tile.onclick = () => {
      mode = key;
      update();
    };
    list.append(tile);
  }
  seed.oninput = () => {
    chosen = seed.value;
    text('modeError', '');
  };
  button('randomSeed').onclick = () => {
    chosen = String(newSeed());
    update();
  };
  const go = () => {
    if (
      mode !== 'clear' &&
      mode !== 'rescue' &&
      (!/^\d{1,10}$/.test(seed.value) || Number(seed.value) > 4294967295)
    ) {
      text('modeError', 'Choose a whole number from 0 to 4,294,967,295.');
      seed.focus();
      return;
    }
    host.close();
    const lesson = mode === 'triple' && TWISTS.find((d) => d.piece === spin.value);
    play(
      mode,
      Number(mode === 'clear' || mode === 'rescue' ? puzzle.value : seed.value),
      other.value as Profile,
      Number(pace.value),
      lesson ? setup(lesson) : undefined,
    );
  };
  seed.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go();
    }
  };
  button('chooseGame').onclick = go;
  update();
  return host;
}

export function download(name: string, data: string): void {
  const link = item('a', '');
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.href = url;
  link.download =
    'z-spin-' + name + (name === 'diagnostic' || name.startsWith('position-') ? '.json' : '.zspin');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type Moment =
  | Study
  | {
      kind: 'example' | 'pair' | 'ghost';
      value: string;
    };

// Links open only built-in positions, never a file, URL or personal best.
const moments = new Map<string, Moment>([
  ['#last-drop', { kind: 'ghost', value: 'last' }],
  ['#all-landings', { kind: 'example', value: 'last' }],
  ['#one-in-70', { kind: 'example', value: 'spawn' }],
  ['#two-escapes', { kind: 'pair', value: 'exits' }],
  ['#hold-on-42', { kind: 'pair', value: 'hold' }],
  ['#turn-on-94', { kind: 'pair', value: 'turn' }],
  ['#no-way-down', { kind: 'pair', value: 'ceiling' }],
  ['#four-doors', { kind: 'pair', value: 'doors' }],
  ['#three-turns', { kind: 'pair', value: 'climb' }],
  ['#same-cells', { kind: 'pair', value: 'credit' }],
  ['#save-the-t', { kind: 'pair', value: 'keep' }],
  ['#t-spin', { kind: 'example', value: 'triple' }],
  ['#z-spin', { kind: 'example', value: 'zspin' }],
  ['#cold-clear', { kind: 'example', value: 'cc1' }],
  ['#cold-clear-2', { kind: 'example', value: 'cc2' }],
  ['#twists', { kind: 'example', value: 'five' }],
  ['#piece-614696', { kind: 'example', value: 'flood' }],
]);

// Optional recordings in the offline study kit. A bookmark can identify a
// bundled element and one turn. It cannot supply a path or a replay.
type Study = { kind: 'study'; value: string; turn: number | 'last' };

export function sharedMoment(hash: string): Moment | undefined {
  const found = /^#study\/([0-9a-f]{24})(?:\/(last|[1-9]\d{0,6}))?$/.exec(hash);
  if (!found) return moments.get(hash);
  const tape = document.getElementById('study-' + found[1]);
  if (!(tape instanceof HTMLScriptElement) || tape.type !== 'application/octet-stream') return;
  const turn = found[2] === 'last' ? 'last' : Number(found[2] ?? 1);
  return { kind: 'study', value: tape.textContent ?? '', turn };
}

export function replays(
  match: Match,
  book: Book,
  watch: (
    film: Replay,
    cue?: number | Highlight | DuelExample | 'coach' | 'save' | 'defense' | 'last',
    includeSetup?: boolean,
  ) => void,
  compare: (pair: Comparison, example?: ComparisonExample) => void,
  race?: (film: Replay, ending: boolean) => void,
  initial?: Moment,
) {
  const host = dialog('replayDialog');
  const file = input('fileInput');
  const files = input('pairFiles');
  const recent = element('recentRuns');
  const personal = race ? book.ghosts() : [];
  let selection = 0;
  const current = (id: number) => host.open && file.onchange === read && selection === id;
  const verify = async (data: string, id: number) => {
    if (!current(id)) return;
    try {
      const check = Replay.verify(data);
      for (;;) {
        // Queue the next task before the batch so the timer runs during verification.
        const nextTask = new Promise((resolve) => setTimeout(resolve, 0));
        const deadline = performance.now() + 12;
        let step = check.next();
        while (!step.done && performance.now() < deadline) step = check.next();
        if (step.done) return step.value;
        await nextTask;
        if (!current(id)) return;
      }
    } catch {
      text(
        'replayError',
        'Could not verify this replay. Check the rules version and file contents.',
      );
      return;
    }
  };
  async function showStudy(study: Study) {
    const id = ++selection;
    text('replayError', 'Checking the recording…');
    try {
      const bytes = Uint8Array.from(atob(study.value), (x) => x.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const film = await verify(await new Response(stream).text(), id);
      if (!film || !current(id)) return;
      const turn = study.turn === 'last' ? film.turnCount : study.turn;
      if (!turn || turn > film.turnCount) {
        text('replayError', 'That turn is outside this recording.');
        return;
      }
      host.close();
      watch(film, film.locks[turn - 2] ?? 0);
    } catch {
      if (current(id))
        text('replayError', 'Could not open this recording. Try importing the file.');
    }
  }
  const show = async (data: string, id = ++selection) => {
    text('replayError', 'Checking the recording…');
    const film = await verify(data, id);
    if (!film || !current(id)) return;
    host.close();
    watch(film);
  };
  const locks = match.lockCount;
  text('replayError', '');
  text(
    'currentSummary',
    MODES[match.mode] + ' · ' + quantity(locks, 'piece') + ' · ' + time(match.time, false),
  );
  button('reviewGame').disabled = button('exportGame').disabled = match.actions.length === 0;
  button('reviewGame').onclick = () => {
    host.close();
    watch(Replay.capture(match));
  };
  button('exportGame').onclick = () => {
    const run = match.recording();
    if (run.partial)
      text(
        'replayError',
        run.locks
          ? 'Replay limit reached. The download includes the first ' +
              quantity(run.locks, 'piece') +
              '.'
          : 'Replay limit reached before the first piece locked. The download contains a partial recording.',
      );
    download(match.mode + '-' + match.seed + (run.partial ? '-partial' : ''), run.data);
  };
  recent.replaceChildren();
  for (const r of book.recent) {
    const row = item('div', '', 'replayRow');
    const info = item('span', MODES[r.mode] + ' · ' + quantity(r.locks, 'piece'));
    info.append(item('small', 'Seed ' + r.seed + ' · ' + (r.assisted ? 'Assisted' : 'Manual')));
    if (r.partial)
      info.append(item('small', 'Partial replay. Later moves exceeded the file limit.'));
    if (book.temporary(r))
      info.append(item('small', 'Only in this tab. Save a copy before you leave.'));
    const review = item('button', 'Review'),
      save = item('button', 'Save');
    icon(review, 'film');
    icon(save, 'download');
    review.onclick = () => show(r.data);
    save.onclick = () => download(r.mode + '-' + r.seed + (r.partial ? '-partial' : ''), r.data);
    row.append(info, review, save);
    recent.append(row);
  }
  if (book.recent.length) recent.prepend(item('h3', 'Recent runs on this device'));
  file.value = '';
  button('importGame').onclick = () => file.click();
  const read = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    const id = ++selection;
    text('replayError', '');
    if (f.size > MAX_REPLAY_BYTES) {
      text('replayError', 'Replay files must be 32 MB or smaller.');
      return;
    }
    try {
      const data = await f.text();
      if (current(id)) void show(data, id);
    } catch {
      if (current(id)) text('replayError', 'Could not read that file.');
    }
  };
  file.onchange = read;
  async function example(name: string) {
    const result = await fetch(resource('runs/' + name + '.zspin'));
    if (!result.ok) throw Error('Could not load the example.');
    return result.text();
  }
  element('raceExample').hidden = !race;
  element('coachExample').hidden = !race;
  const showExample = async () => {
    const id = ++selection;
    text('replayError', 'Checking the recording…');
    try {
      const name = select('highlightExample').value;
      if (name === 'cc1' || name === 'cc2') {
        const [first, second] = await Promise.all([
          example(name + '-left'),
          example(name + '-right'),
        ]);
        const film = await verify(first, id);
        if (!film || !current(id)) return;
        const other = await verify(second, id);
        if (!other || !current(id)) return;
        const { seed, starts } = guests[name];
        if (
          [film, other].some(
            (f, i) =>
              f.mode !== 'battle' || f.seed !== seed || !f.ended || f.turnCount <= starts[i],
          )
        )
          throw Error('Missing match');
        host.close();
        watch(film, { guest: name, other });
        return;
      }
      const kind =
        name === 'triple'
          ? 'spin'
          : ['zspin', 'roof', 'five'].includes(name)
            ? 'twist'
            : name === 'combo'
              ? 'combo'
              : 'finish';
      const film = await verify(await example(name), id);
      if (!film || !current(id)) return;
      if (name === 'flood') {
        // This recording starts at the single drop. Let the player choose
        // whether to see the rescue or take over before the first input.
        host.close();
        watch(film);
        return;
      }
      if (name === 'save' || name === 'defense' || name === 'last' || name === 'spawn') {
        host.close();
        watch(film, name === 'spawn' ? 'last' : name);
        return;
      }
      const cue = film.highlights.find(
        (m) => m.kind === kind && (kind !== 'twist' || m.piece === 'Z'),
      );
      if (!cue) throw Error('Missing highlight');
      host.close();
      watch(film, cue, name === 'roof');
    } catch {
      if (current(id)) text('replayError', 'Could not open the highlight. Try another recording.');
    }
  };
  button('showExample').onclick = showExample;
  select('highlightExample').onchange = () => {
    selection++;
    text('replayError', '');
  };
  button('tryCoach').onclick = async () => {
    const id = ++selection;
    text('replayError', 'Checking the recording…');
    try {
      const film = await verify(await example('first'), id);
      if (!film || !current(id)) return;
      host.close();
      watch(film, 'coach');
    } catch {
      if (current(id)) text('replayError', 'Could not open the example. Try a solo recording.');
    }
  };
  const ghost = select('ghostExample');
  const selected = ghost.value;
  const previous = ghost.querySelector('optgroup[data-personal]');
  previous?.remove();
  if (personal.length) {
    const group = item('optgroup', '');
    group.dataset.personal = '';
    group.label = 'Your best finishes';
    for (const run of personal) {
      const outlast = survivalMode(run.mode);
      const mode = run.mode === 'blind' ? 'Blind' : MODES[run.mode];
      const value = outlast ? '#' + run.target : precise(run.target);
      const option = item('option', 'My ' + mode + ' · ' + value);
      option.value = 'my-' + run.mode;
      if (outlast) option.dataset.outlast = '';
      const task = outlast ? 'Survive piece ' + run.target : 'Beat ' + value;
      option.dataset.tip =
        task +
        ' on seed ' +
        run.seed +
        '. Races won’t change your solo best.' +
        (run.temporary ? ' This ghost is only in this tab.' : '');
      group.append(option);
    }
    ghost.prepend(group);
    const last = previous && Array.from(ghost.options).some((o) => o.value === selected);
    ghost.value = last
      ? selected
      : 'my-' + (personal.find((r) => r.mode === match.mode) ?? personal[0]).mode;
  }
  const own = () => personal.find((r) => ghost.value === 'my-' + r.mode);
  const labelGhost = () => {
    const option = ghost.selectedOptions[0];
    text('ghostGoal', option.dataset.tip ?? '');
    const outlast = option.hasAttribute('data-outlast');
    text(
      'tryRace',
      own()
        ? outlast
          ? 'Beat my run'
          : 'Beat my time'
        : outlast
          ? 'Outlast the ghost'
          : 'Race the ghost',
    );
    icon(button('tryRace'), 'flag');
    button('saveGhost').hidden = !own();
  };
  labelGhost();
  ghost.onchange = () => {
    selection++;
    text('replayError', '');
    labelGhost();
  };
  const openGhost = async (save: boolean) => {
    if (!race) return;
    const id = ++selection;
    text('replayError', 'Checking the ghost…');
    try {
      const run = own();
      if (save && !run) return;
      const film = await verify(run ? run.data : await example(ghost.value), id);
      if (!film || !current(id)) return;
      if (run && !matchesFinish(film, run)) {
        text(
          'replayError',
          'This recording does not match the saved finish. Choose another ghost.',
        );
        return;
      }
      if (!GhostRace.available(film)) throw Error('Missing finish');
      if (save && run) {
        text('replayError', '');
        download(run.mode + '-' + run.seed, run.data);
        return;
      }
      host.close();
      race(film, ghost.selectedOptions[0].hasAttribute('data-ending'));
    } catch {
      if (current(id)) text('replayError', 'Could not open the ghost. Try another recording.');
    }
  };
  button('tryRace').onclick = () => void openGhost(false);
  button('saveGhost').onclick = () => void openGhost(true);
  const comparison = select('comparisonExample');
  const labelPair = () => text('comparisonGoal', comparison.selectedOptions[0].dataset.tip ?? '');
  labelPair();
  comparison.onchange = () => {
    selection++;
    text('replayError', '');
    labelPair();
  };
  const both = async (chosen?: File[]) => {
    const id = ++selection;
    if (chosen?.some((f) => f.size > MAX_REPLAY_BYTES)) {
      text('replayError', 'Each replay must be 32 MB or smaller.');
      return;
    }
    if (chosen && chosen.length !== 2) {
      text('replayError', 'Choose two replay files from the same mode and seed.');
      return;
    }
    text('replayError', 'Checking both runs…');
    try {
      const checked: Replay[] = [];
      const lesson = chosen ? undefined : comparisons[comparison.value];
      const files = chosen ?? lesson?.files;
      if (!files) throw Error('Missing comparison');
      for (const file of files) {
        const data = typeof file === 'string' ? await example(file) : await file.text();
        const film = await verify(data, id);
        if (!film || !current(id)) return;
        checked.push(film);
      }
      const pair = new Comparison(checked[0], checked[1], checked[2]);
      host.close();
      compare(pair, lesson);
    } catch (error) {
      if (current(id))
        text(
          'replayError',
          error instanceof Error ? error.message : 'Could not open both recordings.',
        );
    }
  };
  button('exampleCompare').onclick = () => void both();
  button('importPair').onclick = () => files.click();
  files.onchange = () => {
    const chosen = Array.from(files.files ?? []);
    files.value = '';
    if (chosen.length) void both(chosen);
  };
  // Wait for showModal. The normal selection token also protects a player
  // who closes this menu or chooses something else before the read finishes.
  if (initial)
    queueMicrotask(() => {
      if (!current(0)) return;
      if (initial.kind === 'study') void showStudy(initial);
      else if (initial.kind === 'pair') {
        comparison.value = initial.value;
        labelPair();
        void both();
      } else if (initial.kind === 'ghost') {
        ghost.value = initial.value;
        labelGhost();
        void openGhost(false);
      } else {
        select('highlightExample').value = initial.value;
        void showExample();
      }
    });
  // A closed dialog must not retain an old match or its temporary recordings.
  onDismiss(host, () => {
    file.onchange =
      files.onchange =
      ghost.onchange =
      comparison.onchange =
      select('highlightExample').onchange =
        null;
    for (const id of [
      'reviewGame',
      'exportGame',
      'importGame',
      'showExample',
      'tryRace',
      'saveGhost',
      'tryCoach',
      'exampleCompare',
      'importPair',
    ])
      button(id).onclick = null;
    recent.replaceChildren();
  });
  return host;
}

function exchangeTable([left, right]: Match['rounds']): HTMLElement {
  const table = item('table', '', 'exchange');
  table.createCaption().textContent = 'Duel exchange';
  const head = table.createTHead().insertRow();
  for (const name of ['Rows', 'Left', 'Right']) {
    const column = item('th', name);
    column.scope = 'col';
    head.append(column);
  }
  const body = table.createTBody();
  function show(name: string, value: (side: typeof left) => number | string) {
    const row = body.insertRow();
    const label = item('th', name);
    label.scope = 'row';
    row.append(label, item('td', value(left)), item('td', value(right!)));
  }
  show('Attack', (g) => g.stats.attack);
  show('Canceled', (g) => g.stats.canceled);
  show('Sent', (g) => g.stats.sent);
  show('Received', (g) => g.stats.received);
  show('Risen', (g) => g.stats.risen);
  show('Ready', (g) => g.incoming);
  if (left.transit) {
    show('In flight', (g) => g.transit!.total);
    show('Next arrival', (g) => {
      const t = g.transit!;
      return t.next ? t.next.at - t.now + ' ms' : '—';
    });
  }
  return table;
}

function digging(game: Round, root: HTMLElement, host: HTMLDialogElement, review?: Playback) {
  if (!game.dig) return;
  const { gap } = game.dig;
  const end = review ? review.film.seek(review.film.length).rounds[0] : game;
  const list = item('div', '', 'dig-trail');
  list.id = 'digTrail';
  root.append(item('h3', gap ? 'Dig · column ' + (gap.column + 1) : 'Dig complete'));
  if (gap) {
    root.append(
      item(
        'p',
        gap.cover
          ? quantity(gap.cover, 'block') +
              (gap.cover === 1 ? ' covers' : ' cover') +
              ' the gap. Clear ' +
              (gap.cover === 1 ? 'its row' : 'those rows') +
              ' or try a tuck.'
          : 'The arrow marks an open gap. ' +
              (gap.depth === 1 ? 'Keep it clear from above.' : gap.depth + ' rows line up here.'),
      ),
    );
  }
  root.append(
    item(
      'p',
      'Count pieces from the moment a gap reaches the top gray row until it first opens from above.' +
        (review ? ' Choose a gap to revisit its start.' : ''),
    ),
  );
  for (const target of end.dig!.trail) {
    const { start, column, opened, end: finish, dug } = target;
    const open =
      opened === start
        ? 'Open at start'
        : opened !== null
          ? 'Opened in ' + quantity(opened - start, 'piece')
          : finish !== null
            ? 'Tucked through'
            : quantity(end.state.totalPiecesPlaced - start, 'piece') + ' so far';
    const row = review ? item('button', '') : item('div', '');
    const current = game.state.totalPiecesPlaced;
    if (start <= current && (finish === null || finish > current))
      row.setAttribute('aria-current', 'step');
    row.append(
      item('strong', 'Column ' + (column + 1)),
      item('span', open),
      item(
        'small',
        finish !== null
          ? 'Piece ' + finish + ' · ' + quantity(dug, 'row')
          : start
            ? 'After piece ' + start
            : 'First gap',
      ),
    );
    if (review) {
      row.onclick = () => {
        review.seek(start ? review.film.locks[start - 1] : 0);
        host.close();
      };
    }
    list.append(row);
  }
  root.append(list);
}

function hintPlan(
  pilot: Pilot,
  proof: Proof,
  patterns: boolean,
  host: HTMLDialogElement,
  spawn?: ReturnType<typeof spawnTest>,
) {
  const steps = projectLine(proof);
  if (steps.length < 2) return;
  const plan = item('section', '');
  plan.id = 'hintPlan';
  const following = proof.analysis.following;
  const start = following?.step ?? 1;
  const count = following?.count ?? steps.length;
  const order = item('div', '', 'plan-order');
  order.setAttribute('role', 'group');
  order.setAttribute('aria-label', 'Preview a landing');
  const landings = steps.map(({ target }) =>
    cells(target.type, target.x, target.y, target.rotation),
  );
  // A shared scale and floor make it easy to follow rows through a clear.
  const height = Math.min(
    20,
    Math.max(
      6,
      ...steps.map(({ before }, i) => {
        const top = before.findIndex(Boolean);
        return 41 - Math.min(top < 0 ? 40 : top, Math.floor(landings[i][0] / 10));
      }),
    ),
  );
  const detail = item('div', '', 'plan-detail');
  detail.setAttribute('aria-live', 'polite');
  detail.setAttribute('aria-atomic', 'true');
  const labels = steps.map(
    ({ target: t }, i) =>
      start +
      i +
      ' / ' +
      count +
      ' · ' +
      (t.hold ? 'Hold → ' : '') +
      t.type +
      (t.spin ? ' spin' : ''),
  );
  function show(index: number) {
    const step = steps[index],
      { type, lines } = step.target;
    const diagram = fieldFigure(
      labels[index],
      step.before,
      step.garbage,
      type,
      landings[index],
      patterns,
      height,
    );
    const notes = item('div', '');
    const outcome = step.empty
      ? 'All clear'
      : step.twist || step.target.spin
        ? twistName(type, lines)
        : lines
          ? quantity(lines, 'line') + ' cleared'
          : quantity(20 - step.headroom, 'row') + ' high';
    notes.append(item('strong', outcome), item('p', describe(step)));
    const gap = digGap(step.after);
    const effect = gap
      ? 'Column ' + (gap.column + 1) + ' · ' + (gap.cover ? gap.cover + ' above' : 'open')
      : step.dug
        ? 'Last gray row gone'
        : lines && !step.empty
          ? quantity(20 - step.headroom, 'row') + ' high'
          : '';
    if (effect) notes.append(item('small', effect));
    if (lines) {
      // Only surviving cells keep the piece color after the other rows fall.
      const remaining = landings[index].flatMap((id) => {
        const y = Math.floor(id / 10);
        return step.clearedRows.includes(y)
          ? []
          : [id + 10 * step.clearedRows.filter((r) => r > y).length];
      });
      const after = fieldFigure(
        'After clear',
        step.after.rows,
        step.after.garbage,
        type,
        remaining,
        patterns,
        height,
      );
      const canvas = after.querySelector('canvas')!;
      const stack = step.empty
        ? 'the field is empty'
        : quantity(20 - step.headroom, 'row') + ' high';
      canvas.setAttribute(
        'aria-label',
        'After the clear, ' +
          stack +
          (remaining.length ? '. ' + canvas.getAttribute('aria-label') : ''),
      );
      const toggle = item('button', 'After clear', 'plan-result');
      let cleared = false;
      toggle.onclick = () => {
        cleared = !cleared;
        detail.firstElementChild!.replaceWith(cleared ? after : diagram);
        toggle.textContent = cleared ? 'Landing' : 'After clear';
      };
      notes.append(toggle);
    }
    detail.replaceChildren(diagram, notes);
    spawn?.show(
      step.after,
      steps.slice(0, index + 1).map((s) => s.target),
    );
    Array.from(order.children).forEach((b, i) =>
      b.setAttribute('aria-pressed', String(index === i)),
    );
  }
  for (const [i, step] of steps.entries()) {
    const select = item('button', '');
    const shape = item('canvas', '');
    drawPreview(shape, step.target.type, patterns);
    shape.setAttribute('aria-hidden', 'true');
    select.setAttribute(
      'aria-label',
      'Preview ' + labels[i] + ', ' + quantity(step.target.lines, 'line'),
    );
    select.append(item('span', start + i), shape);
    select.onclick = () => show(i);
    order.append(select);
  }
  show(0);
  plan.append(
    item('h3', following ? 'Rest of the plan' : 'The plan · ' + quantity(count, 'piece')),
    order,
    detail,
  );
  const pressure = proof.game.mode === 'blind' || proof.input.warning;
  plan.append(
    item(
      'p',
      'Pick a piece to see where it lands. Play with your controls or press Next for one input.' +
        (pressure ? ' Rising rows end the guide.' : ''),
    ),
  );
  if (!following) {
    const guide = item('button', 'Practice ' + quantity(count, 'piece'), 'assist');
    guide.id = 'followPlan';
    icon(guide, 'step');
    guide.onclick = () => {
      if (pilot.followLine(proof)) host.close();
    };
    plan.append(guide);
  }
  return plan;
}

type BlindOdds = NonNullable<ReturnType<typeof blindOdds>>;

function riskLabel({ lost, total }: BlindOdds) {
  return 'Loss risk ' + Math.round((1000 * lost) / total) / 10 + '%';
}

function riskDetail(odds: BlindOdds) {
  return riskLabel(odds) + ' (' + odds.lost + ' of ' + odds.total + ' outcomes)';
}

function outlook(odds: BlindOdds, picking: boolean) {
  const wave =
    odds.due === 0
      ? 'No wave on this move.'
      : odds.due === 1
        ? 'A wave is due this move.'
        : 'A wave has a 1 in ' + odds.due + ' chance of rising now.';
  const label = item(
    'p',
    (picking ? '' : riskDetail(odds) + '. ') +
      wave +
      ' Risk covers this lock and the next spawn. Each possible timing, size and piece gets equal weight.',
  );
  label.id = 'blindOutlook';
  return label;
}

function landingPicker(pilot: Pilot, patterns: boolean, host: HTMLDialogElement) {
  const list = item('div', '', 'landing-list');
  list.id = 'hintLandings';
  const hints = pilot.hints;
  // Use the same scale and floor on each board, including high positions.
  const top = hints[0].input.rows.findIndex(Boolean);
  const high = Math.min(...hints.flatMap((h) => h.result.lock.cells.map((cell) => cell.y)));
  const height = Math.min(20, Math.max(6, 41 - high, top < 0 ? 0 : 41 - top));
  for (const [i, hint] of hints.entries()) {
    const { input, target, result } = hint;
    const ids = result.lock.cells.map((c) => 10 * c.y + c.x);
    const title =
      (target.hold ? 'Hold ' : '') +
      target.type +
      (target.spin ? ' spin' : result.lock.twist ? ' twist' : '');
    const fig = fieldFigure(title, input.rows, input.garbage, target.type, ids, patterns, height);
    const safe = hintCapacity(hint);
    const cap = item(
      'p',
      safe < 0 ? 'Spawn at risk' : safe === 0 ? 'No spare rows' : quantity(safe, 'row') + ' safe',
      'landing-cap',
    );
    if (safe < 1) cap.classList.add('at-risk');
    const detail = quantity(target.lines, 'line') + ' · ' + quantity(hint.commands.length, 'input');
    const odds = blindOdds(hint);
    const choose = item('button', 'Use move ' + (i + 1));
    choose.setAttribute(
      'aria-label',
      choose.textContent +
        ', ' +
        title +
        ', ' +
        detail +
        ', ' +
        cap.textContent +
        (odds ? ', ' + riskDetail(odds) : ''),
    );
    choose.setAttribute('aria-pressed', String(hint === pilot.ready));
    choose.onclick = () => {
      if (!pilot.selectHint(hint)) return;
      host.close();
    };
    fig.append(cap);
    if (odds) {
      const risk = item('p', riskLabel(odds), 'blind-odds');
      risk.title = riskDetail(odds);
      fig.append(risk);
    }
    fig.append(item('p', detail));
    if (hint.game.dig && result.status !== 'hidden') {
      const gap = digGap(hint);
      const effect = gap
        ? 'Col ' + (gap.column + 1) + ' · ' + (gap.cover ? gap.cover + ' above' : 'open')
        : 'Dig complete';
      fig.append(item('p', effect));
    }
    fig.append(choose);
    list.append(fig);
  }
  return list;
}

function replayJump(review: Playback, host: HTMLDialogElement, compare?: (turn: number) => void) {
  const form = item('form', '', 'replay-jump');
  const { mode, turnCount } = review.film;
  const unit = mode === 'battle' ? 'exchange' : mode === 'rush' ? 'lock' : 'piece';
  const limit = turnCount.toLocaleString('en-US');
  const label = item('label', 'Go to ' + unit);
  const field = item('input', '');
  field.id = label.htmlFor = 'jumpTurn';
  field.inputMode = 'numeric';
  field.autocomplete = 'off';
  field.setAttribute('aria-describedby', 'jumpRange jumpError');
  field.value = String(Math.min(turnCount, review.completedTurns + 1));
  const updateTarget = () => {
    form.classList.toggle('current-turn', field.value === String(review.completedTurns));
  };
  updateTarget();
  field.onfocus = () => field.select();
  const range = item('span', 'of ' + limit);
  range.id = 'jumpRange';
  const before = item('button', 'Before', 'assist');
  before.id = 'jumpBefore';
  const after = item('button', 'After');
  after.id = 'jumpAfter';
  const error = item('span', '');
  error.id = 'jumpError';
  error.setAttribute('role', 'alert');
  form.append(label, range, field, before, after, error);
  const drops = item('button', 'Compare landings', 'wide');
  if (compare && canCompareDrops(review.film)) {
    drops.id = 'compareDrops';
    drops.setAttribute('aria-haspopup', 'dialog');
    form.append(drops);
  }
  field.oninput = () => {
    updateTarget();
    error.textContent = '';
    field.removeAttribute('aria-invalid');
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const raw = field.value.trim();
    const value = Number(raw.replaceAll(',', ''));
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) || value < 1 || value > turnCount) {
      field.setAttribute('aria-invalid', 'true');
      error.textContent = 'Enter a whole number from 1 to ' + limit + '.';
      field.focus();
      field.select();
      return;
    }
    if (e.submitter === drops && compare) {
      host.close();
      compare(value);
      return;
    }
    review.jump(value, e.submitter === after);
    host.close();
    element('field').focus({ preventScroll: true });
    element('well').scrollIntoView({ block: 'nearest' });
  };
  return form;
}

export function analysis(
  match: Match,
  p: Preferences,
  proof: Proof | null,
  pilot: Pilot | null,
  otherFault: Diagnostic | null,
  canPlay: boolean,
  review?: Playback,
  watchExchange?: () => void,
  compare?: (turn: number) => void,
) {
  const host = dialog('analysisDialog'),
    root = element('debugPanelRoot'),
    game = match.rounds[0];
  const stats = game.stats,
    s = game.state;
  root.replaceChildren();
  if (review?.film.turnCount) {
    root.append(replayJump(review, host, compare));
    const turn = review.completedTurns;
    const entry = replayTest(review.film, turn, p.patterns);
    if (entry) {
      if (compare) {
        const inspect = item('button', 'Compare landings on ' + turn, 'wide');
        inspect.setAttribute('aria-haspopup', 'dialog');
        inspect.onclick = () => {
          host.close();
          compare(turn);
        };
        entry.querySelector('.spawn-body')!.append(inspect);
      }
      root.append(entry);
    }
  }
  if (review?.film.mode === 'battle' && review.film.turnCount && watchExchange) {
    const both = item('button', 'Watch both boards', 'wide');
    both.id = 'watchExchange';
    icon(both, 'film');
    both.onclick = () => {
      host.close();
      watchExchange();
    };
    root.append(both);
  }
  if (review && review.film.highlights.length) {
    const list = item('div', '', 'clip-list');
    highlights(list, review.film);
    list.onclick = (e) => showClip(review, e.target, host);
    root.append(
      item('h3', 'Highlights'),
      item('p', 'Open a setup, then press Play to watch it. Shift + ← or → steps one input.'),
      list,
    );
  }
  const metrics = (items: [string, string | number][]) => {
    const list = item('dl', '');
    for (const [name, value] of items) {
      const row = item('div', '');
      row.append(item('dt', name), item('dd', value));
      list.append(row);
    }
    root.append(list);
  };
  const last = game.last;
  for (const fault of [pilot?.fault, otherFault]) {
    if (!fault) continue;
    const report = item('button', 'Save diagnostic');
    report.onclick = () =>
      download(
        'diagnostic',
        JSON.stringify(
          fault,
          (_, value) => (ArrayBuffer.isView(value) ? Array.from(value as Uint16Array) : value),
          2,
        ),
      );
    root.append(
      item('h3', fault.side ? 'Opponent engine stopped' : 'Engine stopped'),
      item('p', fault.message),
      report,
    );
  }
  if (proof) {
    const { analysis: a, result } = proof;
    const style = proof.input.finish
      ? 'The one-piece solver'
      : a.profile === 'NineZeroRecovery'
        ? '9–0 recovery'
        : PLAY_STYLE_LABEL[a.profile];
    const locked = last?.index === result.index;
    const move = result.label || result.lock.typeKey + ' placement';
    root.append(
      item('h3', (locked ? 'Played' : 'Suggested') + ' · ' + move),
      item('p', describe(proof)),
    );
    if (a.lesson)
      root.append(
        item(
          'p',
          'Escape ' +
            a.lesson.step +
            ' of ' +
            a.lesson.count +
            '. Use the controls or press Next for one input. Close the hint to try your own route.',
        ),
      );
    if (a.recovery) root.append(item('p', 'Switched to digging. ' + a.recovery + '.'));
    if (a.guided)
      root.append(
        item('p', 'The route follows your latest input. Search totals are from the original hint.'),
      );
    const picking = !locked && pilot?.ready === proof && pilot.hintCount > 1;
    if (!locked && pilot?.purpose === 'hint' && pilot.ready === proof) {
      const spawn =
        survivalMode(proof.game.mode) && result.status !== 'hidden'
          ? spawnTest(proof.input, result.index, p.patterns)
          : undefined;
      const plan = a.line && hintPlan(pilot, proof, p.patterns, host, spawn);
      if (plan) root.append(plan);
      else spawn?.show(proof, [proof.target]);
      if (spawn) root.append(spawn.panel);
      const odds = blindOdds(proof);
      if (odds) root.append(outlook(odds, picking));
    }
    if (picking) {
      root.append(
        item('h3', 'Choose a landing'),
        item(
          'p',
          'After clears, safe rows leave room for any possible next piece. We check up to seven.',
        ),
        landingPicker(pilot, p.patterns, host),
        item('p', 'Choose a move to change the hint. The piece stays put until you play.'),
      );
    }
    const finish = a.finish;
    const escape = a.escape;
    if (finish?.status === 'solved' || escape) {
      const steps = escape?.steps ?? finish!.steps;
      const heading = (escape ? 'Escape in ' : 'All clear in ') + quantity(steps.length, 'piece');
      root.append(
        item('h3', heading),
        item(
          'p',
          'Each picture shows the landing before rows disappear. The engine checks the field again after every drop.',
        ),
      );
      const line = item('div', '', escape ? 'clear-line escape-line' : 'clear-line');
      for (const [i, step] of steps.entries()) {
        const { type, x, y, rotation, lines } = step.target;
        const ids = cells(type, x, y, rotation);
        const top = step.before.findIndex(Boolean);
        const height = escape
          ? 20
          : Math.min(20, Math.max(5, top < 0 ? 0 : 41 - top, 41 - Math.floor(ids[0] / 10)));
        const label = i + 1 + '. ' + type + (lines ? ' · ' + quantity(lines, 'line') : '');
        const fig = fieldFigure(label, step.before, step.garbage, type, ids, p.patterns, height);
        fig.append(item('p', describe(i ? step : proof)));
        line.append(fig);
      }
      root.append(line);
      if (escape)
        metrics([
          ['Incoming', quantity(escape.rows, 'row')],
          ['Fits after both', quantity(escape.capacity, 'row')],
          ['Time', a.ms.toFixed(1) + ' ms'],
        ]);
      else if (finish)
        metrics([
          ['Positions', finish.nodes],
          ['Reused', finish.reused],
          ['Time', a.ms.toFixed(1) + ' ms'],
        ]);
    } else {
      if (finish) {
        const why =
          finish.status === 'pressure'
            ? 'Incoming rows limit the search.'
            : finish.status === 'interrupted'
              ? 'The search reached its limit.'
              : 'No all clear fits the visible pieces within this search.';
        root.append(
          item(
            'p',
            why +
              (a.preparing
                ? ' All clear is setting up a compact field for a later finish.'
                : ' Survival chose the next placement.'),
          ),
        );
      }
      root.append(
        item(
          'p',
          (finish && !a.preparing ? 'Survival' : style) +
            ' checked ' +
            a.expanded.toLocaleString('en-US') +
            ' placements in ' +
            a.ms.toFixed(1) +
            ' ms.' +
            (a.deduced
              ? ' Six pieces have appeared in this bag. Only ' + a.deduced + ' remains.'
              : '') +
            (a.reused ? ' It reused ' + a.reused.toLocaleString('en-US') + ' evaluations.' : '') +
            (a.continuation
              ? ' It compared ' +
                a.continuation.contenders +
                ' first moves across ' +
                a.continuation.scenarios +
                ' hypothetical queues, up to ' +
                a.continuation.depth +
                ' extra pieces each.'
              : a.forecast
                ? a.preparing
                  ? ' The engine checked which future pieces could fit. Those placements still need a legal route.'
                  : ' The choice averages the next bag draw.'
                : '') +
            (a.interrupted
              ? ' The clock stopped the search partway through the next comparison.'
              : '') +
            (!a.depth ? ' No move guaranteed the next spawn.' : ''),
        ),
      );
      metrics([
        ['Depth', a.depth],
        ['Width', a.width],
        ['Inputs', proof.commands.length],
        ['Hidden', a.rejected.hidden],
        ['Blocked', a.rejected.blocked],
        ['Pressure', a.rejected.pressure],
      ]);
    }
    if (!picking && a.candidates.length > 1) {
      root.append(item('h3', 'Candidate landings'));
      for (const target of a.candidates) {
        const row = item('div', '', 'move-row');
        row.append(
          item('b', (target.hold ? 'Hold ' : '') + target.type),
          item(
            'span',
            'Pivot (' + target.x + ', ' + target.y + ') · ' + target.rotation * 90 + '°',
          ),
          item(
            'span',
            (target === proof.target ? '✓ ' : '') +
              (target.spin
                ? 'Spin · '
                : target.twist || (target === proof.target && proof.result.lock.twist)
                  ? 'Twist · '
                  : '') +
              quantity(target.lines, 'line'),
          ),
        );
        root.append(row);
      }
      root.append(item('p', 'Pivots use column 0 on the left and row 39 at the floor.'));
    }
  } else if (last) {
    root.append(
      item(
        'h3',
        'Piece ' +
          last.index +
          ' · ' +
          (last.lock.twist
            ? twistName(last.lock.typeKey, last.lock.clearedRows.length)
            : last.label || last.lock.typeKey + ' placement'),
      ),
      item(
        'p',
        'Locked at (' +
          last.lock.x +
          ', ' +
          last.lock.y +
          '). ' +
          last.lock.scoreDelta +
          ' lock points. ' +
          quantity(last.rise, 'row') +
          ' rose.',
      ),
    );
  } else if (canPlay)
    root.append(item('p', 'Choose Get hint to inspect a suggested move before playing it.'));
  else if (review && !game.dig)
    root.append(item('p', 'Step forward to review a placement or take over to try your own.'));
  digging(game, root, host, review);
  if (proof && pilot?.last === proof && pilot.timing) {
    const t = pilot.timing;
    const ms = (v: number) => v.toFixed(1) + ' ms';
    root.append(
      item('h3', 'Move timing'),
      item(
        'p',
        t.fallback
          ? 'Played the first verified route.'
          : t.interrupted
            ? 'Played the last completed search layer.'
            : t.late
              ? 'A late answer arrived before the first input.'
              : 'The chosen move was ready on time.',
      ),
    );
    metrics([
      ['First route', ms(t.firstMs)],
      ['Chosen route', ms(t.chosenMs)],
      ['Checks', ms(t.verificationMs)],
      ['Target lock', ms(t.targetMs)],
      ['Actual lock', ms(t.lockMs)],
      ['Fallbacks', pilot.fallbacks + ' / ' + pilot.decisions],
    ]);
  }
  const percent = (value: number, total: number) =>
    total ? Math.round((100 * value) / total) + '%' : '—';
  const profile = playStyle(p, match.mode);
  if (profile === 'Right' || profile === 'NineZero' || profile === 'Center') {
    const center = profile === 'Center';
    const well = center ? game.technique.center : game.technique.right;
    root.append(
      item('h3', PROFILES[profile] + ' · column ' + (center ? 7 : 10)),
      item(
        'p',
        'Open well counts drops that leave a clear path above the garbage. Quad share counts lines cleared with a vertical I in that column.',
      ),
    );
    metrics([
      ['Open well', percent(well.open, s.totalPiecesPlaced)],
      ['Best run', well.longest],
      ['Quad share', percent(well.quads * 4, s.totalLinesCleared)],
    ]);
  } else if (profile === 'Spin') {
    const { tees, spins } = game.technique;
    root.append(
      item('h3', 'Spin conversion'),
      item('p', 'How often a T piece cleared lines with a spin.'),
    );
    metrics([
      ['T pieces', tees],
      ['Spin clears', stats.spins],
      ['Converted', percent(stats.spins, tees)],
      ['Singles', spins[0]],
      ['Doubles', spins[1]],
      ['Triples', spins[2]],
    ]);
  }
  const { twists } = game.technique;
  if (profile === 'Twist' || twists.total) {
    const { Z, S, J, L, I } = twists.byPiece;
    root.append(
      item('h3', 'Twist clears'),
      item(
        'p',
        'Rotate into a gap that blocks movement in all four directions and clear a line. These twists earn normal line points.',
      ),
    );
    metrics([
      ['Twists', twists.total],
      ['Two or more lines', twists.multi],
      ['Triples', twists.triples],
      ['Z-spins', Z],
      ['S-spins', S],
      ['J-spins', J],
      ['L-spins', L],
      ['I-spins', I],
    ]);
  }
  if (profile === 'Combo') {
    root.append(
      item('h3', 'Clear streaks'),
      item(
        'p',
        'Each piece that clears at least one line extends the streak. A piece without a clear ends it.',
      ),
    );
    metrics([
      ['Current', s.comboCount],
      ['Best', stats.maxCombo],
    ]);
  }
  if (profile === 'Sprint') {
    root.append(
      item('h3', 'Sprint pace'),
      item(
        'p',
        'Each piece brings four cells. Clearing 40 rows needs at least 400 cells, or 100 pieces.',
      ),
    );
    metrics([
      ['Lines', s.totalLinesCleared + ' / 40'],
      ['Pieces', s.totalPiecesPlaced],
    ]);
    if (proof?.analysis.sprintFinish)
      root.append(
        item(
          'p',
          'The search found a finish in ' +
            quantity(proof.analysis.depth, 'piece') +
            ' from the suggested position.',
        ),
      );
  }
  if (profile === 'Finesse' || profile === 'Sprint') {
    const inputs = game.technique.inputs;
    const placed = s.totalPiecesPlaced;
    root.append(
      item('h3', 'Finesse'),
      item(
        'p',
        'Each accepted command counts once, including repeats, wall shifts, holds and hard drops. Automatic falls and locks are free.',
      ),
    );
    metrics([
      ['Per piece', placed ? (inputs.total / placed).toFixed(2) : '—'],
      ['2 or fewer', percent(inputs.short, placed)],
      ['4 or more', percent(inputs.long, placed)],
      ['Descents', inputs.descents],
      ['Commands', inputs.total],
      ['Pieces', placed],
    ]);
  }
  if (last && (profile === 'Finesse' || profile === 'Sprint' || s.humanKeyPresses)) {
    const plan = finesse(match);
    if (plan) {
      const { before, commands, used, clock } = plan;
      const { typeKey: type, x, y, rotation } = last.lock;
      const ids = cells(type, x, y, rotation);
      const top = before.findIndex(Boolean);
      const height = Math.min(
        20,
        Math.max(5, top < 0 ? 0 : 41 - top, 41 - Math.floor(ids[0] / 10)),
      );
      const figure = fieldFigure(
        'Piece ' + plan.index,
        before,
        new Uint16Array(40),
        type,
        ids,
        p.patterns,
        height,
      );
      const saved = used - commands.length;
      const panel = item('div', '', 'turn-guide'),
        tips = item('div', '');
      tips.append(
        item(
          'strong',
          clock
            ? 'Without gravity'
            : saved > 0
              ? 'Save ' + quantity(saved, 'command')
              : 'Shortest route',
        ),
        item('p', describe(plan)),
        item(
          'p',
          quantity(used, 'command') +
            ' played. Same cells in ' +
            commands.length +
            (plan.spin ? ' with a T-spin.' : '.') +
            (clock ? ' The clock helped on this turn.' : ''),
        ),
      );
      panel.append(figure, tips);
      root.append(panel);
    }
  }
  root.append(item('h3', review ? 'Totals so far' : 'Run totals'));
  metrics([
    ['Quads', stats.quads],
    ['T-spins', stats.spins],
    ['All clears', stats.perfect],
    ['Rows dug', stats.dug],
    ['Best combo', stats.maxCombo],
    ['Best B2B', stats.maxB2B],
    ['Attack', stats.attack],
    ['Inputs', s.totalKeyPresses],
    ['Late plans', pilot?.late ?? '—'],
  ]);
  if (match.rounds[1]) {
    root.append(
      exchangeTable(match.rounds),
      item(
        'p',
        game.transit
          ? 'Received includes rows in flight. Only ready rows can be canceled. A clear delays the rise.'
          : 'Attacks cross after both sides place a piece. A clear delays the rise.',
      ),
    );
  }
  button('addRows').hidden = !canPlay || match.mode !== 'zen';
  text('analyseNow', pilot?.purpose === 'hint' && pilot.ready ? 'Back to hint' : 'Get hint');
  icon(button('analyseNow'), 'bulb');
  button('analyseNow').disabled = !canPlay;
  const coach = !!review && canStudy(review.film);
  button('reviewFinishes').hidden = !coach;
  button('reviewSave').hidden = !review || !canSave(review.film);
  button('analyseNow').hidden = coach;
  const copy = button('copyMove');
  copy.disabled = !proof && game.status !== 'playing';
  copy.textContent = 'Copy position';
  icon(copy, 'copy');
  copy.onclick = async () => {
    const input = proof?.input ?? observe(game, game.challenge ? PREVIEWS : p.nextQueueSize);
    const policy = proof?.analysis.profile ?? profile;
    const data = JSON.stringify(
      {
        mode: match.mode,
        profile: policy,
        search:
          proof?.analysis.search ??
          strength(policy, p.quality, match.mode, p.profile, input.queue.length - 1),
        observation: {
          ...input,
          rows: [...input.rows],
          queue: [...input.queue],
          garbage: [...input.garbage],
        },
        analysis: proof?.analysis,
        selected: proof?.target,
        commands: proof?.commands,
      },
      (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Uint16Array) : v),
    );
    try {
      await navigator.clipboard.writeText(data);
      copy.textContent = 'Copied';
      icon(copy, 'check');
    } catch {
      download('position-' + match.seed, data);
      copy.textContent = 'Saved position';
    }
  };
  onDismiss(host, () => {
    copy.onclick = null;
    root.replaceChildren();
  });
  return host;
}
