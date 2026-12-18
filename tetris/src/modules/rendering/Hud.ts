import { drillFor, twistName } from '../logic/Twists';
import type { Match } from '../logic/Match';
import type { GhostRace } from '../logic/GhostRace';
import { FINISHES } from '../logic/Finish';
import { well } from '../logic/Technique';
import { MODES, period, survivalMode, timed, type Mode } from '../logic/Pressure';
import { type ActionName, formatKey, playStyle, type Preferences } from '../input/Settings';
import { PROFILES, type EngineProfile } from '../wasm/Planner';
import type { Pilot } from '../wasm/Pilot';
import type { Proof } from '../wasm/Proof';
import type { Command } from '../logic/Round';
import { PREVIEWS } from '../state/GameState';
import { PUZZLES, RESCUES } from '../logic/Puzzles';
import { button, element, input, select, text, time, quantity } from './Dom';
import { icon } from './Icons';
import { drawPreview } from './Tiles';
import { GameRenderer } from './GameRenderer';

export type Phase = 'demo' | 'engine' | 'playing' | 'paused' | 'replay' | 'ended';

export const GOAL: Record<Mode, string> = {
  burst: 'Stay alive through waves of 1–7 garbage rows.',
  blind: 'Survive the same waves without a warning.',
  zen: 'Build freely. No incoming garbage.',
  sprint: 'Clear 40 lines as fast as you can.',
  dig: 'Dig through 10 rows of garbage.',
  deep: 'Escape a field with 16 garbage rows.',
  pulse: 'Two rows rise every 10 pieces.',
  surge: 'Four rows rise every 10 pieces.',
  flood: 'Four rows rise every 8 pieces.',
  torrent: 'Five rows rise every 9 pieces.',
  climb: 'Two rows every 8 pieces. Add a row every 40, up to seven.',
  rush: 'Play at your own speed. Attacks travel for one second.',
  battle: 'Send lines and cancel attacks. One drop per side each turn.',
  triple: 'T-spin triple and five twists under ledges.',
  rescue: 'Survive a wave in one or two moves. ' + RESCUES.length + ' untimed puzzles.',
  clear: 'Empty the field in 1–6 pieces. Twelve puzzles, no gravity.',
  lab: 'Practice on your own board. No gravity or time limit.',
};

function objective(match: Match): string {
  const { layout } = match;
  const { finishGoal } = match.rounds[0];
  if (finishGoal === 'twist')
    return 'Turn a Z, S, J, L or I into a tight gap. Clear a line with all four directions blocked.';
  if (finishGoal) return FINISHES[finishGoal] + ' in one piece. Hold is allowed.';
  const { puzzle, rescue } = match.rounds[0];
  if (rescue)
    return (
      rescue.name +
      ' · Survive ' +
      quantity(rescue.amount, 'row') +
      ' after ' +
      quantity(rescue.pieces, 'piece') +
      '.'
    );
  if (puzzle) return 'Empty the field in ' + quantity(puzzle.pieces, 'piece') + '. Take your time.';
  if (layout?.task === 'dig')
    return 'Clear ' + quantity(layout.garbage, 'gray row') + '. Take your time.';
  if (layout?.wave) {
    const rows = quantity(layout.wave.rows, 'row');
    const pieces = quantity(layout.wave.in, 'piece');
    return layout.task === 'rescue'
      ? 'Survive ' + rows + ' after ' + pieces + '. Leave room to spawn.'
      : 'Survive ' + rows + ' every ' + pieces + '. No gravity.';
  }
  return GOAL[match.mode];
}

export const PLAY_STYLE_LABEL = { ...PROFILES, Sprint: 'Sprint' };
const PLAY_STYLE: Record<EngineProfile, string> = {
  Survival: 'Keep the stack low and dig out of danger.',
  Right: 'Build a four-line well on the far right.',
  Center: 'Leave a well between stacks of six and three.',
  Twist: 'Tuck Z, S, J, L and I under ledges. Try Free play with five previews.',
  Spin: 'Set up T-spins and convert them into clears.',
  Tempo: 'Send attacks, build chains and cancel incoming rows.',
  Perfect: 'Empty the field, then set up the next clear from the pieces still in the bag.',
  Sprint: 'Aim for 40 lines in 100 pieces. Try Strong with five previews.',
  Combo: 'Build up the sides, then clear a line with each piece. Try Free play or Pulse.',
  Finesse: 'Use fewer commands on a clean board. Dig out under pressure.',
  Balanced: 'Original one-piece mix of clears and clean stacking.',
  Aggressive: 'Original one-piece style with a bias toward big clears.',
  Defensive: 'Original one-piece style that avoids high stacks and holes.',
  NineZero: 'Original right well with a recovery phase.',
  Cheese: 'Original one-piece style tuned for messy fields.',
};

