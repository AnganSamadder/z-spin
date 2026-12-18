import { Random } from '../state/Random';

// A fixed sky, redrawn only when the viewport changes. The ridges sit below
// the readouts. Star positions have no connection to a game's seed.
export function drawSky(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const scale = Math.min(2, window.devicePixelRatio);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  ctx.scale(scale, scale);
  const night = ctx.createLinearGradient(0, 0, 0, h);
  [
    [0, '#090e1e'],
    [0.36, '#111831'],
    [0.69, '#1f2344'],
    [0.8, '#352642'],
    [1, '#090f1e'],
  ].forEach(([at, color]) => night.addColorStop(Number(at), String(color)));
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  glow(w * 0.38, h * 0.65, w * 0.46, '#b54a9f32');
  glow(w * 0.86, h * 0.46, w * 0.44, '#3658c137');
  glow(w * 0.5, h * 0.85, w * 0.48, '#d15b6b50');

  const rng = new Random(304791);
  for (let i = 0; i < (w * h) / 1900; i++) {
    const x = rng.next() * w,
      y = rng.next() * h * 0.79;
    const m = rng.next();
    const size = 0.4 + Math.pow(m, 4) * 1.3;
    ctx.fillStyle = 'rgba(205,222,255,' + (0.12 + 0.44 * m) + ')';
    ctx.fillRect(x, y, size, size);
    if (m > 0.991) {
      ctx.fillRect(x - 2, y + 0.5, 6, 0.65);
      ctx.fillRect(x + 0.5, y - 2, 0.65, 6);
      glow(x, y, 8, '#8cdfff2a');
    }
  }
  // Thin orbit arcs frame the board without crossing the playing surface.
  ctx.lineWidth = 0.75;
  for (const [i, f] of [0.37, 0.39, 0.47, 0.53].entries()) {
    ctx.strokeStyle = i === 0 ? '#9aaafb1f' : '#b2b1fc0e';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.72, w * f, h * 0.54 + i * 10, -0.12, Math.PI * 1.02, Math.PI * 1.9);
    ctx.stroke();
  }
  for (let layer = 0; layer < 4; layer++) {
    const ridge: [number, number][] = [];
    const size = Math.max(18, w / 48);
    for (let i = -1; i <= w / size + 1; i++) {
      const x = size * (i + rng.next() * 0.55);
      const edge = Math.pow(Math.abs(x / w - 0.5) * 2, 2);
      const y =
        h *
        (0.73 +
          layer * 0.06 -
          edge * (0.105 + 0.043 * Math.sin(i * 0.38 + layer)) -
          0.022 * Math.sin(i * 0.7 - layer) +
          (0.5 - rng.next()) * 0.054);
      ridge.push([x, y]);
    }
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const [x, y] of ridge) ctx.lineTo(x, y);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = ['#222340', '#191d37', '#11172d', '#0b1123'][layer];
    ctx.fill();
    ctx.strokeStyle = ['#a473a351', '#796eae3a', '#657db832', '#657db824'][layer];
    ctx.stroke();
    for (let i = 1; i < ridge.length; i++) {
      const [x, y] = ridge[i],
        [left, prev] = ridge[i - 1];
      ctx.fillStyle = y < prev ? '#ac9bcc09' : '#04081b15';
      ctx.beginPath();
      ctx.moveTo(left, prev);
      ctx.lineTo(x, y);
      ctx.lineTo((left + x) / 2 + size * (rng.next() * 2 - 1), Math.max(y, prev) + h * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  }
}
