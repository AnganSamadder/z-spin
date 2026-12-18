import type { Kind } from '../state/GameState';
import { tile } from './Tiles';

export function fieldFigure(
  name: string,
  rows: Uint16Array,
  garbage: Uint16Array,
  kind: Kind,
  ids: number[],
  patterns: boolean,
  height = 20,
  markCeiling = false,
) {
  const top = 40 - height;
  const field = document.createElement('figure');
  const caption = document.createElement('figcaption');
  caption.textContent = ids.some((id) => id < 200) ? name + ' (hidden)' : name;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  const coords = ids
    .map((id) => String((id % 10) + 1) + ' / ' + String(40 - Math.floor(id / 10)))
    .join(', ');
  canvas.setAttribute(
    'aria-label',
    kind + ' cells, column from left and row from floor, ' + coords,
  );
  const u = 24;
  canvas.width = 10 * u;
  canvas.height = height * u;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#080f24';
  ctx.fillRect(0, 0, 10 * u, height * u);
  ctx.fillStyle = '#263451';
  for (let y = top; y < 40; y++)
    for (let x = 0; x < 10; x++) {
      ctx.fillRect(x * u, (y - top) * u, 2, 2);
      if (rows[y] & (1 << x)) tile(ctx, garbage[y] ? 'rock' : 'wall', x * u, (y - top) * u, u);
    }
  for (const id of ids)
    tile(ctx, kind, (id % 10) * u, (Math.floor(id / 10) - top) * u, u, patterns);
  if (markCeiling && height > 20) {
    const limit = (height - 20) * u;
    ctx.fillStyle = '#ff536e30';
    ctx.fillRect(0, 0, canvas.width, limit);
    ctx.fillStyle = '#ff8fa2';
    ctx.fillRect(0, limit - 2, canvas.width, 4);
  }
  field.append(caption, canvas);
  return field;
}