export const moves: Record<Command, string> = {
  gravity: 'Gravity',
  lock: 'Lock',
  cheese: 'Add garbage',
  soft_step: 'Soft step',
  hold: 'Hold',
  move_left: 'Left',
  move_right: 'Right',
  move_to_left: 'Left wall',
  move_to_right: 'Right wall',
  move_down: 'Down one',
  soft_drop: 'Soft drop',
  rotate: 'Turn right',
  rotate_ccw: 'Turn left',
  rotate_180: 'Turn 180°',
  hard_drop: 'Drop',
};
export function describe(proof: Pick<Proof, 'commands'>): string {
  return proof.commands.map((c) => moves[c]).join(' → ');
}

function ticks(id: string, n: number, active = n, flight = 0): void {
  const meter = element(id);
  const level = n + '-' + active + '-' + flight;
  if (meter.dataset.level === level) return;
  meter.dataset.level = level;
  while (meter.childElementCount > n) meter.lastElementChild!.remove();
  while (meter.childElementCount < n) meter.append(document.createElement('i'));
  for (let i = 0; i < n; i++) {
    meter.children[i].classList.toggle('on', i < active);
    meter.children[i].classList.toggle('travel', i >= active && i < active + flight);
  }
}

function pressure(match: Match): void {
  const g = match.rounds[0],
    s = g.state;
  const next = g.warning;
  const gap = g.dig?.gap;
  let title = 'Headroom',
    count = g.headroom,
    amount = quantity(count, 'row'),
    max = 20;
  let note = quantity(g.remaining, 'garbage row') + ' left',
    mini = 'free',
    rise = 0;
  let danger = g.headroom < 6;
  const flight = g.transit?.total ?? 0;
  if (next) {
    title = match.mode === 'climb' ? 'Level ' + (next.rows - 1) : 'Next wave';
    rise = next.rows;
    amount = '+' + quantity(rise, 'row');
    max = match.layout?.wave?.in ?? g.rescue?.pieces ?? period(match.mode);
    count = max - next.in + 1;
    note = next.in === 1 ? 'After this piece' : 'In ' + next.in + ' pieces';
    mini = next.in === 1 ? 'Next' : 'In ' + next.in;
    danger = true;
  } else if (g.puzzle) {
    title = 'Puzzle ' + g.puzzle.number + ' / ' + PUZZLES.length;
    max = g.puzzle.pieces;
    count = Math.max(0, max - s.totalPiecesPlaced);
    amount = count + ' left';
    note = g.puzzle.name;
    mini = 'left';
    danger = false;
  } else if (g.transit) {
    const next = g.transit.next;
    const eta = next ? (Math.ceil((next.at - g.transit.now) / 100) / 10).toFixed(1) + ' s' : '';
    count = rise = g.incoming;
    max = 12;
    title = rise ? 'Ready' : 'Incoming';
    amount = '+' + quantity(rise || flight, 'row');
    note = next
      ? '+' +
        next.rows +
        ' in ' +
        eta +
        (flight > next.rows ? ' · ' + (flight - next.rows) + ' later' : '')
      : rise
        ? 'Clear a line to delay the rise'
        : g.stats.sent + ' sent · ' + g.stats.canceled + ' canceled';
    mini = rise ? 'ready' : next ? eta : 'waiting';
    danger = !!(rise + flight);
  } else if (match.mode === 'battle') {
    title = 'Incoming';
    count = rise = g.incoming;
    amount = '+' + quantity(rise, 'row');
    note = g.stats.sent + ' sent · ' + g.stats.canceled + ' canceled';
    danger = rise > 0;
    mini = 'pending';
    max = 12;
  } else if (match.mode === 'sprint' || g.dig) {
    const sprint = match.mode === 'sprint';
    title = sprint ? 'Lines cleared' : 'Rows dug';
    max = sprint ? 40 : (match.layout?.garbage ?? (match.mode === 'dig' ? 10 : 16));
    count = Math.min(max, sprint ? s.totalLinesCleared : g.stats.dug);
    amount = count + ' / ' + max;
    note = count === max ? 'Complete' : max - count + ' to go';
    if (gap) {
      const path = gap.cover
        ? quantity(gap.cover, 'block') + ' above'
        : gap.depth > 1
          ? gap.depth + ' rows open'
          : 'open';
      note = 'Column ' + (gap.column + 1) + ' · ' + path;
    }
    mini = 'of ' + max;
    danger = false;
  } else if (match.mode === 'blind') note = 'Wave timing and size hidden';
  else if (match.mode === 'zen' && !g.remaining)
    note =
      s.totalKeyPresses +
      ' inputs · ' +
      (g.technique.twists.total
        ? quantity(g.technique.twists.total, 'twist')
        : g.stats.spins + ' spins');
  else if (g.finishGoal === 'twist') note = 'Rotate, then lock in place';
  else if (g.finishGoal || match.mode === 'triple') note = 'One piece to solve the slot';
  element('miniLevel').hidden = match.mode !== 'climb' && !gap;
  if (match.mode === 'climb') text('miniLevel', 'Lv ' + (rise - 1));
  if (gap) text('miniLevel', 'Col ' + (gap.column + 1));
  text('waveTitle', title);
  text('waveAmount', amount);
  text('waveDetail', note);
  text('miniRise', next || match.rounds[1] ? '+' + (rise || flight) : count);
  text('miniWave', mini);
  ticks('meter', Math.min(max, 20), Math.ceil((count * Math.min(max, 20)) / max), flight);
  ticks('riser', Math.min(20, rise + flight), rise, flight);
  element('riser').classList.toggle('hot', next?.in === 1 || g.incoming > 0);
  element('wave').classList.toggle('safe', !danger);
}

