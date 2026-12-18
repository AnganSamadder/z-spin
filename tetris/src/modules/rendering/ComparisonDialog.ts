import {
  BOARD_WIDTH_BLOCKS as width,
  LOGICAL_BOARD_HEIGHT_BLOCKS as height,
} from '../../constants';
import { cells } from '../wasm/Route';
import type { Preferences } from '../input/Settings';
import { type Comparison, TurnClock } from '../logic/Comparison';
import { Playback } from '../logic/Playback';
import { GhostRace } from '../logic/GhostRace';
import { MODES } from '../logic/Pressure';
import type { Save } from '../wasm/FindSave';
import { measureStyles, watchStyles } from './StyleDialog';
import type { StyleTrial } from '../wasm/StyleMatch';
import { moves } from './Hud';
import { button, dialog, element, input, onDismiss, quantity, select, text } from './Dom';
import { GameRenderer } from './GameRenderer';
import { icon } from './Icons';
import { ceilingTest, replayTest } from './SpawnTest';

export type ComparisonExample = {
  files: [string, string] | [string, string, string];
  title: string;
  question: string;
  labels: [string, string];
  explain?: (at: number) => string;
};

export const comparisons: Record<string, ComparisonExample> = {
  hold: {
    files: ['first', 'second'],
    title: 'One hold, +22 pieces',
    question: 'On piece 42, B swaps for J and drops it on the right.',
    labels: ['A · Original', 'B · J on right'],
  },
  exits: {
    files: ['tuck55', 'hold55', 'last'],
    title: 'Two ways out',
    question: 'Piece 55 · Use the I now or hold it?',
    labels: ['A · Turn the I', 'B · Hold the I'],
    explain: exitLesson,
  },
  turn: {
    files: ['left', 'right'],
    title: 'One T, two endings',
    question: 'Piece 94 · Which turn survives piece 102?',
    labels: ['A · Turn left', 'B · Turn right'],
    explain: turnLesson,
  },
  ceiling: {
    files: ['ceiling-slide', 'ceiling-turn'],
    title: 'No way down',
    question: 'Piece 337 · Two ways to clear a line. Which leaves a way in for J?',
    labels: ['A · Slide', 'B · Turn'],
    explain: ceilingLesson,
  },
  doors: {
    files: ['wave-single', 'wave-spin'],
    title: 'Four doors',
    question: 'Piece 71 · Five rows coming. Z or S?',
    labels: ['A · Play Z', 'B · Hold Z'],
    explain: doorsLesson,
  },
  climb: {
    files: ['climb-hold', 'climb-wall'],
    title: 'Three pieces left',
    question: 'Piece 166 · Hold the T or play it now?',
    labels: ['A · Hold T', 'B · Play T'],
    explain: climbLesson,
  },
  credit: {
    files: ['tap', 'twice'],
    title: 'Same four cells',
    question: 'Which landing earns the spin?',
    labels: ['A · Drop', 'B · Turn twice'],
    explain: spinLesson,
  },
  keep: {
    files: ['spend', 'keep'],
    title: 'Save the T?',
    question: 'Piece 93 · Can you finish in 100?',
    labels: ['A · Spend T', 'B · Keep T'],
    explain: sprintLesson,
  },
};

type Options = {
  trial?: StyleTrial;
  again?: () => void;
  example?: ComparisonExample;
  challenge?: (view: Playback) => void;
  attempt?: (view: Playback) => void;
  save?: Save;
  retry?: (turn: number) => void;
};

// The active piece can be swapped on the first input. Read the actual lock
// from a separate position, including its pre-clear coordinates.
function landing(view: Playback, index: number) {
  const end = view.film.locks[index];
  if (end === undefined) return;
  const event = view.film.seek(end).rounds[0].last;
  if (!event || event.index !== index + 1) return;
  const { typeKey: type, x, y, rotation } = event.lock;
  return { type, x, y, rotation };
}

function describe({ type, x, y, rotation }: NonNullable<Save['played']>) {
  const places = cells(type, x, y, rotation).map(
    (id) => 'column ' + ((id % width) + 1) + ', row ' + (height - Math.floor(id / width)),
  );
  return ' ' + type + ' outline from the bottom. ' + places.join('. ') + '.';
}

