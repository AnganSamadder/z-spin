import { drillFor, setup, TWISTS, twistName } from '../modules/logic/Twists';
import { prepareReview, showClip, showInput } from '../modules/rendering/ReplayPanel';
import { FallClock, InputHandler, PRESS } from '../modules/input/InputHandler';
import {
  ACTIONS,
  load,
  saveChanges,
  playStyle,
  type ActionName,
  type Preferences,
} from '../modules/input/Settings';
import { SettingsPanel } from '../modules/input/SettingsPanel';
import { Match, Replay, type Side } from '../modules/logic/Match';
import { Playback } from '../modules/logic/Playback';
import { GhostRace } from '../modules/logic/GhostRace';
import { ONLY_MOVE_SEED, PUZZLES, RESCUES } from '../modules/logic/Puzzles';
import { PREVIEWS } from '../modules/state/GameState';
import type { Mode } from '../modules/logic/Pressure';
import type { Command, Turn } from '../modules/logic/Round';
import { sample } from '../modules/logic/Sample';
import { button, dialog, element, input, onDismiss, select, text } from '../modules/rendering/Dom';
import { controls, Hud, type Phase } from '../modules/rendering/Hud';
import { icon, icons } from '../modules/rendering/Icons';
import {
  analysis,
  modes,
  prepareMenus,
  replays,
  sharedMoment,
  type Moment,
} from '../modules/rendering/Menus';
import { Comparison } from '../modules/logic/Comparison';
import { saveDialog } from '../modules/rendering/SaveDialog';
import { styleDialog } from '../modules/rendering/StyleDialog';
import { landingDialog } from '../modules/rendering/LandingDialog';
import { duelDialog, type DuelExample } from '../modules/rendering/DuelDialog';
import { compareRuns } from '../modules/rendering/ComparisonDialog';
import { boardLab } from '../modules/rendering/BoardLab';
import { pressureDialog } from '../modules/rendering/PressureDialog';
import { reviewable } from '../modules/wasm/PressureReview';
import { coachDialog } from '../modules/rendering/CoachDialog';
import type { Layout } from '../modules/logic/Layout';
import { drawSky } from '../modules/rendering/Sky';
import { Sound } from '../modules/rendering/Sound';
import { newSeed } from '../modules/state/Random';
import { Book } from '../modules/state/Records';
import type { Purpose } from '../modules/wasm/Pilot';
import type { EngineProfile, Quality } from '../modules/wasm/Planner';
import { Seat } from '../modules/wasm/Seat';
import { BEYOND, type Save } from '../modules/wasm/FindSave';

const BEAT_GHOST = 'You beat the ghost! Keep going.';
type Exercise = {
  back: () => void;
  race?: GhostRace;
  retry?: () => Match;
  lesson?: Pick<Save, 'steps' | 'previews' | 'turn'>;
};

export class GameScene {
  private readonly settings = load();
  private pendingSettings: Partial<Preferences> = {};
  private readonly panel = new SettingsPanel((p) => this.configure(p));
  private readonly book = new Book();
  private readonly hud = new Hud();
  private readonly sound = new Sound(this.settings);
  private readonly seats = [new Seat(), new Seat()] as const;
  private fall = new FallClock();
  private readonly keys = new InputHandler(this.settings, (command, repeat) =>
    this.manual(command, repeat),
  );

  private demo = location.hash !== '#only-move';
  private game = this.demo ? sample() : new Match('rescue', ONLY_MOVE_SEED);
  private paused = false;
  private auto = false;
  private assisted = false;
  private saved = false;
  private review?: Playback;
  private exercise?: Exercise;
  private modal?: HTMLDialogElement;
  private previous = performance.now();
  private lastInput = 0;
  private fallFrom = 0;
  private lastTurn: Turn | null = null;
  private noticeUntil = 0;