export function precise(ms: number): string {
  return time(ms, false) + '.' + String(ms % 1000).padStart(3, '0');
}

function pace(rate: number): string {
  return (rate === 0.25 ? '¼' : rate === 0.5 ? '½' : String(rate)) + '×';
}

function overlay(match: Match, phase: Phase, race?: GhostRace, retryHere = false): void {
  const paused = phase === 'paused',
    g = match.rounds[0];
  element('screen').hidden = !paused && phase !== 'ended';
  if (element('screen').hidden) return;
  button('switchStart').hidden = true;
  const title = paused
    ? 'Paused'
    : match.winner
      ? { draw: 'Draw', left: 'You win', right: 'Rival wins' }[match.winner]
      : g.status === 'cleared'
        ? g.puzzle
          ? 'All clear!'
          : g.escape
            ? 'Escaped!'
            : match.mode === 'triple'
              ? 'T-spin triple!'
              : 'Complete!'
        : g.status === 'missed'
          ? 'Try again'
          : 'Game over';
  const detail = {
    hidden: 'The piece locked above the line.',
    blocked: 'The next piece had no room to spawn.',
    overflow: 'The wave pushed the stack over the line.',
    missed: g.puzzle
      ? 'Empty every row. Undo to try a different ending.'
      : 'The T must rotate into the slot and clear three lines.',
    cleared: g.escape
      ? 'You made room for the next ' + g.state.currentTetromino?.typeKey + '.'
      : quantity(g.state.totalLinesCleared, 'line') + ' in ' + time(match.time),
    playing:
      match.winner === 'draw' ? 'Both players reached the round limit.' : 'Your rival topped out.',
  };
  const challenge = g.challenge;
  text(
    'screenNote',
    challenge
      ? 'Puzzle ' + challenge.number + ' · ' + challenge.name
      : MODES[match.mode] + ' · ' + quantity(g.state.totalPiecesPlaced, 'piece'),
  );
  text('screenTitle', title);
  const tip = g.rescue && g.status !== 'cleared' ? ' ' + g.rescue.idea : '';
  text('screenDetail', paused ? 'Your place is saved for this session.' : detail[g.status] + tip);
  text(
    'screenAction',
    paused
      ? 'Resume'
      : retryHere
        ? 'Retry from here'
        : !challenge
          ? 'Retry seed'
          : g.status !== 'cleared'
            ? 'Retry puzzle'
            : challenge.number === (g.rescue ? RESCUES : PUZZLES).length
              ? 'First puzzle'
              : 'Next puzzle',
  );
  button('screenReplay').disabled = !match.actions.length;
  button('screenSave').hidden =
    paused || button('screenReplay').hidden || !survivalMode(match.mode) || !match.actions.length;
  if (g.finishGoal && !paused) {
    const name =
      g.last?.lock.twist && g.finishGoal === 'twist'
        ? twistName(g.last.lock.typeKey, g.last.lock.clearedRows.length)
        : FINISHES[g.finishGoal];
    text('screenNote', 'One move · ' + name);
    text('screenTitle', g.status === 'cleared' ? name + '!' : 'Try again');
    text(
      'screenDetail',
      g.status === 'cleared'
        ? 'Solved in one drop.'
        : 'Make the finish in one piece. Try Hint for the inputs.',
    );
    const next = g.status === 'cleared' && drillFor(match.layout);
    text('screenAction', next ? 'Next twist' : 'Try again');
    if (g.finishGoal === 'twist') {
      text(
        'screenDetail',
        g.status === 'cleared'
          ? 'Trapped on all four sides.' +
              (g.last?.lock.perfectClear ? ' All clear!' : ' Regular line points.')
          : 'Turn into the gap, then drop without moving. Try Hint for the inputs.',
      );
    }
  }
  if (race) {
    text('screenNote', MODES[match.mode] + ' · Practice');
    if (!paused && (race.outlast || g.status === 'cleared')) {
      text(
        'screenTitle',
        { win: 'You win!', draw: 'Tied!', loss: 'Ghost wins' }[race.outcome(match)],
      );
    }
    if (race.outlast) {
      text('screenNote', 'Practice');
      const lead = race.margin(g);
      if (paused && race.ready(match)) {
        const piece = race.checkpoint + 1;
        text('screenTitle', 'Outlast the ghost');
        text(
          'screenDetail',
          race.startCursor && piece === race.target
            ? 'The ghost loses on this drop. Stay alive to win.'
            : 'Survive piece ' + race.target + '. Each drop moves the ghost.',
        );
        text('screenAction', race.startCursor ? 'Play piece ' + piece : 'Start race');
        if (race.checkpoint) {
          text('switchStart', race.startCursor ? 'Start from 1' : 'Play piece ' + piece);
          button('switchStart').hidden = false;
        }
      } else if (paused) {
        text(
          'screenDetail',
          lead > 0
            ? 'You beat the ghost. Keep going for a bigger lead.'
            : 'Survive piece ' + race.target + ' to beat the ghost. Solo bests stay separate.',
        );
      } else {
        text(
          'screenDetail',
          lead === 0
            ? 'Both runs ended on piece ' + race.target + '.'
            : (lead > 0 ? 'You lasted ' : 'The ghost lasted ') +
                quantity(Math.abs(lead), 'piece') +
                ' longer.',
        );
      }
    } else if (paused) {
      const ready = race.ready(match);
      const piece = race.checkpoint + 1;
      text(
        'screenTitle',
        ready ? (race.startCursor ? 'Race the finish' : 'Race the ghost') : 'Paused',
      );
      const full = 'Beat ' + precise(race.target) + ' at ' + pace(race.rate) + '.';
      if (ready && race.finishTarget !== null) {
        text('screenNote', 'Practice');
        text(
          'screenDetail',
          race.startCursor
            ? 'Piece ' + piece + ' · ' + full
            : full + ' ' + precise(race.finishTarget) + ' from ' + piece + '.',
        );
      } else {
        text(
          'screenDetail',
          (race.startCursor ? 'Piece ' + piece + ' · ' : '') + full + ' Solo bests stay separate.',
        );
      }
      if (ready) {
        text('screenAction', 'Start race');
        if (race.checkpoint) {
          text('switchStart', race.startCursor ? 'Start from 1' : 'From piece ' + piece);
          button('switchStart').hidden = false;
        }
      }
    } else if (g.status === 'cleared') {
      const elapsed = Math.round(race.elapsed(match.time));
      text('screenDetail', 'You ' + precise(elapsed) + ' · Ghost ' + precise(race.target));
    }
  }
}