function turnLesson(at: number) {
  if (at < 93) return 'The boards are identical until piece 94.';
  if (at < 94)
    return 'The outlines show both turns. Step forward to see which one leaves more room.';
  if (at < 97) return 'Both cleared one row and left eight free. Watch the next wave on piece 97.';
  if (at < 101)
    return 'After five rows rose on piece 97, A had twice as much room. Watch the gap on B.';
  if (at < 102) return 'One Z before the wave. Where can B clear two rows?';
  return 'A needed one more row. B slid the Z left and cleared two, enough to survive.';
}

function ceilingLesson(at: number) {
  if (at < 336) return 'Both games start with the same 336 pieces.';
  if (at < 337) return 'Slide the T to the right wall or turn it left first? Watch the ceiling.';
  if (at < 338) return 'Six rows rose. J fits on both sides. Check which one lets it land in view.';
  if (at < 339) return 'One landing out of 51 on B. A half turn slips the J into place.';
  if (at < 340) return 'The I buys one last piece. Can you find room for S?';
  return 'From this fork, every path ends by 340. Try to match B.';
}

function doorsLesson(at: number) {
  if (at < 70) return 'Both players make the same moves for 70 pieces.';
  if (at < 71) return 'Five rows on 72. Take a line with Z or hold for S?';
  if (at < 72) return 'A has five free rows. All 51 replies lose. Watch the T on B.';
  if (at < 74) return 'B spins for two lines. Test all four possible draws below.';
  return 'Two more pieces. Can you get past 74?';
}

function climbLesson(at: number) {
  if (at < 165) return 'The same moves build both fields through piece 165.';
  if (at < 166) return 'Six rows rise on 168. Which side will still be playing?';
  if (at < 167) return 'B turns the T at the right wall and clears one line.';
  if (at < 168) return 'A has more room. Watch column seven on B.';
  if (at < 171) return 'The I clears three lines. After the rise B has one row to spare.';
  return 'B lasted three more pieces. Try to keep going past 171.';
}

function exitLesson(at: number) {
  if (at < 54) return 'Both players follow the same moves through piece 54.';
  if (at < 55) return 'A drops low and turns. B swaps for the O. Watch the top row.';
  if (at < 56)
    return 'Seven rows rise. A clears a line. B clears none. Both have one row to spare.';
  if (at < 57) return 'Both clear a line with Z. B still has the I.';
  if (at < 58) return 'B uses the I. A has three rows of breathing room, B has two.';
  if (at < 63) return 'Which field will have more room after piece 63?';
  return 'A has three free rows. B has six. Try either escape against the original loss.';
}

function sprintLesson(at: number) {
  if (at < 92) return 'The two runs play the same first 92 pieces.';
  if (at < 93) return '36 lines. Use the T now or slide the L left?';
  if (at < 96) return 'A leads by a line. B still has the T.';
  if (at < 98) return 'B fits the Z into the gap. Watch where the next I goes.';
  if (at < 99) return 'Two pieces left for a perfect finish. Where could the T go?';
  if (at < 100)
    return 'The T-spin leaves a square hole on the right. Drop the O to clear both rows.';
  if (at < 101) return 'B finishes on 100 with an empty board. A still needs one line.';
  return 'A finished in 100 on 22 of 30 possible pairs. B did it on 28.';
}

function spinLesson(at: number) {
  if (at < 1) return 'Both routes put the T on the same four cells. Step forward to see how.';
  if (at < 2) return 'Hold brings out the T. Turn it to the left.';
  if (at < 3) return 'Now bring it down without locking.';
  if (at < 4) return 'Both pieces are in place. Can you still turn?';
  if (at < 5) return 'A locks. B turns 180° and slips two rows lower.';
  if (at < 6) return 'B turns 180° again and kicks back up two rows. Lock it here.';
  return 'B earns 100 extra points. It turned with three corners blocked, then locked in place.';
}

