import type { Preferences } from '../input/Settings';
import type { Round, Turn } from '../logic/Round';
import type { Kind } from '../state/GameState';
import { cells, type Landing } from '../wasm/Route';
import { KIND_BY_COLOR, PALETTE, tile, UNIT as U } from './Tiles';

type Hint = Pick<Landing, 'type' | 'x' | 'y' | 'rotation'>;

const W = 10 * U,
  H = 21 * U;
const X = (id: number) => (id % 10) * U;
const Y = (id: number) => (Math.floor(id / 10) - 19) * U;

function grid(): HTMLCanvasElement {
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const c = layer.getContext('2d')!;
  const ink = c.createLinearGradient(0, U, 0, H);
  ink.addColorStop(0, '#080d1f');
  ink.addColorStop(0.7, '#0c1429');
  ink.addColorStop(1, '#101a33');
  c.fillStyle = ink;
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#1b2540';
  for (let i = 1; i < 10; i++) c.fillRect(i * U - 1, U, 2, H - U);
  for (let i = 1; i < 21; i++) c.fillRect(0, i * U - 1, W, 2);
  c.fillStyle = '#41506e';
  for (let y = 1; y < 21; y++)
    for (let x = 1; x < 10; x++) c.fillRect(x * U - 1.6, y * U - 1.6, 3.2, 3.2);
  c.fillStyle = '#6d7fae';
  for (let x = 0; x < W; x += 16) c.fillRect(x, U - 2, 7, 2);
  return layer;
}

function footprint(c: CanvasRenderingContext2D, ids: number[], kind: Kind, hint: boolean): void {
  const tint = hint ? '#9af6ff' : PALETTE[kind];
  c.save();
  for (const id of ids) {
    const x = X(id),
      y = Y(id);
    c.fillStyle = tint + (hint ? '4d' : '1f');
    c.fillRect(x + 3, y + 3, U - 6, U - 6);
    c.strokeStyle = tint + (hint ? 'ff' : '96');
    c.lineWidth = hint ? 5 : 3;
    c.beginPath();
    c.roundRect(x + 4, y + 4, U - 8, U - 8, 4);
    c.stroke();
    if (hint) {
      c.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(x + 12 + i * 9, y + 45);
        c.lineTo(x + 31 + i * 9, y + 17);
        c.stroke();
      }
    }
  }
  c.restore();
}

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private grid = grid();
  private game?: Round;
  private revision = -1;
  private impact?: { event: Turn; start: number };
  private hint?: Hint;
  private style = '';
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  render(
    game: Round,
    settings: Preferences,
    now: number,
    hint?: Hint,
    animate = true,
    showActive = true,
  ): void {
    const s = game.state,
      c = this.ctx;
    const effects = animate && settings.effects && !this.reduced.matches;
    const style =
      String(settings.patterns) + settings.ghostPieceEnabled + effects + game.status + showActive;
    if (this.game !== game || !effects) this.impact = undefined;
    else if (game.last && this.last !== game.last) this.impact = { event: game.last, start: now };
    if (
      game === this.game &&
      this.revision === game.revision &&
      !this.impact &&
      this.hint === hint &&
      style === this.style
    )
      return;
    this.style = style;
    this.last = game.last;
    this.game = game;
    this.revision = game.revision;
    this.hint = hint;
    c.drawImage(this.grid, 0, 0);
    for (let y = 19; y < 40; y++)
      for (let x = 0; x < 10; x++) {
        const color = s.board[y][x];
        if (color === null) continue;
        const kind = s.garbage[y] & (1 << x) ? 'rock' : (KIND_BY_COLOR.get(color) ?? 'wall');
        tile(c, kind, x * U, (y - 19) * U, U, settings.patterns);
      }
    const gap = game.dig?.gap;
    if (gap) {
      // Mark the next empty gray cell under the ghost, hint and active piece.
      c.save();
      c.translate((gap.column + 0.5) * U, (gap.row - 18.5) * U);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = U * 0.085;
      c.strokeStyle = gap.cover ? '#ffd787' : '#79f2c8';
      c.beginPath();
      c.moveTo(-U * 0.21, -U * 0.09);
      c.lineTo(0, U * 0.11);
      c.lineTo(U * 0.21, -U * 0.09);
      if (gap.cover) {
        c.moveTo(-U * 0.21, -U * 0.26);
        c.lineTo(U * 0.21, -U * 0.26);
      }
      c.stroke();
      c.restore();
    }
    const piece = s.currentTetromino;
    if (showActive && piece && game.status === 'playing') {
      const { x, y, rotation, typeKey, shape } = piece;
      if (hint) {
        footprint(c, cells(hint.type, hint.x, hint.y, hint.rotation), hint.type, true);
      } else if (settings.ghostPieceEnabled) {
        let floor = y;
        while (!game.physics.checkCollision(x, floor + 1, shape)) floor++;
        if (floor !== y) footprint(c, cells(typeKey, x, floor, rotation), typeKey, false);
      }
      for (const id of cells(typeKey, x, y, rotation))
        tile(c, typeKey, X(id), Y(id), U, settings.patterns);
    }
    if (this.impact) {
      const t = Math.max(
        0,
        (now - this.impact.start) / (this.impact.event.lock.clearedRows.length ? 310 : 135),
      );
      if (t >= 1) this.impact = undefined;
      else this.flash(this.impact.event, t);
    }
  }

  private last?: Turn | null;
  private flash({ lock, rise }: Turn, t: number): void {
    const c = this.ctx;
    const tint = PALETTE[lock.typeKey];
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (lock.dropDistance > 0 && t < 0.65) {
      for (const { x, y } of lock.cells) {
        const base = (y - 19 - rise) * U;
        const top = base - Math.min(lock.dropDistance, 9) * U * (1 - t);
        const g = c.createLinearGradient(0, top, 0, base);
        g.addColorStop(0, tint + '00');
        g.addColorStop(1, tint + '42');
        c.globalAlpha = (0.65 - t) * 0.48;
        c.fillStyle = g;
        c.fillRect(x * U, top, U, base - top);
      }
    }
    if (!lock.clearedRows.length) {
      c.fillStyle = '#fff';
      c.globalAlpha = (1 - t) * 0.22;
      for (const { x, y } of lock.cells) c.fillRect(x * U, (y - rise - 19) * U, U, U);
    }
    for (const y of lock.clearedRows) {
      const base = (y - 18.5 - rise) * U;
      c.globalAlpha = (1 - t) ** 3 * 0.87;
      c.fillStyle = '#fff';
      c.fillRect(0, base - (1 - t) * U * 0.5, W, U * (1 - t));
      for (let i = 0; i < 28; i++) {
        const v = ((i * 131 + y * 29) % 71) / 71;
        const size = 4 + v * 6;
        c.fillStyle = i % 3 ? tint : '#fff';
        c.globalAlpha = (1 - t) * 0.9;
        const dx = (i / 28 - 0.5) * (1 + t * 0.6);
        const dy = -U * (0.7 + v * 3) * t + U * 1.5 * t * t;
        c.fillRect(W * (0.5 + dx), base + dy, size, size);
      }
    }
    c.restore();
  }
}
