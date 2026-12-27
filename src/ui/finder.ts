import { t as tr } from '../lang';
import type { Finder } from '../modes/types';
import { FILM } from '../sim/gimbal';
import { rad } from '../sim/world';

const PAPER = 'rgba(255,250,240,.9)', GOOD = '#6fe0a0', WARN = '#ffcf5a', DARK = 'rgba(12,20,17,.75)';
/** The lines a film camera shows: the edge of the film, thirds, a small box for the subject, and the recording light. */
export function drawFinder(c: CanvasRenderingContext2D, f: Finder, fov: number, W: number, H: number) {
  const k = H / 2 / Math.tan(rad(fov) / 2), a = FILM.x * k, b = FILM.y * k, x0 = W / 2 - a, y0 = H / 2 - b, px = W / 2 + f.place[0] * a, py = H / 2 - f.place[1] * b, col = f.ok ? GOOD : WARN;
  c.save(); c.lineCap = 'butt'; c.setLineDash([]);
  c.fillStyle = 'rgba(8,12,11,.34)'; c.beginPath(); c.rect(0, 0, W, H); c.rect(x0, y0, a * 2, b * 2); c.fill('evenodd');
  const both = (wide: number, style: string, path: () => void) => { for (const [s, w] of [[DARK, wide + 2], [style, wide]] as const) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); path(); c.stroke(); } };
  c.strokeStyle = 'rgba(255,250,240,.24)'; c.lineWidth = 1; c.beginPath();
  for (const s of [-1, 1]) { c.moveTo(W / 2 + (s * a) / 3, y0); c.lineTo(W / 2 + (s * a) / 3, y0 + b * 2); c.moveTo(x0, H / 2 + (s * b) / 3); c.lineTo(x0 + a * 2, H / 2 + (s * b) / 3); } c.stroke();
  const n = Math.min(34, a * 0.16);
  both(2.5, PAPER, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = W / 2 + s * a, y = H / 2 + t * b; c.moveTo(x - s * n, y); c.lineTo(x, y); c.lineTo(x, y - t * n); } });
  // The box for the subject has the same meaning as its colour: closed corners when it is right.
  const bx = f.box * a, by = f.box * b, m = f.ok ? bx : bx * 0.35, q = f.ok ? by : by * 0.35;
  both(2, col, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = px + s * bx, y = py + t * by; c.moveTo(x - s * m, y); c.lineTo(x, y); c.lineTo(x, y - t * q); } });
  const text = (t: string, x: number, y: number, style: string, align: CanvasTextAlign, bold = true) => { c.font = `${bold ? 600 : 400} 13px Barlow, sans-serif`; c.textAlign = align; c.lineWidth = 3.5; c.strokeStyle = DARK; c.strokeText(t, x, y); c.fillStyle = style; c.fillText(t, x, y); };
  // Above the box: the lower corners belong to the sticks and the readings. On a short screen the task card is there, so it goes inside.
  const s = Math.floor(f.rec ?? 0), title = tr(`${f.rec === null ? 'READY' : `REC ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}  ${f.name}`);
  const ty = H < 420 ? py - by + 17 : py - by - 8; text(title, px, ty, col, 'center');
  if (f.rec !== null && f.rec % 1 < 0.65) { c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(px - c.measureText(title).width / 2 - 11, ty - 4, 5, 0, 7); c.fill(); }
  // Outside the film: an arrow at its edge, the shortest way to turn.
  const { at } = f; if (!at.front || Math.max(Math.abs(at.x), Math.abs(at.y)) > 1) {
    const turn = at.front ? Math.atan2(-at.y * b, at.x * a) : at.side > 0 ? 0 : Math.PI, x = W / 2 + Math.cos(turn) * a * 0.82, y = H / 2 + Math.sin(turn) * b * 0.7;
    c.translate(x, y); c.rotate(turn); c.fillStyle = WARN; c.strokeStyle = DARK; c.lineWidth = 3; c.beginPath(); c.moveTo(18, 0); c.lineTo(-10, -13); c.lineTo(-4, 0); c.lineTo(-10, 13); c.closePath(); c.stroke(); c.fill();
  }
  c.restore();
}
