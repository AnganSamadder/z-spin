import type { ActionName, Preferences } from './Settings';
import type { Command, Round } from '../logic/Round';
import type { TetrominoState } from '../../types';

export const PRESS: Partial<Record<ActionName, Command>> = {
  rotateCW: 'rotate',
  rotateCCW: 'rotate_ccw',
  rotate180: 'rotate_180',
  holdPiece: 'hold',
  hardDrop: 'hard_drop',
  moveLeft: 'move_left',
  moveRight: 'move_right',
  softDrop: 'soft_drop',
};

type Move = (command: Command, repeat: boolean) => void;

// Pointer IDs and physical key codes share a repeat clock. The most recently
// pressed direction wins until released. Browser key repeat is never used.
export class InputHandler {
  private pressed = new Map<string, ActionName>();
  private horizontal?: 'moveLeft' | 'moveRight';
  private remaining = 0;
  private down = 0;
  private frame = 0;
  private shiftFrom = 0;
  private dropFrom = 0;
  private turnAt?: number;

  constructor(
    private readonly settings: Preferences,
    private readonly issue: Move,
  ) {}

  get dropping(): boolean {
    for (const action of this.pressed.values()) if (action === 'softDrop') return true;
    return false;
  }

  press(key: string, action: ActionName, at = this.frame): void {
    if (this.pressed.has(key)) return;
    this.pressed.set(key, action);
    const command = PRESS[action];
    if (!command) return;
    if (action === 'moveLeft' || action === 'moveRight') {
      this.horizontal = action;
      this.shiftFrom = at;
      this.turnAt = undefined;
      this.remaining = this.settings.das;
    }
    if (action === 'softDrop') {
      this.dropFrom = at;
      this.down = this.dropDelay;
      this.issue(this.settings.sdf ? 'soft_step' : 'soft_drop', false);
    } else {
      this.issue(command, false);
      if (command.startsWith('rotate') || command === 'hold' || command === 'hard_drop')
        this.delay(at);
    }
  }

  release(key: string, at = this.frame): void {
    const action = this.pressed.get(key);
    this.pressed.delete(key);
    if (action && action === this.horizontal) {
      this.horizontal = Array.from(this.pressed.values())
        .reverse()
        .find((a) => a === 'moveLeft' || a === 'moveRight');
      this.shiftFrom = at;
      this.turnAt = undefined;
      this.remaining = this.settings.das;
    }
  }

  releaseAll(): void {
    this.pressed.clear();
    this.horizontal = undefined;
    this.down = this.remaining = 0;
  }

  delay(at = this.frame): void {
    if (this.settings.dcd) this.turnAt = at;
  }

  private get dropDelay(): number {
    return Math.max(1, (this.settings.gravityValue || 500) / Math.max(1, this.settings.sdf));
  }

  update(delta: number, now = this.frame + delta): void {
    this.frame = now;
    // Only charge the part of this frame for which each input was held.
    const held = (from: number) => Math.min(delta, Math.max(0, now - from));
    const p = this.settings;
    if (this.horizontal) {
      this.remaining -= held(this.shiftFrom);
      if (this.turnAt !== undefined) {
        this.remaining = Math.max(this.remaining, p.dcd - held(this.turnAt));
        if (now >= this.turnAt) this.turnAt = undefined;
      }
      const left = this.horizontal === 'moveLeft';
      if (this.remaining <= 0 && !p.arr) {
        this.issue(left ? 'move_to_left' : 'move_to_right', true);
        this.remaining = 0;
      } else {
        while (this.remaining <= 0 && p.arr > 0) {
          this.issue(left ? 'move_left' : 'move_right', true);
          this.remaining += p.arr;
        }
      }
    }
    if (this.dropping) {
      if (!p.sdf) this.issue('soft_drop', true);
      else {
        this.down -= held(this.dropFrom);
        while (this.down <= 0) {
          this.issue('soft_step', true);
          this.down += this.dropDelay;
        }
      }
    }
  }
}

export class FallClock {
  private piece: TetrominoState | null = null;
  private fall = 0;
  private lock = 0;
  private resets = 0;

  update(
    game: Round,
    delta: number,
    gravity: number,
    dropping: boolean,
    issue: (cmd: Command) => void,
  ): void {
    const s = game.state;
    if (!s.currentTetromino || game.status !== 'playing') return;
    if (this.piece !== s.currentTetromino) {
      this.piece = s.currentTetromino;
      this.fall = this.lock = this.resets = 0;
    }
    if (s.isPieceLanded) {
      if (this.resets !== s.lockResetsCount) this.lock = 0;
      this.resets = s.lockResetsCount;
      this.lock += delta;
      if (this.lock >= 500 || this.resets >= s.maxLockResets) issue('lock');
      return;
    }
    this.lock = this.resets = 0;
    if (gravity === 0 || dropping) return;
    this.fall += delta;
    while (this.fall >= gravity && !s.isPieceLanded && this.piece === s.currentTetromino) {
      this.fall -= gravity;
      issue('gravity');
    }
  }
}