  constructor() {
    icons();
    prepareMenus();
    this.bindButtons();
    this.bindInputs();
    const background = () => drawSky(element('sky'));
    background();
    window.addEventListener('resize', background);
    window.addEventListener('blur', () => this.unfocus());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.unfocus();
    });
    window.addEventListener('pagehide', () => this.archive());
    // A restored game can end on a hold, a practice rise or a rival's turn.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted && !this.game.ended) this.saved = false;
    });
    this.paint(this.previous);
    requestAnimationFrame(this.frame);
    // A fragment change during play must never take over the current run.
    const entry = sharedMoment(location.hash);
    if (entry) this.openReplays(entry);
    else if (location.hash === '#compare-styles') this.styles();
  }

  private get pilot() {
    return this.seats[0].pilot;
  }
  private get visible() {
    return this.review?.position ?? this.game;
  }
  private get phase(): Phase {
    if (this.review) return 'replay';
    if (this.demo) return 'demo';
    if (this.game.ended) return 'ended';
    if (this.paused) return 'paused';
    return this.auto ? 'engine' : 'playing';
  }

  private styles(): void {
    this.open(
      styleDialog((pair, trial) => {
        pair.seek(pair.limit);
        this.open(
          compareRuns(pair, this.settings, (view) => this.watch(view.film, view.cursor), {
            trial,
            again: () => this.styles(),
          }),
        );
      }),
    );
  }

  private compareDrops(review: Playback, turn: number): void {
    review.playing = false;
    this.open(
      landingDialog(
        review.film,
        turn,
        this.settings,
        this.exercise
          ? undefined
          : (cursor, retry) => {
              if (this.review !== review) return;
              review.seek(cursor);
              this.practice(review, retry(), { retry });
            },
      ),
    );
  }

  private watchDuel(film: Replay, at: number, example?: DuelExample): void {
    this.open(
      duelDialog(film, at, this.settings, (view) => this.watch(view.film, view.cursor), example),
    );
  }

  private openReplays(initial?: Moment): void {
    this.open(
      replays(
        this.visible,
        this.book,
        (film, cue, includeSetup) => {
          if (typeof cue === 'number') return this.watch(film, cue);
          if (typeof cue === 'object' && 'guest' in cue) return this.watchDuel(film, 0, cue);
          this.watch(film, cue === 'defense' || cue === 'last' ? film.locks.at(-2) : 0);
          if (cue === 'last') this.compareDrops(this.review!, film.turnCount);
          else if (cue === 'coach' || cue === 'defense') this.coach();
          else if (cue === 'save') this.findSave(this.review!, 1);
          else if (cue) {
            this.review!.cue(cue, includeSetup);
            if (includeSetup)
              text('clipHelp', 'Piece 10 builds a roof with the T. On 11, the Z turns underneath.');
          }
        },
        (pair, example) =>
          this.open(
            compareRuns(pair, this.settings, (view) => this.watch(view.film, view.cursor), {
              attempt: this.exercise ? undefined : (view) => this.practice(view, view.film.seek(0)),
              example,
              challenge: this.exercise
                ? undefined
                : (view) => {
                    if (view.film.timeToBeat !== null) select('playbackRate').value = '1';
                    this.race(view, true);
                  },
            }),
          ),
        this.exercise
          ? undefined
          : (film, ending) => {
              select('playbackRate').value = '1';
              const view = new Playback(film);
              if (ending) view.seek(film.locks[film.turnCount - 2] ?? 0);
              this.race(view, ending);
            },
        initial,
      ),
    );
  }

  private bindButtons(): void {
    const choose = () =>
      this.open(
        modes(
          this.visible,
          this.demo && !this.review,
          this.settings,
          this.book,
          (mode, seed, opponent, opponentPps, layout) => {
            const changes: Partial<Preferences> = {};
            if (opponent !== this.settings.opponent) changes.opponent = opponent;
            if (opponentPps !== this.settings.opponentPps) changes.opponentPps = opponentPps;
            this.persist(changes);
            if (layout) this.begin(new Match('lab', seed, Infinity, layout), false, true);
            else this.start(mode, seed, false);
          },
        ),
      );
    for (const id of ['modes', 'chooseMode', 'seedButton']) button(id).onclick = choose;
    button('boardLab').onclick = () => {
      dialog('modeDialog').close();
      this.open(boardLab(this.visible, this.settings, (match) => this.begin(match, false, true)));
    };
    button('settings').onclick = () => this.open(this.panel.prepare(this.settings, false));
    button('controls').onclick = () => this.open(this.panel.prepare(this.settings, true));
    button('replays').onclick = () => this.openReplays();
    button('styleMatch').onclick = () => {
      dialog('replayDialog').close();
      this.styles();
    };
    button('sound').onclick = () => {
      this.persist({ muted: !this.settings.muted });
      this.sound.unlock();
      this.sound.tick(false);
      this.sound.input(true);
    };
    for (const id of ['play', 'mobilePlay', 'mobilePause']) button(id).onclick = () => this.play();
    button('switchStart').onclick = () => {
      const race = this.exercise?.race;
      if (this.phase !== 'paused' || !this.exercise || !race?.checkpoint || !race.ready(this.game))
        return;
      const other = race.otherStart();
      this.begin(other.start(), false, true, { ...this.exercise, ...this.raceOptions(other) });
      this.play();
    };
    button('screenAction').onclick = () => {
      const g = this.game.rounds[0];
      if ((g.challenge || drillFor(this.game.layout)) && g.status === 'cleared') this.next();
      else this.play();
    };
    for (const id of ['retry', 'mobileRetry']) button(id).onclick = () => this.retry();
    button('new').onclick = () => this.next();
    button('undoPiece').onclick = () => {
      if (!this.game.rounds[0].untimed || this.review || !this.game.actions.length) return;
      const film = Replay.capture(this.game);
      // A move in progress returns to its own spawn. At a fresh spawn
      // (or after the final lock) undo the most recently placed piece.
      const back = film.locks.at(-1) === film.length ? 2 : 1;
      this.saved = true;
      this.begin(film.seek(film.locks.at(-back) ?? 0), false, true, this.exercise);
    };
    button('trySample').onclick = () => this.begin(this.game, false, true);
    for (const id of ['wasmToggleBtn', 'mobileBot']) button(id).onclick = () => this.toggle();
    button('step').onclick = () => this.request('step');
    button('cycleHint').onclick = () => {
      this.pilot.cycleHint();
      this.paint(performance.now());
    };
    button('followHint').onclick = () => {
      const proof = this.pilot.ready;
      if (
        this.pilot.purpose !== 'hint' ||
        !proof ||
        proof.revision !== this.game.rounds[0].revision
      )
        return;
      this.keys.releaseAll();
      this.manual(proof.commands[0], false);
      this.paint(performance.now());
    };
    for (const id of ['wasmDebugBtn', 'hideHint', 'mobileHint'])
      button(id).onclick = () => this.request('hint');
    select('profile').onchange = () => {
      const profile = select('profile').value as EngineProfile;
      if (profile === 'Sprint') this.configure({ sprint: true });
      else
        this.configure(this.visible.mode === 'sprint' ? { sprint: false, profile } : { profile });
    };
    button('stylePractice').onclick = () => this.configure({ practice: !this.settings.practice });
    element('qualities').onchange = (e) => {
      const quality = (e.target as HTMLInputElement).value as Quality;
      this.configure({ quality });
    };
    // Tuning a seat signals intent, but manual play still needs no worker.
    element('engine').addEventListener('input', () => this.seats[0].warm());
    element('opponentRow').addEventListener('input', () => this.seats[1].warm());
    input('pace').oninput = () => {
      this.settings.pps = input('pace').valueAsNumber;
      controls(this.settings, this.visible);
    };
    input('pace').onchange = () => this.persist({ pps: this.settings.pps });
    button('debugModeBtn').onclick = () => {
      const match = this.visible;
      const proof = this.review
        ? null
        : (this.pilot.ready ??
          (this.pilot.last?.result.index === match.rounds[0].last?.index ? this.pilot.last : null));
      const review = this.review;
      this.open(
        analysis(
          match,
          this.settings,
          proof,
          this.review ? null : this.pilot,
          this.review ? null : this.seats[1].pilot.fault,
          !review && match.canAct(0),
          review,
          review ? () => this.watchDuel(review.film, review.completedTurns) : undefined,
          review ? (turn) => this.compareDrops(review, turn) : undefined,
        ),
      );
    };
    button('analyseNow').onclick = () => {
      dialog('analysisDialog').close();
      if (this.pilot.purpose === 'hint' && this.pilot.ready) this.focus();
      else this.request('hint');
    };
    button('addRows').onclick = () => {
      dialog('analysisDialog').close();
      this.paused = false;
      this.assisted = true;
      this.manual('cheese', false);
    };
    button('screenSave').onclick = () => this.findSave(new Playback(Replay.capture(this.game)));
    button('reviewSave').onclick = () => {
      dialog('analysisDialog').close();
      if (this.review) this.findSave(this.review);
    };
    button('screenReplay').onclick = () => this.watch(Replay.capture(this.game));
    button('backToRecording').onclick = () => this.exercise?.back();
    button('position').onclick = () => {
      button('debugModeBtn').click();
      if (this.review?.film.turnCount) input('jumpTurn').focus();
    };
    button('prevInput').onclick = () => this.review?.stepInput(-1);
    button('nextInput').onclick = () => this.review?.stepInput(1);
    element('highlights').onclick = (e) => {
      if (this.review) showClip(this.review, e.target);
    };
    button('back').onclick = () => this.review?.step(-1);
    button('forward').onclick = () => this.review?.step(1);
    button('replayPlay').onclick = () => this.review?.toggle();
    input('timeline').oninput = () => this.review?.seek(input('timeline').valueAsNumber);
    button('reviewFinishes').onclick = () => {
      dialog('analysisDialog').close();
      this.coach();
    };
    button('reviewPressure').onclick = () => {
      const review = this.review;
      if (!review) return;
      review.playing = false;
      this.open(pressureDialog(review, this.settings, this.drill(review)));
    };
    button('raceReplay').onclick = () => {
      const review = this.review;
      if (!review || this.exercise || !GhostRace.available(review.film)) return;
      this.race(review);
    };
    button('takeOver').onclick = () => {
      if (!this.review || this.review.position.ended) return;
      this.begin(this.review.position, false, true);
    };
    button('exitReplay').onclick = () => {
      this.review = undefined;
      this.previous = performance.now();
      this.hud.refresh();
      this.focus();
    };
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (event) => {
      if (
        this.modal?.open ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const target = event.target;
      const key = event.code;
      const control = target instanceof HTMLButtonElement || target instanceof HTMLInputElement;
      // Preserve Shift+Tab while navigating the controls.
      if (target instanceof HTMLSelectElement || (control && event.key === 'Shift')) return;
      if (
        this.review?.film.turnCount &&
        key === 'KeyJ' &&
        !event.shiftKey &&
        (!(target instanceof HTMLInputElement) || target.id === 'timeline')
      ) {
        event.preventDefault();
        if (!event.repeat) button('position').click();
        return;
      }
      if (target instanceof HTMLInputElement) {
        if (target.id !== 'pace' && target.name !== 'quality') return;
        if (
          key.startsWith('Arrow') ||
          ['Space', 'Enter', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)
        )
          return;
      }
      if (target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(key)) return;
      if (this.review) {
        if (!['ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(key)) return;
        event.preventDefault();
        if (key === 'Escape') button('exitReplay').click();
        else if (key === 'Space') {
          if (!event.repeat) this.review.toggle();
        } else if (event.shiftKey) this.review.stepInput(key === 'ArrowLeft' ? -1 : 1);
        else this.review.step(key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      const action =
        key === 'Escape' ? 'pause' : ACTIONS.find((a) => this.settings.keybinds[a].includes(key));
      if (!action) return;
      // Once a board key takes over, Space and Enter belong to this piece too.
      if (control && !event.repeat && PRESS[action] && !this.paused && this.game.canAct(0))
        this.focus();
      event.preventDefault();
      if (!event.repeat) this.press(key, action);
    });
    window.addEventListener('keyup', (event) => this.keys.release(event.code, performance.now()));
    document.querySelectorAll<HTMLButtonElement>('[data-input]').forEach((b) => {
      const action = b.dataset.input as ActionName;
      b.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        b.setPointerCapture(event.pointerId);
        this.press('pointer' + event.pointerId, action);
      });
      const release = (e: PointerEvent) =>
        this.keys.release('pointer' + e.pointerId, performance.now());
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      b.addEventListener('lostpointercapture', release);
      b.addEventListener('click', (e) => {
        if (e.detail === 0) {
          this.press('assist', action);
          this.keys.release('assist', performance.now());
        }
      });
      b.oncontextmenu = (e) => e.preventDefault();
    });
  }

  private press(key: string, action: ActionName): void {
    if (this.review || this.modal?.open) return;
    this.sound.unlock();
    if (action === 'resetGame') this.retry();
    else if (action === 'pause') this.play();
    else if (action === 'toggle') this.toggle();
    else if (action === 'hint' || action === 'step') this.request(action);
    else if (PRESS[action] && !this.paused && !this.game.ended) {
      if (this.demo) this.start(this.game.mode, newSeed(), false);
      if (this.auto || (this.pilot.busy && this.pilot.purpose !== 'hint')) {
        this.auto = false;
        this.seats[0].cancel();
        this.keys.releaseAll();
      }
      if (this.game.canAct(0)) this.keys.press(key, action, performance.now());
    }
  }

  // Sample manual play between frames without resetting gravity or key repeats.
  private sampleTime(): void {
    if (this.phase !== 'playing' || this.pilot.busy || this.modal?.open) return;
    const now = performance.now();
    const start = Math.max(this.previous, this.lastInput);
    if (now > start) this.game.time += now - start;
    this.lastInput = now;
  }

  private manual(command: Command, repeat: boolean): void {
    if (this.demo || this.review || this.paused || this.game.ended || this.modal?.open) return;
    if (!repeat) this.sampleTime();
    const guiding = this.pilot.purpose === 'hint';
    const proof = guiding ? this.pilot.ready : null;
    const finish = proof?.analysis.finish;
    if (!guiding) this.seats[0].cancel();
    this.auto = false;
    const result = this.game.act(0, command, 'player');
    // A fresh piece or grounded adjustment cannot spend time before its input.
    if (
      result !== 'stale' &&
      (result === 'locked' || command === 'hold' || this.game.rounds[0].state.isPieceLanded)
    ) {
      this.fallFrom = repeat ? this.previous : performance.now();
    }
    if (guiding) {
      this.pilot.follow(command, result);
      if (!this.pilot.busy && result === 'moved' && !this.game.ended)
        this.notice('Guide cleared. Choose Hint for a new landing.');
    }
    if (!repeat && result === 'moved' && (command === 'hold' || command.startsWith('rotate')))
      this.sound.input(command === 'hold');
    this.events();
    const lesson = proof?.analysis.lesson;
    if (result === 'locked' && lesson && proof.commands[0] === command && this.game.canAct(0)) {
      if (lesson.step === lesson.count)
        this.notice('Escaped! ' + BEYOND + ' pieces beyond the loss.');
      else this.guide();
    }
    if (
      result === 'locked' &&
      finish?.status === 'solved' &&
      finish.steps.length > 1 &&
      this.game.canAct(0)
    ) {
      this.request('hint');
    }
  }

  private notice(message: string): void {
    text('notice', message);
    this.noticeUntil = performance.now() + 3800;
  }

  private persist(changes: Partial<Preferences>): void {
    // Quick controls should not overwrite bindings saved in another tab.
    Object.assign(this.settings, changes);
    Object.assign(this.pendingSettings, changes);
    if (!Object.keys(this.pendingSettings).length) return;
    if (saveChanges(this.pendingSettings)) this.pendingSettings = {};
    else this.notice('Settings apply here. This browser could not save them.');
    controls(this.settings, this.visible);
  }

  private configure(p: Partial<Preferences>): void {
    this.cancel();
    this.persist(p);
    this.hud.refresh();
  }

  private archive(): void {
    // A practice fork can be retried repeatedly. Keep its original in Recent runs.
    if (this.demo || this.saved || this.exercise?.retry || !this.game.lockCount) {
      if (this.game.ended) this.saved = true;
      this.book.retry();
      return;
    }
    this.saved = true;
    if (!this.book.keep(this.game, this.assisted)) {
      this.notice(
        this.book.recent[0]?.partial
          ? 'Replay limit reached. Save the recorded portion in Replays.'
          : 'Could not keep a local replay. Use Save in Replays to download a copy.',
      );
    }
  }

  private focus(): void {
    element('field').focus({ preventScroll: true });
  }

  private cancel(): void {
    this.keys.releaseAll();
    for (const seat of this.seats) seat.cancel();
  }

  private unfocus(): void {
    this.keys.releaseAll();
    if (this.modal?.open) return;
    if (this.review) this.review.playing = false;
    else if (!this.demo && !this.game.ended) this.pause();
  }

  private open(panel: HTMLDialogElement): void {
    this.sampleTime();
    if (panel.id === 'analysisDialog' && this.pilot.purpose === 'hint' && this.pilot.ready) {
      this.keys.releaseAll();
      this.pilot.pinHint();
      this.seats[1].cancel();
    } else this.cancel();
    this.modal = panel;
    panel.showModal();
    onDismiss(panel, () => {
      if (this.modal === panel) this.modal = undefined;
      this.previous = performance.now();
      this.hud.refresh();
    });
    // Firefox can autofocus a partially clipped tile when reopening the picker.
    panel.querySelector('[autofocus]')?.scrollIntoView({ block: 'nearest' });
  }

  private watch(source: Replay | Playback, cursor = 0): void {
    this.cancel();
    this.review = source instanceof Playback ? source : new Playback(source);
    const { film } = this.review;
    if (cursor) this.review.seek(cursor);
    prepareReview(film);
    const race = button('raceReplay');
    race.hidden = !!this.exercise || !GhostRace.available(film);
    const survival = film.timeToBeat === null;
    race.textContent = survival ? 'Outlast' : 'Race';
    race.title = survival
      ? 'Try to survive the same waves as this ghost'
      : 'Race this ghost at the selected replay speed';
    icon(race, 'flag');
    button('reviewPressure').hidden = !reviewable(film.mode) || !film.locks.length;
    input('timeline').max = String(film.length);
    this.hud.refresh();
    this.hud.flash('');
    this.focus();
  }

  private findSave(review: Playback, previews = this.settings.nextQueueSize): void {
    review.playing = false;
    const film = review.film;
    this.open(
      saveDialog(
        review,
        previews,
        (save) => {
          const pair = new Comparison(film, save.alternative);
          const fork = pair.left.cursor;
          this.open(
            compareRuns(
              pair,
              { ...this.settings, nextQueueSize: previews },
              (view) => this.watch(view.film, view.cursor),
              {
                save,
                retry: this.exercise
                  ? undefined
                  : (turn) => {
                      const { alternative, steps } = save;
                      const retry = () => alternative.seek(alternative.locks[turn - 2] ?? 0);
                      review.seek(fork);
                      this.practice(review, retry(), {
                        retry,
                        lesson: { steps, turn: save.turn, previews: save.previews },
                      });
                    },
              },
            ),
          );
        },
        () => this.watch(film, film.locks.at(-6) ?? 0),
      ),
    );
  }

  private coach(): void {
    const review = this.review;
    if (!review) return;
    review.playing = false;
    this.open(coachDialog(review, this.settings, this.drill(review)));
  }

  private drill(review: Playback) {
    if (this.exercise) return;
    return (layout: Layout, cursor: number) => {
      if (this.review !== review) return;
      const trial = new Match('lab', review.film.seed, Infinity, layout);
      review.seek(cursor);
      this.practice(review, trial);
    };
  }

  private guide(): void {
    const lesson = this.exercise?.lesson;
    if (!lesson) return;
    if (this.settings.nextQueueSize < lesson.previews) {
      this.notice('Practicing without the guide. This route uses more previews than shown.');
      return;
    }
    const index = this.game.lockCount + 1 - lesson.turn;
    if (!this.pilot.guide(this.game, lesson.steps[index], lesson.previews, performance.now())) {
      this.notice('The escape route no longer fits. Retry to see it again.');
    }
    this.paint(performance.now());
  }

  private practice(review: Playback, trial: Match, options: Omit<Exercise, 'back'> = {}): void {
    review.playing = false;
    // A timed exercise must not spend or reset the suspended piece's clocks.
    const { game, auto, assisted, saved, paused, demo, fall } = this;
    this.fall = new FallClock();
    const back = () => {
      this.switchGame(game);
      this.fall = fall;
      this.auto = auto;
      this.assisted = assisted;
      this.saved = saved;
      this.paused = paused;
      this.demo = demo;
      this.watch(review);
    };
    this.begin(trial, false, true, { back, ...options });
    this.guide();
  }

  private start(mode: Mode, seed: number, auto: boolean): void {
    this.begin(new Match(mode, seed), auto, false);
  }

  private raceOptions(race: GhostRace) {
    // A late start is practice. Keep its prefix out of Recent runs.
    return { race, retry: race.startCursor ? () => race.start() : undefined };
  }

  private race(review: Playback, fromHere = false): void {
    const { film, completedTurns } = review;
    const anchor =
      film.timeToBeat === null
        ? completedTurns
        : { fromPiece: Math.min(completedTurns + 1, film.locks.length) };
    const race = new GhostRace(film, Number(select('playbackRate').value), anchor, fromHere);
    this.practice(review, race.start(), this.raceOptions(race));
  }

  private switchGame(match: Match, exercise?: Exercise): void {
    text('notice', '');
    this.noticeUntil = 0;
    if (match !== this.game) this.archive();
    this.review = undefined;
    this.exercise = exercise;
    button('backToRecording').hidden = !exercise;
    button('screenReplay').hidden = !!exercise;
    this.cancel();
    for (const seat of this.seats) seat.pilot.reset();
    this.game = match;
    this.lastTurn = match.rounds[0].last;
    this.previous = performance.now();
  }

  private preparePlay(): void {
    if (!this.auto) return;
    for (const side of [0, 1] as const) if (this.game.canAct(side)) this.seats[side].preparePlay();
  }

  private begin(match: Match, auto: boolean, branch: boolean, exercise?: Exercise): void {
    this.switchGame(match, exercise);
    this.paused = !!exercise?.race && !auto;
    this.demo = this.saved = false;
    this.auto = auto;
    this.assisted = auto || branch || !!match.layout || !!exercise;
    this.preparePlay();
    this.hud.refresh();
    this.hud.flash('');
    this.sound.unlock();
    this.sound.tick(true);
    this.sound.start();
    this.focus();
    this.paint(this.previous);
  }

  private retry(auto = this.auto): void {
    const retry = this.exercise?.retry;
    this.begin(
      retry
        ? retry()
        : new Match(this.game.mode, this.game.seed, this.game.duelCap, this.game.layout),
      auto,
      false,
      this.exercise,
    );
    if (!auto) this.guide();
  }

  private next(): void {
    const { challenge, rescue } = this.game.rounds[0];
    const pack = rescue ? RESCUES : PUZZLES;
    const drill = drillFor(this.game.layout);
    if (drill) {
      const next = TWISTS[(TWISTS.indexOf(drill) + 1) % TWISTS.length];
      this.begin(new Match('lab', this.game.seed, Infinity, setup(next)), false, true);
    } else if (this.game.layout)
      this.begin(
        new Match('lab', newSeed(), Infinity, this.game.layout),
        this.auto,
        true,
        this.exercise,
      );
    else if (challenge)
      this.start(this.game.mode, pack[challenge.number % pack.length].seed, false);
    else this.start(this.game.mode, newSeed(), this.auto);
  }

  private play(): void {
    if (this.demo) {
      this.start(this.game.mode, newSeed(), false);
      return;
    }
    if (this.game.ended) {
      this.retry();
      return;
    }
    if (!this.paused) {
      this.pause();
      return;
    }
    this.paused = false;
    this.previous = performance.now();
    this.focus();
  }

  private pause(sample = true): void {
    if (sample) this.sampleTime();
    this.cancel();
    this.paused = true;
    this.sound.tick(false);
    this.paint(performance.now());
  }

  private toggle(): void {
    if (this.demo || this.game.ended) {
      if (this.demo) this.start(this.game.mode, newSeed(), true);
      else this.retry(true);
      return;
    }
    this.cancel();
    this.auto = this.paused || !this.auto;
    this.assisted ||= this.auto;
    this.paused = false;
    this.previous = performance.now();
    this.preparePlay();
    this.sound.unlock();
    this.focus();
  }

  private request(purpose: 'hint' | 'step'): void {
    if (this.review) return;
    if (this.demo) this.start(this.game.mode, newSeed(), false);
    else if (this.game.ended) this.retry(false);
    if (this.auto) this.seats[0].cancel();
    const hide = purpose === 'hint' && this.pilot.purpose === 'hint';
    this.paused = false;
    this.auto = false;
    this.assisted = true;
    this.keys.releaseAll();
    this.previous = performance.now();
    this.sound.unlock();
    this.focus();
    if (hide) {
      this.seats[0].cancel();
      this.paint(this.previous);
      return;
    }
    if (this.game.mode === 'rush') this.seats[1].cancel();
    if (!this.game.canAct(0)) {
      this.notice('Waiting for the other board.');
      return;
    }
    this.search(0, purpose, this.previous);
    this.paint(this.previous);
  }

  private search(side: Side, purpose: Purpose, now: number): void {
    const { opponent, quality } = this.settings;
    const pps =
      side === 1 && this.game.mode === 'rush' ? this.settings.opponentPps : this.settings.pps;
    const previews = this.game.rounds[side]?.challenge ? PREVIEWS : this.settings.nextQueueSize;
    this.seats[side].pilot.start(
      this.game,
      side,
      {
        profile: side ? opponent : playStyle(this.settings, this.game.mode),
        quality,
        pps,
        previews,
        practice: !side && this.settings.practice,
      },
      purpose,
      now,
    );
  }

  private events(): void {
    const turn = this.game.rounds[0].last;
    if (turn && this.lastTurn !== turn) {
      this.lastTurn = turn;
      this.saved = false;
      this.sound.lock(turn);
      const race = this.exercise?.race;
      if (race?.outlast && turn.index === race.target && !this.game.ended) {
        this.notice(BEAT_GHOST);
        this.sound.finish('win');
      } else if (turn.label && this.settings.effects)
        this.hud.flash(
          turn.lock.twist && !turn.lock.perfectClear
            ? twistName(turn.lock.typeKey, turn.lock.clearedRows.length).toUpperCase()
            : turn.label,
        );
    }
    if (this.game.ended && !this.saved) {
      this.cancel();
      const race = this.exercise?.race;
      if (race?.outlast && element('notice').textContent === BEAT_GHOST) text('notice', '');
      const won = this.game.winner === 'left' || this.game.rounds[0].status === 'cleared';
      this.sound.finish(
        race?.outcome(this.game) ?? (this.game.winner === 'draw' ? 'draw' : won ? 'win' : 'loss'),
      );
      this.archive();
      this.hud.flash('');
    }
  }

  private stopOnFailure(): boolean {
    const message = this.pilot.failure || this.seats[1].pilot.failure;
    if (!message) return false;
    this.notice(message);
    this.auto = false;
    for (const seat of this.seats) if (seat.pilot.failure) seat.acknowledgeFailure();
    this.pause(false);
    return true;
  }

  private advance(elapsed: number, now: number): void {
    const game = this.game;
    // A worker error can clear the busy flag between frames. Pause before
    // gravity gets a chance to lock the piece or a rival starts its next move.
    if (game.ended || this.paused || this.demo || this.stopOnFailure()) return;
    if (this.pilot.notice) {
      this.auto = false;
      this.notice(this.pilot.notice);
      this.pilot.notice = '';
    }
    // In Live duel a hint or step is study time for both boards.
    const studying =
      game.mode === 'rush' && (this.pilot.purpose === 'hint' || this.pilot.purpose === 'step');
    if (!studying && this.pilot.purpose !== 'hint')
      game.time += Math.max(0, Math.min(elapsed, now - this.lastInput));
    if (!this.auto && (!this.pilot.busy || this.pilot.purpose === 'hint') && game.canAct(0)) {
      // Limit catch-up movement without subtracting time from a timed run.
      const delta = Math.min(100, elapsed);
      this.keys.update(delta, now);
      if (game.canAct(0) && !this.pilot.busy && !game.rounds[0].untimed) {
        const fallDelta = Math.max(0, Math.min(delta, now - this.fallFrom));
        this.fall.update(
          game.rounds[0],
          fallDelta,
          this.settings.gravityValue,
          this.keys.dropping,
          (command) => game.act(0, command, 'clock'),
        );
      }
    }
    for (const side of [0, 1] as const) {
      if (side === 1 && studying) continue;
      const { pilot } = this.seats[side];
      const previous = pilot.decisions;
      pilot.tick(now);
      if (pilot.failure && this.stopOnFailure()) return;
      if (pilot.decisions !== previous) {
        // Let a local observer sample completed turns without retaining
        // timing history or exposing any of the board's random state.
        document.dispatchEvent(
          new CustomEvent('zspin:decision', { detail: { side, timing: { ...pilot.timing } } }),
        );
      }
    }
    // Finish both locks and exchange garbage before either seat observes
    // the next turn. Both workers then get the same frame to start thinking.
    for (const side of [0, 1] as const) {
      if (
        !studying &&
        (this.auto || side === 1) &&
        game.canAct(side) &&
        !this.seats[side].pilot.busy
      )
        this.search(side, 'play', now);
    }
    this.events();
  }

  private paint(now: number): void {
    const replay = this.review;
    const game = this.visible;
    this.hud.draw(
      game,
      this.settings,
      this.phase,
      this.pilot,
      this.auto,
      now,
      this.book.best(game.mode),
      replay ? undefined : this.exercise?.race,
      !!this.exercise?.retry,
    );
    if (!replay) return;
    if (!game.rounds[1]) showInput(replay);
    input('timeline').value = String(replay.cursor);
    text('position', replay.completedTurns + ' / ' + replay.film.locks.length);
    button('back').disabled = !replay.cursor;
    button('forward').disabled = replay.cursor >= replay.film.length;
    button('takeOver').disabled = game.ended;
    icon(button('replayPlay'), replay.playing ? 'pause' : 'play');
    button('replayPlay').setAttribute(
      'aria-label',
      replay.playing ? 'Pause replay' : 'Play replay',
    );
  }

  private frame = (now: number): void => {
    // A queued frame can predate a restart or resume. Still paint the
    // controls, but never rewind the game clock or backdate a new job.
    const delta = now - this.previous;
    if (delta >= 0) this.previous = now;
    if (this.noticeUntil && now > this.noticeUntil) {
      text('notice', '');
      this.noticeUntil = 0;
    }
    const active = !this.modal?.open && !document.hidden;
    if (active && delta >= 0) {
      if (this.review) this.review.update(delta * Number(select('playbackRate').value));
      else this.advance(delta, now);
    }
    this.sound.tick(active && (this.phase === 'playing' || this.phase === 'engine'));
    this.paint(now);
    requestAnimationFrame(this.frame);
  };
}
