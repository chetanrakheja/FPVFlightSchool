import { MathUtils } from 'three';
import type { StickHint } from '../lessons/types';
import type { Drone, Sticks } from '../sim/drone';
import { rad } from '../sim/world';
import { h } from './dom';

export interface HudState {
  drone: Drone; sticks: Sticks; hint?: StickHint; stickMode: 1 | 2; fpv: boolean; tilt: number; fov: number;
  target: { x: number; y: number; front: boolean; dx: number; dy: number; dist: number; label?: string; color?: string } | null;
  /** Small map: where the goal is, seen from above with the nose up. Metres, plus the size of the goal. */
  map: { right: number; ahead: number; r: number; up: number; tall: number; ok: boolean } | null;
  touch: boolean;
  agl: number; time: number; extra: string; warn: string; home: number;
}
const INK = 'rgba(12,20,17,.62)', PAPER = '#fffaf0', ORANGE = '#ff5a1f';

/** Draws two stick boxes. Also used on the controller page. */
export function drawSticks(c: CanvasRenderingContext2D, cx: number, y: number, size: number, gap: number, s: Sticks, mode: 1 | 2, hint?: StickHint) {
  const t = s.throttle * 2 - 1;
  const L = mode === 2 ? [s.yaw, t] : [s.yaw, s.pitch], R = mode === 2 ? [s.roll, s.pitch] : [s.roll, t];
  const ht = hint?.throttle === undefined ? undefined : hint.throttle * 2 - 1;
  const show = { l: [hint?.yaw, mode === 2 ? ht : hint?.pitch], r: [hint?.roll, mode === 2 ? hint?.pitch : ht] };
  const one = (x: number, v: number[], g: (number | undefined)[]) => {
    const r = size / 2, k = r * 0.78;
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - r, y - r, size, size, size * 0.14); c.fill();
    c.strokeStyle = 'rgba(255,250,240,.28)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - k, y); c.lineTo(x + k, y); c.moveTo(x, y - k); c.lineTo(x, y + k); c.stroke();
    if (g[0] !== undefined || g[1] !== undefined) {
      c.strokeStyle = ORANGE; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.arc(x + (g[0] ?? 0) * k, y - (g[1] ?? v[1]) * k, size * 0.13, 0, 7); c.stroke(); c.setLineDash([]);
    }
    c.fillStyle = PAPER; c.beginPath(); c.arc(x + v[0] * k, y - v[1] * k, size * 0.075, 0, 7); c.fill();
  };
  one(cx - gap / 2 - size / 2, L, show.l); one(cx + gap / 2 + size / 2, R, show.r);
}

export class Hud {
  private readonly c: CanvasRenderingContext2D;
  private readonly cells = {
    alt: h('b'), speed: h('b'), volts: h('b'), time: h('b'), mode: h('b'), home: h('b'), warn: h('div', { class: 'osd-warn' }), extra: h('b'),
  };
  constructor(private readonly canvas: HTMLCanvasElement, readonly root: HTMLElement) {
    this.c = canvas.getContext('2d')!;
    const cell = (cls: string, label: string, b: HTMLElement) => h('div', { class: `osd ${cls}` }, h('span', {}, label), b);
    root.append(cell('bl', 'height', this.cells.alt), cell('br', 'speed', this.cells.speed), cell('tl', 'battery', this.cells.volts), cell('tr', 'time', this.cells.time), cell('bl2', 'mode', this.cells.mode), cell('br2', 'home', this.cells.home), this.cells.warn);
    this.resize();
  }
  resize() { const r = Math.min(devicePixelRatio, 2); this.canvas.width = innerWidth * r; this.canvas.height = innerHeight * r; this.c.setTransform(r, 0, 0, r, 0, 0); }
  clear() { this.c.clearRect(0, 0, innerWidth, innerHeight); }