export function shortcuts(settings: Preferences): void {
  const key = (action: ActionName) => formatKey(settings.keybinds[action].find((x) => x !== '-')!);
  button('wasmDebugBtn').title = 'Show where the engine would play (' + key('hint') + ')';
  button('step').title = 'Play one engine move (' + key('step') + ')';
  const retry = button('retry');
  retry.title = retry.getAttribute('aria-label') + ' (' + key('resetGame') + ')';
  const host = element('instructions');
  host.replaceChildren();
  const labels: [string, ...ActionName[]][] = [
    ['Move', 'moveLeft', 'moveRight'],
    ['Rotate', 'rotateCCW', 'rotateCW'],
    ['180°', 'rotate180'],
    ['Hold', 'holdPiece'],
    ['Soft drop', 'softDrop'],
    ['Drop', 'hardDrop'],
    ['Pause', 'pause'],
    ['Retry', 'resetGame'],
  ];
  for (const [name, ...actions] of labels) {
    const row = document.createElement('span');
    for (const action of actions) {
      const k = document.createElement('kbd');
      k.textContent = key(action);
      row.append(k);
    }
    row.append(name);
    host.append(row);
  }
}

export function controls(p: Preferences, match: Match): void {
  const mode = match.mode;
  const locked = mode === 'triple' || mode === 'rescue' || mode === 'clear';
  const profile = playStyle(p, mode);
  const action = drillFor(match.layout)
    ? 'Next twist'
    : mode === 'clear' || mode === 'rescue'
      ? 'Next puzzle'
      : 'New seed';
  button('new').setAttribute('aria-label', action);
  button('new').title = action;
  const styles = select('profile');
  const sprint = styles.querySelector('option[value="Sprint"]');
  if (mode === 'sprint') {
    if (!sprint) styles.add(new Option('Sprint', 'Sprint'), 0);
  } else sprint?.remove();
  styles.disabled = locked;
  styles.value = profile;
  button('stylePractice').hidden = locked || !['Right', 'Center', 'Spin'].includes(profile);
  button('stylePractice').setAttribute('aria-pressed', String(p.practice));
  text(
    'profileDetail',
    mode === 'rescue'
      ? 'Five previews. Keep space for the next piece after the wave.'
      : mode === 'clear'
        ? 'Five previews. Get a hint, then use Next to play one input at a time.'
        : locked
          ? 'This challenge uses ' + PLAY_STYLE_LABEL[profile] + ' to solve the position.'
          : PLAY_STYLE[profile],
  );
  document.querySelectorAll<HTMLInputElement>('[name=quality]').forEach((e) => {
    e.checked = e.value === p.quality;
    e.disabled =
      mode === 'clear' ||
      ['Balanced', 'Aggressive', 'Defensive', 'NineZero', 'Cheese'].includes(profile);
  });
  input('pace').value = String(p.pps);
  input('pace').style.setProperty('--progress', ((p.pps - 1) * 100) / 29 + '%');
  text('paceValue', p.pps + ' PPS');
  const label = p.muted ? 'Unmute sound' : 'Mute sound';
  icon(button('sound'), p.muted ? 'mute' : 'volume');
  button('sound').setAttribute('aria-label', label);
  button('sound').title = label;
}

