import {
  ACTIONS,
  LABELS,
  formatKey,
  preferences,
  rebind,
  type ActionName,
  type Preferences,
} from './Settings';
import { button, dialog, element, text } from '../rendering/Dom';

type NumberKey =
  | 'gravityValue'
  | 'das'
  | 'arr'
  | 'dcd'
  | 'sdf'
  | 'nextQueueSize'
  | 'pps'
  | 'masterVolume'
  | 'musicVolume'
  | 'sfxVolume';
type ToggleKey = 'practice' | 'patterns' | 'ghostPieceEnabled' | 'effects' | 'music' | 'muted';
type Tab = 'game' | 'key' | 'audio';
type Capture = { action: ActionName; index: number; button: HTMLButtonElement };

export class SettingsPanel {
  private draft = preferences();
  private original?: Preferences;
  private capture?: Capture;
  private readonly host = dialog('settingsDialog');

  constructor(save: (changes: Partial<Preferences>) => void) {
    for (const tab of ['game', 'key', 'audio'] as const)
      button(tab + 'Tab').onclick = () => this.tab(tab);
    button('saveSettings').onclick = () => {
      this.release();
      // Leave other tabs' edits alone. Bindings are validated as a set.
      const changes: Partial<Preferences> = preferences(this.draft);
      if (this.original) {
        for (const key of Object.keys(changes) as (keyof Preferences)[]) {
          if (
            key === 'keybinds'
              ? JSON.stringify(changes.keybinds) === JSON.stringify(this.original.keybinds)
              : changes[key] === this.original[key]
          )
            delete changes[key];
        }
      }
      save(changes);
      this.host.close();
    };
    button('restore').onclick = () => {
      this.original = undefined;
      this.draft = preferences();
      this.populate();
      text('captureStatus', 'Defaults restored. Save to apply.');
    };
    this.host.addEventListener('close', () => {
      if (!this.host.open) this.release();
    });
    this.host.addEventListener('keydown', (event) => {
      const c = this.capture;
      if (!c) return;
      if (event.key === 'Tab') {
        this.release();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.code === 'Escape') {
        this.release();
        return;
      }
      const code = event.code === 'Delete' || event.code === 'Backspace' ? '-' : event.code;
      const error = rebind(this.draft, c.action, c.index, code);
      if (error) text('captureStatus', error);
      else this.release();
    });
  }

  prepare(p: Preferences, keys: boolean): HTMLDialogElement {
    this.original = p;
    this.draft = structuredClone(p);
    this.populate();
    this.tab(keys ? 'key' : 'game');
    return this.host;
  }

  private tab(active: Tab): void {
    this.release();
    for (const tab of ['game', 'key', 'audio']) {
      button(tab + 'Tab').setAttribute('aria-pressed', String(active === tab));
      element(tab + 'Panel').hidden = active !== tab;
    }
    this.host.scrollTop = 0;
  }

