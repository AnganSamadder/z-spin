import { TETROMINOES, TETROMINO_KEYS } from '../../constants';
import type { Kind } from '../state/GameState';

export const PALETTE: Record<Kind, string> = {
  I: '#42d8f4',
  O: '#ffd34d',
  T: '#bf7cff',
  S: '#4cdb9c',
  Z: '#ff4667',
  J: '#5288ff',
  L: '#ff923e',
};
export const KIND_BY_COLOR = new Map<number, Kind>(
  TETROMINO_KEYS.map((k) => [TETROMINOES[k].color, k]),
);
type Surface = CanvasRenderingContext2D;
const cache = new Map<string, HTMLCanvasElement>();
export const UNIT = 64;

function face(ctx: Surface, points: number[], fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Paint each tile once at double resolution. The raised edges echo the red
// bevels on the project's Z mark without requiring a texture atlas.
function sprite(kind: Kind | 'rock' | 'wall', patterns: boolean): HTMLCanvasElement {
  const key = kind + String(patterns);
  const old = cache.get(key);
  if (old) return old;
  const tile = document.createElement('canvas');
  tile.width = tile.height = UNIT;
  const ctx = tile.getContext('2d')!;
  const garbage = kind === 'rock';
  const color = garbage ? '#657593' : kind === 'wall' ? '#909cbb' : PALETTE[kind];
  ctx.beginPath();
  ctx.roundRect(1, 1, 62, 62, 6);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 64, 64);
  face(ctx, [0, 0, 64, 0, 54, 10, 10, 10], '#ffffff62');
  face(ctx, [64, 0, 64, 64, 54, 54, 54, 10], '#08042c22');
  face(ctx, [0, 64, 64, 64, 54, 54, 10, 54], '#10051b49');
  face(ctx, [0, 0, 10, 10, 10, 54, 0, 64], '#ffffff2a');
  const shine = ctx.createLinearGradient(4, 6, 40, 60);
  shine.addColorStop(0, '#ffffff33');
  shine.addColorStop(0.5, '#ffffff04');
  shine.addColorStop(1, '#20074214');
  ctx.fillStyle = shine;
  ctx.fillRect(9, 9, 46, 46);
  ctx.strokeStyle = '#ffffff45';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(1, 1, 62, 62);
  if (garbage) {
    ctx.strokeStyle = '#33415f';
    ctx.lineWidth = 4;
    for (let x = 4; x < 33; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x + 12, 44);
      ctx.lineTo(x + 28, 20);
      ctx.stroke();
    }
  } else if (patterns && kind !== 'wall') {
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0d122c';
    ctx.fillText(kind, 32, 33);
  }
  cache.set(key, tile);
  return tile;
}

export function tile(
  ctx: Surface,
  kind: Kind | 'rock' | 'wall',
  x: number,
  y: number,
  size: number,
  patterns = false,
): void {
  ctx.drawImage(sprite(kind, patterns), x, y, size, size);
}

// A preview bitmap can appear in the queue or hold. A bag change
// only needs a copy of the small bitmap, not a new canvas allocation.
const previews = new Map<string, HTMLCanvasElement>();
function preview(key: string, kind: Kind | undefined, patterns: boolean): HTMLCanvasElement {
  const old = previews.get(key);
  if (old) return old;
  const canvas = document.createElement('canvas');
  previews.set(key, canvas);
  canvas.width = 5 * UNIT;
  canvas.height = 3 * UNIT;
  const ctx = canvas.getContext('2d')!;
  if (!kind) {
    ctx.strokeStyle = '#536688';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.roundRect(UNIT * 1.55, UNIT * 0.55, UNIT * 1.9, UNIT * 1.9, 10);
    ctx.stroke();
    return canvas;
  }
  const rows = TETROMINOES[kind].shapes[0];
  const points: [number, number][] = [];
  rows.forEach((row, y) =>
    row.forEach((filled, x) => {
      if (filled) points.push([x, y]);
    }),
  );
  const offsets = [0, 1].map((i) => {
    const coords = points.map((p) => p[i]);
    return (((i ? 2 : 4) - Math.min(...coords) - Math.max(...coords)) * UNIT) / 2;
  });
  for (const [x, y] of points)
    tile(ctx, kind, offsets[0] + x * UNIT, offsets[1] + y * UNIT, UNIT, patterns);
  return canvas;
}
export function drawPreview(
  canvas: HTMLCanvasElement,
  kind: Kind | undefined,
  patterns = false,
): void {
  const key = String(kind) + String(patterns);
  if (canvas.dataset.shape === key) return;
  canvas.dataset.shape = key;
  canvas.setAttribute('aria-label', kind ?? 'Empty');
  const bitmap = preview(key, kind, patterns);
  if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
  if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(bitmap, 0, 0);
}