export function compareRuns(
  pair: Comparison,
  settings: Preferences,
  open: (view: Playback) => void,
  { example, challenge, attempt, save, retry, trial, again }: Options,
) {
  const panel = dialog('comparisonDialog');
  panel.classList.toggle('guided', !!example?.explain);
  panel.classList.toggle('trial', !!trial);
  panel.classList.remove('exchanges');
  element('pairTools').hidden = !trial;
  const split = button('pairSplit');
  const finish = button('pairFinish');
  const start = (pair.split ?? 1) - 1;
  const { firstEnd } = pair;
  const stop = new AbortController();
  const { signal } = stop;
  const measure = trial ? measureStyles(trial, draw, signal) : undefined;
  if (again)
    button('pairAgain').addEventListener(
      'click',
      () => {
        panel.close();
        again();
      },
      { signal },
    );
  // At the fork, offer a shortcut to the original losing piece. When
  // scrubbing the escape, practice the next lock on that board instead.
  const practice = button('pairGuide');
  const guideTurn = () =>
    Math.floor(pair.at) <= start ? firstEnd : Math.min(pair.limit, Math.floor(pair.at) + 1);
  const film = pair.ghost ?? pair.left.film;
  const doors = example === comparisons.doors;
  const ceiling = example === comparisons.ceiling;
  const testTurn = ceiling ? start + 1 : firstEnd;
  const compareRise =
    doors || ceiling || example === comparisons.turn || example === comparisons.climb;
  const sprint = example === comparisons.keep;
  const credit = example === comparisons.credit;
  const clock = credit ? new TurnClock([pair.left, pair.right], true) : pair;
  const canRace = !save && challenge && pair.split !== null && GhostRace.canStart(film, pair.split);
  practice.hidden = credit ? !attempt : save ? !retry || save.turn === firstEnd : !canRace;
  if (!practice.hidden)
    practice.addEventListener(
      'click',
      () => {
        panel.close();
        if (credit) {
          clock.seek(0);
          attempt?.(pair.right);
        } else if (save) retry?.(guideTurn());
        else if (canRace) {
          if (pair.ghost) {
            const retry = new Playback(pair.ghost);
            retry.jump(start + 1);
            challenge(retry);
          } else {
            pair.seek(start);
            challenge(pair.left);
          }
        }
      },
      { signal },
    );
  text(
    'pairTitle',
    trial ? 'Style match' : save ? 'One way out' : (example?.title ?? 'Compare runs'),
  );
  const info = trial
    ? 'Strong · 5 previews'
    : (example?.question ??
      (pair.split
        ? 'The first different input comes on piece ' + pair.split + '.'
        : 'Both runs use the same input sequence.'));
  text(
    'pairInfo',
    save
      ? 'Piece ' +
          save.turn +
          ' · ' +
          save.target.type +
          ' · ' +
          save.route.map((c) => moves[c].replaceAll(' ', '\u00a0')).join(' → ')
      : MODES[film.mode] + ' · Seed ' + film.seed + ' · ' + info,
  );
  const wave = save?.wave;
  const reason =
    wave && wave.before < wave.rows
      ? 'A had room for ' +
        wave.before +
        ' of ' +
        quantity(wave.rows, 'row') +
        '. B made room for ' +
        wave.after +
        '.'
      : save && !save.played
        ? 'A ran out of room on hold.'
        : 'The outlines show both landings.';
  text(
    'pairNote',
    save
      ? reason +
          ' B survived through piece ' +
          pair.limit +
          '. Seed ' +
          film.seed +
          ' · ' +
          quantity(settings.nextQueueSize, 'preview')
      : 'Both runs step by piece. Open either replay to take over here.',
  );
  text('pairOpenA', retry && save ? 'Try piece ' + save.turn : 'Open replay A');
  text('pairOpenB', save ? 'Study the move' : 'Open replay B');
  split.hidden = pair.split === null;
  split.textContent = credit ? 'Before' : trial ? 'Split · ' + pair.split : 'Before ' + pair.split;
  finish.textContent = credit
    ? 'After'
    : trial
      ? 'End · ' + pair.limit
      : (save ? 'Loss · ' : pair.ghost ? 'End · ' : 'First end · ') + firstEnd;

  function setup(id: 'A' | 'B', view: Playback, label: string) {
    const outline = save
      ? id === 'A'
        ? save.played
        : save.target
      : pair.split
        ? landing(view, start)
        : undefined;
    const description = outline ? describe(outline) : '';
    const blockedHold = save && !save.played && id === 'A';
    const display = blockedHold ? { ...settings, ghostPieceEnabled: false } : settings;
    const renderer = new GameRenderer(element('pair' + id));
    const result = element('pair' + id + 'Result');
    text('pair' + id + 'Name', label);
    button('pairOpen' + id).addEventListener(
      'click',
      () => {
        panel.close();
        if (retry && save && id === 'A') {
          retry(save.turn);
          return;
        }
        if (save && id === 'B') pair.seek(start);
        open(view);
      },
      { signal },
    );
    return () => {
      const g = view.position.rounds[0];
      const s = g.state;
      const locks = s.totalPiecesPlaced;
      const action = credit && view.cursor ? view.film.inputAt(view.cursor - 1) : undefined;
      const stats = credit
        ? locks
          ? s.score + ' points'
          : action
            ? moves[action[3]]
            : 'Ready'
        : measure
          ? measure(g)
          : sprint
            ? s.totalLinesCleared + ' lines · Hold ' + (s.heldTetromino?.typeKey ?? '–')
            : compareRise && locks === testTurn && g.last?.rise
              ? 'Needed ' + g.last.rise + ' · Had ' + g.last.headroom
              : wave && locks === firstEnd
                ? 'Needed ' + wave.rows + ' · Had ' + (id === 'A' ? wave.before : wave.after)
                : (g.stats.risen ? g.stats.dug + ' dug' : s.totalLinesCleared + ' lines') +
                  ' · ' +
                  g.headroom +
                  ' free';
      const hint = (credit ? locks === 0 : Math.floor(pair.at) === start) ? outline : undefined;
      renderer.render(g, display, performance.now(), hint, false);
      result.hidden = view.cursor < view.film.length || (!!trial && !view.position.ended);
      if (!result.hidden)
        result.textContent = credit
          ? g.last?.lock.spin
            ? 'T-spin'
            : 'Single'
          : !view.position.ended
            ? save || pair.ghost
              ? 'Alive at ' + locks
              : 'End of replay'
            : (g.status === 'cleared' ? 'Clear in ' : 'Out at ') + locks;
      text('pair' + id + 'Stats', stats);
      renderer.canvas.setAttribute(
        'aria-label',
        label +
          ', ' +
          locks +
          ' pieces. ' +
          stats +
          '. Hold ' +
          (s.heldTetromino?.typeKey ?? 'empty') +
          '. Active ' +
          (s.currentTetromino?.typeKey ?? 'none') +
          '.' +
          (hint ? description : ''),
      );
    };
  }
  const labels = trial
    ? watchStyles(trial)
    : save
      ? [save.played ? 'A · Original' : 'A · Blocked hold', 'B · Escape']
      : (example?.labels ?? ['Replay A', 'Replay B']);
  const a = setup('A', pair.left, labels[0]);
  const b = setup('B', pair.right, labels[1]);
  const test = ceiling
    ? ceilingTest(pair.left.film, pair.right.film, testTurn, settings.patterns)
    : doors
      ? replayTest(pair.right.film, testTurn, settings.patterns, true)
      : undefined;
  if (test) {
    panel.append(test);
    onDismiss(panel, () => test.remove());
  }
  function draw() {
    a();
    b();
    if (test) {
      test.hidden = clock.at < testTurn;
      if (test.hidden) test.open = false;
    }
    if (example?.explain) text('pairNote', example.explain(clock.at));
    if (trial)
      text(
        'pairNote',
        pair.at === pair.limit
          ? 'Press play to watch from the start. Open either replay to take over.'
          : pair.split
            ? 'First different input on piece ' + pair.split + '. Both runs step by piece.'
            : 'Both styles played the same moves.',
      );
    if (!practice.hidden)
      text(
        'pairGuide',
        credit
          ? 'Try the spin'
          : save
            ? 'Practice B from piece ' + guideTurn()
            : pair.ghost
              ? 'Try piece ' + pair.split
              : 'Beat A from piece ' + pair.split,
      );
  }
  const redraw = transport(clock, draw, stop);
  split.addEventListener(
    'click',
    () => {
      clock.seek(start);
      redraw();
    },
    { signal },
  );
  finish.addEventListener(
    'click',
    () => {
      clock.seek(trial || credit ? clock.limit : firstEnd);
      redraw();
    },
    { signal },
  );
  return panel;
}