  private populate(): void {
    this.release();
    const game = element('gamePanel'),
      audio = element('audioPanel');
    game.replaceChildren();
    audio.replaceChildren();
    const ms = (v: number) => v + ' ms';
    const pct = (v: number) => Math.round(v * 100) + '%';
    this.range(
      game,
      'nextQueueSize',
      'Next pieces',
      'You and the engine see the same queue.',
      5,
      String,
    );
    this.range(
      game,
      'gravityValue',
      'Gravity',
      'Time between falls. Zero disables gravity.',
      3000,
      (v) => (v ? ms(v) : 'Off'),
      25,
    );
    this.range(
      game,
      'das',
      'Auto-shift delay',
      'Hold a direction this long to start repeating.',
      400,
      ms,
    );
    this.range(game, 'arr', 'Repeat interval', 'Zero slides straight to the wall.', 200, (v) =>
      v ? ms(v) : 'Instant',
    );
    this.range(
      game,
      'dcd',
      'After a turn',
      'Pause repeats after a rotation, hold or drop.',
      200,
      ms,
    );
    this.range(game, 'sdf', 'Soft drop', 'Fall speed while holding down.', 80, (v) =>
      v ? v + '×' : 'Instant',
    );
    this.range(
      game,
      'pps',
      'Engine speed',
      'Requested pieces per second for both boards.',
      30,
      (v) => v + ' PPS',
      1,
      1,
    );
    this.toggle(
      game,
      'practice',
      'Style practice',
      '9–0, 6–3 and Spin keep building longer before digging.',
    );
    this.toggle(game, 'ghostPieceEnabled', 'Landing guide', 'Preview a straight drop.');
    this.toggle(audio, 'muted', 'Mute all sound');
    this.toggle(audio, 'music', 'Music', 'Original synth loop during play.');
    this.range(audio, 'masterVolume', 'Master volume', '', 1, pct, 0.01);
    this.range(audio, 'sfxVolume', 'Effects volume', '', 1, pct, 0.01);
    this.range(audio, 'musicVolume', 'Music volume', '', 1, pct, 0.01);
    this.toggle(
      audio,
      'patterns',
      'Piece letters',
      'Identify each piece without relying on color.',
    );
    this.toggle(
      audio,
      'effects',
      'Clear effects',
      'Flash and particles follow your reduced motion setting.',
    );
    const list = element('keyList');
    list.replaceChildren();
    for (const action of ACTIONS) {
      const row = document.createElement('div');
      row.className = 'binding';
      const label = document.createElement('span');
      label.textContent = LABELS[action];
      row.append(label);
      for (const index of [0, 1]) {
        const b = document.createElement('button');
        const target = { button: b, action, index };
        this.showKey(target);
        b.onclick = () => {
          const active = this.capture === target;
          this.release();
          if (active) return;
          this.capture = target;
          b.classList.add('capture');
          b.textContent = 'Press key';
          text('captureStatus', 'Choose a key for ' + LABELS[action].toLowerCase() + '.');
        };
        b.onblur = () => {
          if (this.capture === target) this.release();
        };
        row.append(b);
      }
      list.append(row);
    }
  }

  private showKey(c: Capture): void {
    const code = formatKey(this.draft.keybinds[c.action][c.index]);
    c.button.textContent = code;
    c.button.setAttribute(
      'aria-label',
      LABELS[c.action] + (c.index ? ' alternate key, ' : ' key, ') + code,
    );
    c.button.classList.remove('capture');
  }

  private release(): void {
    if (this.capture) this.showKey(this.capture);
    this.capture = undefined;
    text('captureStatus', '');
  }

  private row(
    parent: HTMLElement,
    key: string,
    name: string,
    help: string,
    control: HTMLInputElement,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'preference';
    const desc = document.createElement('div'),
      label = document.createElement('label');
    label.textContent = name;
    label.htmlFor = control.id = 'setting-' + key;
    desc.append(label);
    if (help) {
      const note = document.createElement('small');
      note.textContent = help;
      note.id = control.id + '-note';
      control.setAttribute('aria-describedby', note.id);
      desc.append(note);
    }
    row.append(desc, control);
    parent.append(row);
    return row;
  }

  private range(
    parent: HTMLElement,
    key: NumberKey,
    name: string,
    help: string,
    max: number,
    format: (v: number) => string,
    step = 1,
    min = 0,
  ): void {
    const control = document.createElement('input');
    control.type = 'range';
    control.min = String(min);
    control.max = String(max);
    control.step = String(step);
    control.value = String(this.draft[key]);
    const row = this.row(parent, key, name, help, control);
    const value = document.createElement('b');
    row.append(value);
    const change = () => {
      this.draft[key] = control.valueAsNumber;
      value.textContent = format(this.draft[key]);
      control.setAttribute('aria-valuetext', value.textContent);
    };
    control.oninput = change;
    change();
  }

  private toggle(parent: HTMLElement, key: ToggleKey, name: string, help = ''): void {
    const control = document.createElement('input');
    control.type = 'checkbox';
    control.checked = this.draft[key];
    control.onchange = () => {
      this.draft[key] = control.checked;
    };
    this.row(parent, key, name, help, control);
  }
}