  draw(s: HudState) {
    const c = this.c, d = s.drone, W = innerWidth, H = innerHeight, set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
    this.clear();
    set(this.cells.alt, `${s.agl.toFixed(1)} m`); set(this.cells.speed, `${(d.speed * 3.6).toFixed(0)} km/h`);
    set(this.cells.volts, `${d.cellVolts.toFixed(2)} V`); set(this.cells.time, `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}${s.extra}`);
    set(this.cells.mode, `${{ angle: 'self-level', horizon: 'horizon', acro: 'acro' }[d.mode]}, ${d.crashed ? 'crashed' : d.armed ? 'motors on' : 'motors off'}`); set(this.cells.home, `${s.home.toFixed(0)} m`);
    set(this.cells.warn, s.warn);

    if (s.fpv) this.horizon(d, s.tilt, s.fov, W, H);
    if (s.target) this.marker(s.target, W, H);
    const size = Math.min(104, W * 0.2, H * 0.2);
    if (!s.touch) {
      drawSticks(c, W / 2, H - size / 2 - 30, size, 14, s.sticks, s.stickMode, s.hint);
      const words = s.stickMode === 2 ? ['climb and turn', 'move'] : ['move and turn', 'climb'];
      c.font = '500 13px Barlow, sans-serif'; c.textAlign = 'center';
      words.forEach((w, i) => { const x = W / 2 + (i ? 1 : -1) * (size / 2 + 7); c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.7)'; c.strokeText(w, x, H - 12); c.fillStyle = PAPER; c.fillText(w, x, H - 12); });
    }
    if (s.map) {
      const tall = s.touch && H > W, R = s.touch ? (tall ? 25 : 32) : size / 2;
      this.radar(s.map, s.touch ? W / 2 - 8 : W / 2 + size * 1.5 + 34, s.touch ? H - (tall ? 158 : 108) : H - size / 2 - 30, R);
    }
  }

  private horizon(d: Drone, tilt: number, fov: number, W: number, H: number) {
    const c = this.c, f = d.forward, u = d.up;
    const pitch = Math.asin(MathUtils.clamp(f.y, -1, 1)), rightY = f.z * u.x - f.x * u.z;
    const roll = Math.atan2(-rightY, u.y);
    const at = pitch + rad(tilt) * Math.cos(roll);
    c.save(); c.translate(W / 2, H / 2);
    c.strokeStyle = 'rgba(255,250,240,.85)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.moveTo(0, -9); c.lineTo(0, 9); c.stroke();
    if (Math.abs(at) < rad(fov / 2) * 0.9) {
      c.rotate(-roll); const y = (Math.tan(at) / Math.tan(rad(fov) / 2)) * (H / 2), w = Math.min(170, W * 0.2);
      c.strokeStyle = 'rgba(255,250,240,.6)'; c.beginPath(); c.moveTo(-w, y); c.lineTo(-w * 0.35, y); c.moveTo(w * 0.35, y); c.lineTo(w, y); c.stroke();
    }
    c.restore();
  }

  /** Top view with the nose pointing up, and a height bar beside it. */
  private radar(m: NonNullable<HudState['map']>, x: number, y: number, R: number) {
    const c = this.c, col = m.ok ? '#6fe0a0' : ORANGE, k = (R * 0.42) / m.r;
    c.fillStyle = INK; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.beginPath(); c.roundRect(x + R + 6, y - R, 12, R * 2, 6); c.fill();
    const d = Math.hypot(m.right, m.ahead) * k, lim = R * 0.92, f = d > lim ? lim / d : 1, gx = x + m.right * k * f, gy = y - m.ahead * k * f;
    c.save(); c.beginPath(); c.arc(x, y, R - 1, 0, 7); c.clip();
    c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.arc(gx, gy, m.r * k, 0, 7); c.stroke(); c.restore();
    c.fillStyle = PAPER; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 5, y + 5); c.lineTo(x - 5, y + 5); c.closePath(); c.fill();
    // Height: the band is the goal, the white mark is the drone.
    const h = (R * 0.42) / m.tall, by = Math.max(y - R + 6, Math.min(y + R - 6, y - m.up * h));
    c.fillStyle = col; c.fillRect(x + R + 6, Math.max(y - R + 4, Math.min(y + R - 8, by - m.tall * h)), 12, Math.min(m.tall * h * 2, 2 * R - 8 - Math.abs(by - y) * 0.5));
    c.fillStyle = PAPER; c.fillRect(x + R + 3, y - 1.5, 18, 3);
  }

  private marker(t: NonNullable<HudState['target']>, W: number, H: number) {
    const c = this.c, m = 64;
    c.font = '600 13px "B612 Mono", monospace'; c.textAlign = 'center';
    const text = (s: string, x: number, y: number) => { c.lineWidth = 4; c.strokeStyle = 'rgba(12,20,17,.7)'; c.strokeText(s, x, y); c.fillStyle = PAPER; c.fillText(s, x, y); };
    if (t.front && t.x > m && t.x < W - m && t.y > m && t.y < H - m) { if (t.label) text(t.label, t.x, t.y - 34); else if (t.dist > 5) text(`${t.dist.toFixed(0)} m`, t.x, t.y); return; }
    // Off screen: an arrow on an ellipse round the centre, pointing the shortest way there.
    const a = Math.atan2(-t.dy, t.dx), rx = Math.min(W / 2 - m, H * 0.62), ry = H / 2 - m - 20, x = W / 2 + Math.cos(a) * rx, y = H / 2 + Math.sin(a) * ry;
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = t.color ?? ORANGE; c.strokeStyle = 'rgba(12,20,17,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(20, 0); c.lineTo(-10, -14); c.lineTo(-4, 0); c.lineTo(-10, 14); c.closePath(); c.stroke(); c.fill(); c.restore();
    text(t.label ?? `${t.dist.toFixed(0)} m`, x - Math.cos(a) * 34, y - Math.sin(a) * 30 + 5);
  }
}