function styleNote(match: Match, p: Preferences, reason: string | null): string {
  if (reason) return reason + '.';
  const g = match.rounds[0],
    s = g.state;
  const profile = playStyle(p, match.mode);
  if (g.finishGoal === 'twist')
    return 'Rotate into the slot and drop without sliding. Twists score normal line points.';
  if (!s.totalPiecesPlaced) return PLAY_STYLE[profile];
  if (profile === 'Sprint')
    return (
      s.totalLinesCleared +
      ' / 40 lines in ' +
      quantity(s.totalPiecesPlaced, 'piece') +
      '. Minimum 100 pieces.'
    );
  if (profile === 'Combo')
    return s.comboCount + ' clears in a row. Best streak · ' + g.stats.maxCombo + '.';
  if (profile === 'Perfect')
    return (
      quantity(g.stats.perfect, 'all clear') + ' in ' + quantity(s.totalPiecesPlaced, 'piece') + '.'
    );
  if (profile === 'Finesse')
    return (
      (g.technique.inputs.total / s.totalPiecesPlaced).toFixed(2) +
      ' commands per piece. Check your last route in Move analysis.'
    );
  if (profile === 'Twist') {
    const { total, byPiece } = g.technique.twists;
    return (
      quantity(total, 'twist') +
      ' · ' +
      quantity(byPiece.Z, 'Z-spin') +
      ' · ' +
      Object.values(byPiece).filter(Boolean).length +
      ' of 5 shapes.'
    );
  }
  if (profile === 'Spin')
    return (
      quantity(g.stats.spins, 'spin clear') + ' from ' + quantity(g.technique.tees, 'T piece') + '.'
    );
  if (profile === 'Center' || profile === 'Right') {
    const x = profile === 'Right' ? 9 : 6;
    const slot = well(s, x);
    if (slot.status === 'covered') return 'Uncover column ' + (x + 1) + ' to reopen the well.';
    if (slot.status === 'open') {
      if (slot.depth >= 4) return 'Column ' + (x + 1) + ' is ready for a four-line clear.';
      return 'Column ' + (x + 1) + ' open · ' + slot.depth + ' / 4 rows lined up.';
    }
  }
  return PLAY_STYLE[profile];
}

export class Hud {
  private readonly field = new GameRenderer(element('field'));
  private readonly rival = new GameRenderer(element('rival'));
  private readonly next = Array.from({ length: 5 }, (_, i) =>
    element<HTMLCanvasElement>('next' + i),
  );
  private match?: Match;
  private previous = '';
  private revision = -1;
  private last?: Proof | null;
  private mode?: Mode;

  constructor() {
    const narrow = matchMedia('(max-width:950px)');
    const placeOpponent = () =>
      element(narrow.matches ? 'reserve' : 'game-container').after(element('opponentPanel'));
    placeOpponent();
    narrow.addEventListener('change', placeOpponent);
  }

  refresh(): void {
    this.previous = '';
    this.mode = undefined;
  }