export function transport(
  pair: TurnClock,
  paint: () => void,
  stop: AbortController,
  exchange = false,
) {
  const panel = dialog('comparisonDialog');
  const { signal } = stop;
  const timeline = input('pairTimeline');
  const play = button('pairPlay');
  const caption = exchange ? 'duel' : 'both runs';
  const label = exchange ? 'exchange' : 'both runs';
  const unit = pair.byInput ? 'Input' : exchange ? 'Exchange' : 'Piece';
  if (pair.byInput) {
    const speed = select('pairSpeed');
    const old = speed.value;
    speed.setAttribute('aria-label', 'Inputs per second');
    speed.value = '1';
    for (const o of Array.from(speed.options)) o.textContent = o.value + ' / s';
    signal.addEventListener(
      'abort',
      () => {
        speed.value = old;
        speed.setAttribute('aria-label', 'Comparison pieces per second');
        for (const o of Array.from(speed.options)) o.textContent = o.value + ' PPS';
      },
      { once: true },
    );
  }
  timeline.setAttribute(
    'aria-label',
    pair.byInput ? 'Comparison input' : exchange ? 'Duel exchange' : 'Comparison piece',
  );
  button('pairPrevious').setAttribute('aria-label', 'Step ' + label + ' back');
  button('pairNext').setAttribute('aria-label', 'Step ' + label + ' forward');
  let frame = 0,
    last = 0;
  let wasPlaying: boolean | undefined;
  function draw() {
    paint();
    if (wasPlaying !== pair.playing) {
      wasPlaying = pair.playing;
      icon(play, pair.playing ? 'pause' : 'play');
      play.setAttribute('aria-label', (pair.playing ? 'Pause ' : 'Play ') + caption);
    }
    button('pairPrevious').disabled = pair.at === 0;
    button('pairNext').disabled = pair.at === pair.limit;
    timeline.value = String(Math.floor(pair.at));
    text('pairCount', timeline.value + ' / ' + pair.limit);
    timeline.setAttribute('aria-valuetext', unit + ' ' + timeline.value + ' of ' + pair.limit);
  }
  function tick(now: number) {
    if (!panel.open || signal.aborted || !pair.playing) return;
    pair.update(Math.max(0, Math.min(now - last, 120)), Number(select('pairSpeed').value));
    last = now;
    draw();
    if (pair.playing) frame = requestAnimationFrame(tick);
  }
  function toggle() {
    pair.toggle();
    cancelAnimationFrame(frame);
    last = performance.now();
    draw();
    if (pair.playing) frame = requestAnimationFrame(tick);
  }
  const pause = () => {
    if (pair.playing) toggle();
  };
  window.addEventListener('blur', pause, { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause();
    },
    { signal },
  );
  onDismiss(panel, () => {
    cancelAnimationFrame(frame);
    stop.abort();
  });
  play.addEventListener('click', toggle, { signal });
  const jump = (i: number) => {
    pair.seek(i);
    draw();
  };
  const step = (direction: 1 | -1) => {
    pair.step(direction);
    draw();
  };
  button('pairPrevious').addEventListener('click', () => step(-1), { signal });
  button('pairNext').addEventListener('click', () => step(1), { signal });
  timeline.addEventListener('input', () => jump(timeline.valueAsNumber), { signal });
  panel.addEventListener(
    'keydown',
    (e) => {
      if (
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    },
    { signal },
  );
  function refresh(next = pair) {
    cancelAnimationFrame(frame);
    pair = next;
    timeline.max = String(pair.limit);
    draw();
  }
  refresh();
  return refresh;
}