  draw(
    match: Match,
    p: Preferences,
    phase: Phase,
    pilot: Pilot,
    auto: boolean,
    now: number,
    best: number | null,
    race?: GhostRace,
    retryHere = false,
  ): void {
    const elapsed = race?.elapsed(match.time) ?? match.time;
    const g = match.rounds[0],
      rival = race?.at(elapsed, g.state.totalPiecesPlaced) ?? match.rounds[1];
    const s = g.state;
    const hint = pilot.purpose === 'hint' ? pilot.ready : null;
    const live = phase === 'engine' || phase === 'playing';
    const animate = live || phase === 'replay';
    this.field.render(g, p, now, hint?.target, animate);
    // A ghost that spent its empty hold can be a draw ahead. Show only
    // its locked cells at the matching turn, even with previews turned off.
    if (rival) this.rival.render(rival, p, now, undefined, animate, !race?.outlast);
    text('time', time(elapsed));
    const prefix = race?.startCursor && !race.outlast ? race.checkpoint : 0;
    text(
      'speed',
      elapsed > 0 ? (((s.totalPiecesPlaced - prefix) * 1000) / elapsed).toFixed(2) : '0.00',
    );
    const retryLabel = retryHere ? 'Retry from here' : g.challenge ? 'Retry puzzle' : 'Retry seed';
    if (this.mode !== match.mode) {
      this.mode = match.mode;
      controls(p, match);
      document.body.dataset.mode = match.mode;
      document.body.toggleAttribute('data-duel', !!rival);
      document.body.toggleAttribute('data-race', !!race);
      document.body.toggleAttribute('data-outlast', !!race?.outlast);
      element('turnText').removeAttribute('title');
      document.body.toggleAttribute('data-finish', !!g.finishGoal);
      element('opponentPanel').setAttribute('aria-label', race ? 'Recorded ghost' : 'Opponent');
      element('rival').setAttribute('aria-label', race ? 'Recorded ghost field' : 'Opponent field');
      const name = drillFor(match.layout) ? MODES.triple : MODES[match.mode];
      text('modeName', name);
      text('objective', objective(match));
      document.title = 'Z-Spin · ' + name;
      element('opponentPanel').hidden = !rival;
      for (const id of ['retry', 'mobileRetry']) button(id).setAttribute('aria-label', retryLabel);
      shortcuts(p);
    }
    const demo = phase === 'demo',
      replay = phase === 'replay';
    const proof = replay
      ? null
      : (hint ?? (pilot.last?.result.index === g.last?.index ? pilot.last : null));
    const reason = live ? pilot.recoveryReason : null;
    const packet = g.transit?.next;
    const eta = packet ? Math.ceil((packet.at - g.transit!.now) / 100) : 0;
    const key =
      phase +
      auto +
      pilot.purpose +
      !!hint +
      best +
      String(rival?.revision) +
      pilot.failure +
      reason +
      (g.transit ? '/' + eta + '/' + g.incoming + '/' + rival?.incoming : '');
    if (
      match === this.match &&
      this.previous === key &&
      this.revision === g.revision &&
      this.last === proof
    )
      return;
    this.match = match;
    this.previous = key;
    this.revision = g.revision;
    this.last = proof;
    if (document.body.dataset.state !== phase) document.body.dataset.state = phase;
    text('seedLabel', demo ? 'Set a seed' : 'Seed ' + match.seed);
    text('score', s.score.toLocaleString('en-US'));
    text('locks', s.totalPiecesPlaced);
    text('lines', s.totalLinesCleared);
    element('best').hidden = best === null;
    if (best !== null)
      text(
        'best',
        'Your best · ' +
          (timed(match.mode)
            ? time(best)
            : match.mode === 'zen'
              ? best.toLocaleString('en-US')
              : quantity(best, 'piece')),
      );
    const can = match.canAct(0);
    const reviewState = match.winner
      ? { draw: 'Draw', left: 'Left wins', right: 'Right wins' }[match.winner]
      : 'Replay';
    text(
      'stateText',
      demo
        ? 'Demo position'
        : phase === 'ended'
          ? 'Finished'
          : phase === 'paused'
            ? 'Paused'
            : replay
              ? reviewState
              : !can
                ? 'Waiting for rival'
                : hint
                  ? 'Hint'
                  : pilot.purpose === 'step'
                    ? 'One move'
                    : auto
                      ? 'Engine playing'
                      : 'Your turn',
    );
    const puzzleLabel = g.rescue && phase === 'ended' ? undefined : g.challenge;
    text(
      'turnText',
      demo
        ? ''
        : g.finishGoal
          ? FINISHES[g.finishGoal]
          : puzzleLabel
            ? 'Puzzle ' + puzzleLabel.number
            : Number.isFinite(match.duelCap)
              ? s.totalPiecesPlaced + ' / ' + match.duelCap + ' rounds'
              : quantity(g.headroom, 'row') + ' free',
    );
    button('undoPiece').hidden = !g.untimed || replay;
    button('undoPiece').disabled = !match.actions.length;
    button('trySample').hidden = !demo;
    const paused = phase === 'paused',
      ended = phase === 'ended';
    const play = demo
      ? 'Start game'
      : paused
        ? race?.ready(match)
          ? 'Start race'
          : 'Resume'
        : ended
          ? retryLabel
          : 'Pause';
    const engine = auto && live ? 'Take control' : demo || ended ? 'Watch engine' : 'Run engine';
    text('playText', play);
    text('mobilePlay', play);
    icon(element('playIcon'), live ? 'pause' : ended ? 'retry' : 'play');
    icon(button('mobilePause'), live ? 'pause' : 'play');
    if (button('mobilePause').getAttribute('aria-label') !== play)
      button('mobilePause').setAttribute('aria-label', play);
    for (const id of ['wasmToggleBtn', 'wasmDebugBtn', 'step', 'mobileBot'])
      button(id).disabled = replay;
    text('botText', engine);
    text('mobileBotText', engine);
    const toggle = button('wasmToggleBtn');
    if (toggle.getAttribute('aria-pressed') !== String(auto && live))
      toggle.setAttribute('aria-pressed', String(auto && live));
    if (!g.puzzle && match.mode !== 'triple' && match.mode !== 'rescue') {
      text(
        'profileDetail',
        demo ? PLAY_STYLE[playStyle(p, match.mode)] : styleNote(match, p, reason),
      );
    }
    element('engineState').classList.toggle('digging', !!reason);
    text(
      'engineState',
      pilot.failure
        ? 'Stopped'
        : reason
          ? 'Digging'
          : auto && live
            ? 'Playing'
            : pilot.purpose === 'step'
              ? 'Moving'
              : hint
                ? 'Hint ready'
                : pilot.purpose === 'hint'
                  ? 'Thinking'
                  : 'Ready',
    );
    const mobileHint = button('mobileHint'),
      hintLabel = pilot.purpose === 'hint' ? 'Hide hint' : 'Show hint';
    if (mobileHint.getAttribute('aria-label') !== hintLabel)
      mobileHint.setAttribute('aria-label', hintLabel);
    element('hintBar').hidden = pilot.purpose !== 'hint';
    button('followHint').disabled = !hint;
    if (pilot.purpose === 'hint') {
      const finish = hint?.analysis.finish;
      const closing = g.dig && hint?.result.status === 'cleared';
      const lesson = hint?.analysis.lesson;
      const following = hint?.analysis.following;
      text(
        'hintLabel',
        following
          ? 'Plan ' + following.step + ' / ' + following.count
          : lesson
            ? 'Escape ' + lesson.step + ' / ' + lesson.count
            : hint?.analysis.escape
              ? 'Escape in 2'
              : finish?.status === 'solved'
                ? 'Clear in ' + finish.steps.length
                : hint
                  ? (closing ? 'Finish · ' : 'Hint · ') + hint.target.type
                  : 'Hint',
      );
      text('hintText', hint ? describe(hint) : 'Finding a move…');
      button('followHint').setAttribute(
        'aria-label',
        hint ? 'Play next input, ' + moves[hint.commands[0]] : 'Play next input',
      );
      button('cycleHint').hidden = pilot.hintCount < 2;
      text('hintChoice', pilot.hintIndex + ' / ' + pilot.hintCount);
      button('cycleHint').setAttribute(
        'aria-label',
        'Next verified landing, ' + pilot.hintIndex + ' / ' + pilot.hintCount,
      );
    }
    text(
      'insight',
      pilot.failure ||
        (proof?.analysis.finish?.status === 'solved'
          ? 'All clear · ' + proof.analysis.finish.steps.map((s) => s.target.type).join(' → ')
          : hint?.analysis.following
            ? 'Review the rest of the plan'
            : hint && hint.analysis.line?.[0] === hint.target
              ? 'Preview the plan · ' + hint.target.type + ' first'
              : proof
                ? proof.target.type +
                  ' · ' +
                  proof.analysis.depth +
                  ' deep · ' +
                  proof.analysis.expanded.toLocaleString('en-US') +
                  ' placements'
                : g.last && !demo
                  ? (g.last.lock.twist
                      ? twistName(g.last.lock.typeKey, g.last.lock.clearedRows.length)
                      : 'Last drop · ' + g.last.lock.typeKey) +
                    ' · +' +
                    g.last.lock.scoreDelta +
                    ' points'
                  : 'Inspect a move or review the last lock.'),
    );
    // In a two-board review the transport takes the disabled engine
    // panel's place. Keep the same analysis button and its focus target.
    const analyse = button('debugModeBtn');
    // An analysis dialog opened before verification would cancel the hint.
    analyse.disabled = pilot.purpose === 'hint' && !hint;
    if (replay && rival) {
      if (analyse.parentElement !== element('review')) button('exitReplay').before(analyse);
    } else if (analyse.parentElement !== element('engine')) element('engine').append(analyse);
    if (element('review').hidden === replay)
      element('engine').setAttribute('aria-label', replay ? 'Replay tools' : 'Engine');
    element('review').hidden = !replay;
    button('reserve').disabled = replay || paused || ended || (!demo && (!can || !s.canHold));
    const previews = hint?.analysis.lesson
      ? hint.input.queue.length - 1
      : g.challenge
        ? PREVIEWS
        : p.nextQueueSize;
    element('queue').hidden = previews === 0;
    drawPreview(element('hold'), s.heldTetromino?.typeKey, p.patterns);
    this.next.forEach((canvas, i) => {
      canvas.hidden = i >= previews;
      if (!canvas.hidden) drawPreview(canvas, s.nextTetrominoQueue[i]?.typeKey, p.patterns);
    });
    element('streak').hidden = !s.comboCount && !s.backToBackCount;
    element('b2bItem').hidden = !s.backToBackCount;
    element('comboItem').hidden = !s.comboCount;
    text('combo', s.comboCount);
    text('b2b', s.backToBackCount);
    text(
      'boardDescription',
      'Active ' +
        (s.currentTetromino?.typeKey ?? 'none') +
        '. ' +
        quantity(g.headroom, 'row') +
        ' free. ' +
        quantity(s.totalLinesCleared, 'line') +
        ' cleared.',
    );
    if (rival && race?.outlast) {
      const lead = race.margin(g);
      const gap = g.headroom - rival.headroom;
      const delta = (gap > 0 ? '+' : gap < 0 ? '−' : '') + Math.abs(gap);
      if (phase === 'playing' && !hint && pilot.purpose !== 'step' && lead <= 0)
        text('stateText', 'Goal ' + race.target);
      text('turnText', lead > 0 ? 'You +' + lead : g.headroom + ' free (' + delta + ')');
      element('turnText').title =
        lead > 0
          ? 'Extra pieces survived'
          : gap === 0
            ? 'The same space as the ghost'
            : quantity(Math.abs(gap), 'row') +
              (gap > 0 ? ' more' : ' less') +
              ' space than the ghost';
      text(
        'boardDescription',
        element('boardDescription').textContent +
          ' Ghost ' +
          (rival.status === 'playing'
            ? quantity(rival.headroom, 'row') + ' free. Survive piece ' + race.target + '.'
            : 'out.'),
      );
      text('opponentName', 'Ghost');
      element('rivalPieces').hidden = true;
      text('rivalCount', rival.state.totalPiecesPlaced);
      text('rivalPending', 'Out on piece ' + race.target);
      text('trade', rival.status === 'playing' ? quantity(rival.headroom, 'row') + ' free' : 'Out');
    } else if (rival && race) {
      const sprint = match.mode === 'sprint';
      const goal = sprint ? 40 : match.mode === 'dig' ? 10 : 16;
      const current = sprint ? Math.min(goal, s.totalLinesCleared) : g.stats.dug;
      const other = sprint ? Math.min(goal, rival.state.totalLinesCleared) : rival.stats.dug;
      const gap = current - other;
      text('turnText', gap === 0 ? 'Level' : Math.abs(gap) + (gap > 0 ? ' ahead' : ' behind'));
      text('opponentName', 'Ghost · ' + pace(race.rate));
      element('rivalPieces').hidden = true;
      text('rivalCount', rival.state.totalPiecesPlaced);
      text('rivalPending', precise(race.target));
      text('trade', rival.status === 'cleared' ? 'Finished' : other + ' / ' + goal);
    } else if (rival) {
      text(
        'opponentName',
        replay
          ? 'Right side'
          : PROFILES[p.opponent] + (g.transit ? ' · ' + p.opponentPps + ' PPS' : ''),
      );
      element('rivalPieces').hidden = !g.transit;
      text('rivalCount', rival.state.totalPiecesPlaced);
      text(
        'rivalPending',
        rival.incoming
          ? '+' + rival.incoming + ' ready'
          : rival.transit?.total
            ? '+' + rival.transit.total + ' in flight'
            : '',
      );
      text('trade', rival.stats.sent + ' sent · ' + rival.stats.canceled + ' canceled');
    }
    pressure(match);
    overlay(match, phase, race, retryHere);
  }

  flash(label: string): void {
    const e = element('callout');
    e.classList.remove('show');
    if (label) {
      e.textContent = label;
      void e.offsetHeight;
      e.classList.add('show');
    }
  }
}
