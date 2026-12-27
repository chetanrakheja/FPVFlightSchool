import { t as tr } from '../lang';
import { MathUtils, Vector3 } from 'three';
import type { StickHint } from '../lessons/types';
import type { Drone, Sticks } from '../sim/drone';
import type { Rect } from '../sim/sites';
import { rad } from '../sim/world';
import { h, setText } from './dom';
import { drawFinder } from './finder';
import type { Finder } from '../modes/types';

export interface HudState {
  drone: Drone; sticks: Sticks; hint?: StickHint; stickMode: 1 | 2; fpv: boolean; /** Show the tilt instrument. */ gauge: boolean; /** Colour of the cross. */ cross: string; tilt: number; fov: number;
  target: { x: number; y: number; front: boolean; dx: number; dy: number; dist: number; label?: string; color?: string; quiet?: boolean } | null;
  /** Plan of a plot being mapped, sprayed or searched. North is up. */
  plan: { id: object; version: number; nx: number; nz: number; good: Uint8Array | null; some: Float32Array | null; area: Rect; way: [number, number][]; leg: number; dots: [number, number][]; at: [number, number] } | null;
  /** Circle in the middle of the picture where a part or a person must be. */
  focus: { angle: number; part: number; ok: boolean } | null;
  /** Frame round the picture from the camera that looks down. */
  down: Box | null;
  /** Small map: where the goal is, seen from above with the nose up. Metres, plus the size of the goal. */
  map: { right: number; ahead: number; r: number; up: number; tall: number; ok: boolean } | null;
  /** Lines of a film camera, instead of the cross. */
  finder?: Finder | null;
  touch: boolean; keyboard: boolean;
  /** Metres of free air straight below the drone. */ clear: number; /** Metres above the start. */ above: number; time: number; extra: string; warn: string; home: number;
}
export const MODE_NAME = { angle: 'Self-level', horizon: 'Horizon', acro: 'Acro' };
export interface Box { x: number; y: number; w: number; h: number }
/** Free space at the left for a plan or a second picture, clear of the readings and the sticks. */
export function sideBox(touch: boolean, W = innerWidth, H = innerHeight): Box {
  const tall = touch && H > W, y = tall ? Math.round(H * 0.31) : touch ? 104 : 132, size = Math.min(touch ? 112 : 190, H - (tall ? 375 : touch ? 164 : 160) - y);
  return { x: touch ? 18 : 24, y, w: size, h: size };
}
const INK = 'rgba(12,20,17,.62)', PAPER = '#fffaf0', ORANGE = '#ff5a1f';

/** Metres that the height bar shows above the drone, and below it. */
export const BAR = 5;
/** The part of the height bar that a goal fills, in metres from the drone. `off` is not 0 when the goal is beyond the bar. */
export function heightBand(up: number, tall: number) {
  const top = Math.min(BAR, up + tall), bottom = Math.max(-BAR, up - tall);
  return { top, bottom, off: up - tall >= BAR ? 1 : up + tall <= -BAR ? -1 : 0 };
}

/** Draws two stick boxes. Also used on the controller page. */
export function drawSticks(c: CanvasRenderingContext2D, cx: number, y: number, size: number, gap: number, s: Sticks, mode: 1 | 2, hint?: StickHint, keys = false) {
  const t = s.throttle * 2 - 1;
  const L = mode === 2 ? [s.yaw, t] : [s.yaw, s.pitch], R = mode === 2 ? [s.roll, s.pitch] : [s.roll, t];
  const ht = hint?.throttle === undefined ? undefined : hint.throttle * 2 - 1;
  const show = { l: [hint?.yaw, mode === 2 ? ht : hint?.pitch], r: [hint?.roll, mode === 2 ? hint?.pitch : ht] };
  const one = (x: number, v: number[], g: (number | undefined)[]) => {
    const r = size / 2, k = keys ? r - 22 : r * 0.78;
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - r, y - r, size, size, size * 0.14); c.fill();
    c.strokeStyle = 'rgba(255,250,240,.28)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - k, y); c.lineTo(x + k, y); c.moveTo(x, y - k); c.lineTo(x, y + k); c.stroke();
    if (keys) {
      const [up, down] = (v === L) === (mode === 2) ? ['W', 'S'] : ['↑', '↓'], [left, right] = v === L ? ['A', 'D'] : ['←', '→'];
      c.save(); c.font = 'bold 15px sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = PAPER;
      const edge = r - 9;
      c.fillText(left, x - edge, y); c.fillText(right, x + edge, y);
      c.fillText(up, x, y - edge); c.fillText(down, x, y + edge); c.restore();
    }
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
    above: h('small'), alt: h('b'), speed: h('b'), volts: h('b'), time: h('b'), mode: h('span', { class: 'mode' }), motors: h('b'), home: h('b'), warn: h('div', { class: 'osd-warn' }), extra: h('b'),
  };
  constructor(private readonly canvas: HTMLCanvasElement, readonly root: HTMLElement) {
    this.c = canvas.getContext('2d')!;
    const cell = (cls: string, label: string, b: HTMLElement) => h('div', { class: `osd ${cls}` }, h('span', {}, label), b);
    root.append(h('div', { class: 'osd bl' }, h('span', {}, 'height'), this.cells.alt, this.cells.above), cell('br', 'speed', this.cells.speed), cell('tl', 'battery', this.cells.volts), h('div', { class: 'osd tr' }, this.cells.mode, this.cells.time), cell('bl2', 'motors', this.cells.motors), cell('br2', 'home', this.cells.home), this.cells.warn);
    this.resize();
  }
  resize() { const r = Math.min(devicePixelRatio, 2); this.canvas.width = innerWidth * r; this.canvas.height = innerHeight * r; this.c.setTransform(r, 0, 0, r, 0, 0); }
  clear() { this.c.clearRect(0, 0, innerWidth, innerHeight); }

  draw(s: HudState) {
    const c = this.c, d = s.drone, W = innerWidth, H = innerHeight, set = setText;
    this.clear();
    set(this.cells.alt, `${s.clear.toFixed(1)} m`);
    // Over a roof or a hill the two heights differ. Tasks name the height above the start.
    set(this.cells.above, Math.abs(s.above - s.clear) > 1 ? `${s.above.toFixed(0)} m from start` : ''); set(this.cells.speed, `${(d.speed * 3.6).toFixed(0)} km/h`);
    set(this.cells.volts, `${d.cellVolts.toFixed(2)} V`); set(this.cells.time, `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}${s.extra}`);
    set(this.cells.mode, MODE_NAME[d.mode]); this.cells.mode.dataset.mode = d.mode; set(this.cells.motors, d.crashed ? 'crashed' : d.armed ? 'on' : 'off'); set(this.cells.home, `${s.home.toFixed(0)} m`);
    set(this.cells.warn, s.warn);

    if (s.fpv && s.finder) drawFinder(c, s.finder, s.fov, W, H); else if (s.fpv) this.horizon(d, s.tilt, s.fov, W, H, s.cross);
    if (s.fpv && s.focus) this.circle(s.focus, s.fov, W, H);
    if (s.down) { const b = s.down; c.strokeStyle = PAPER; c.lineWidth = 2; c.strokeRect(b.x, b.y, b.w, b.h); c.font = '500 12px Barlow, sans-serif'; c.textAlign = 'left'; c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.8)'; const down = tr('looking down'); c.strokeText(down, b.x + 6, b.y + 15); c.fillStyle = PAPER; c.fillText(down, b.x + 6, b.y + 15); }
    if (s.plan) this.plot(s.plan, d, s.touch, W, H);
    const size = Math.min(104, W * 0.2, H * 0.2);
    if (s.target) this.marker(s.target, W, H, s.touch ? H - (H > W ? 290 : 176) : H - size - 70);
    if (!s.touch) {
      drawSticks(c, W / 2, H - size / 2 - 30, size, 14, s.sticks, s.stickMode, s.hint, s.keyboard);
      const words = s.stickMode === 2 ? ['climb and turn', 'move'] : ['move and turn', 'climb'];
      c.font = '500 13px Barlow, sans-serif'; c.textAlign = 'center';
      words.map(tr).forEach((w, i) => { const x = W / 2 + (i ? 1 : -1) * (size / 2 + 7); c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.7)'; c.strokeText(w, x, H - 12); c.fillStyle = PAPER; c.fillText(w, x, H - 12); });
    }
    { const tall = s.touch && H > W; this.breeze(d, W - (s.touch ? 58 : 76), tall ? H * 0.31 + 36 : s.touch ? 140 : 172, s.touch ? 30 : 38); }
    if (s.gauge) {
      const tall = s.touch && H > W;
      if (s.touch) this.attitude(d, tall ? W / 2 : W / 2 - 92, tall ? H - 236 : H - 116, tall ? 28 : 32); else this.attitude(d, W / 2 - size * 1.5 - 34, H - size / 2 - 30, size / 2);
    }
    if (s.map) {
      const tall = s.touch && H > W, R = s.touch ? (tall ? 25 : 32) : size / 2;
      this.radar(s.map, s.touch ? W / 2 - 8 : W / 2 + size * 1.5 + 34, s.touch ? H - (tall ? 158 : 108) : H - size / 2 - 30, R);
    }
  }

  private horizon(d: Drone, tilt: number, fov: number, W: number, H: number, color: string) {
    const c = this.c, f = d.forward, u = d.up;
    // A camera on a gimbal stays level, whatever the drone does.
    const level = !!d.spec.gimbal, pitch = level ? 0 : Math.asin(MathUtils.clamp(f.y, -1, 1)), rightY = f.z * u.x - f.x * u.z;
    const roll = level ? 0 : Math.atan2(-rightY, u.y);
    const at = pitch + rad(tilt) * Math.cos(roll);
    c.save(); c.translate(W / 2, H / 2);
    // An outline in the opposite shade keeps it visible on sky, grass and walls.
    const edge = color === '#101512' ? 'rgba(255,250,240,.75)' : 'rgba(12,20,17,.7)', twice = (wide: number, path: () => void) => { for (const [style, w] of [[edge, wide + 2.5], [color, wide]] as const) { c.strokeStyle = style; c.lineWidth = w; c.beginPath(); path(); c.stroke(); } };
    c.lineCap = 'round'; twice(2.5, () => { c.moveTo(-10, 0); c.lineTo(10, 0); c.moveTo(0, -10); c.lineTo(0, 10); });
    if (Math.abs(at) < rad(fov / 2) * 0.9) {
      c.rotate(-roll); const y = (Math.tan(at) / Math.tan(rad(fov) / 2)) * (H / 2), w = Math.min(170, W * 0.2);
      c.globalAlpha = 0.75; twice(2, () => { c.moveTo(-w, y); c.lineTo(-w * 0.35, y); c.moveTo(w * 0.35, y); c.lineTo(w, y); });
    }
    c.restore();
  }

  /** Which way the wind pushes, with the nose of the drone at the top. */
  private breeze(d: Drone, x: number, y: number, R: number) {
    const w = d.windNow(this.wind), speed = Math.hypot(w.x, w.z); if (Math.hypot(d.wind.x, d.wind.z) < 0.3) return;
    const c = this.c, f = rad(d.heading), right = w.x * Math.cos(f) + w.z * Math.sin(f), ahead = w.x * Math.sin(f) - w.z * Math.cos(f), a = Math.atan2(right, ahead), long = R * (0.55 + Math.min(1, speed / 9) * 0.35);
    c.fillStyle = INK; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,250,240,.55)'; c.beginPath(); c.moveTo(x, y - R + 3); c.lineTo(x + 5, y - R + 12); c.lineTo(x - 5, y - R + 12); c.closePath(); c.fill();
    c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = c.fillStyle = '#8fd3ff'; c.lineWidth = R * 0.13; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, long * 0.8); c.lineTo(0, -long * 0.35); c.stroke(); c.beginPath(); c.moveTo(0, -long); c.lineTo(R * 0.3, -long * 0.3); c.lineTo(-R * 0.3, -long * 0.3); c.closePath(); c.fill(); c.restore();
    c.font = '600 13px Barlow, sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.8)'; const says = tr(`wind ${(speed * 3.6).toFixed(0)} km/h`); c.strokeText(says, x, y + R + 16); c.fillStyle = PAPER; c.fillText(says, x, y + R + 16);
  }
  private readonly wind = new Vector3();

  /** Tilt, seen from behind: the horizon stays still and the drone moves, just as in the picture. Below the line means nose down. */
  private attitude(d: Drone, x: number, y: number, R: number) {
    const c = this.c, f = d.forward, u = d.up, pitch = Math.asin(MathUtils.clamp(f.y, -1, 1)), roll = Math.atan2(-(f.z * u.x - f.x * u.z), u.y);
    const off = MathUtils.radToDeg(Math.acos(MathUtils.clamp(u.y, -1, 1))), level = off < 5, k = (R * 0.8) / rad(60);
    c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip();
    c.fillStyle = 'rgba(52,108,150,.82)'; c.fillRect(x - R, y - R, R * 2, R); c.fillStyle = 'rgba(92,72,44,.85)'; c.fillRect(x - R, y, R * 2, R);
    c.strokeStyle = 'rgba(255,250,240,.45)'; c.lineWidth = 1; c.beginPath(); for (const a of [-40, -20, 20, 40]) { const w = R * (Math.abs(a) === 20 ? 0.22 : 0.34); c.moveTo(x - w, y + rad(a) * k); c.lineTo(x + w, y + rad(a) * k); } c.stroke();
    c.strokeStyle = PAPER; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - R, y); c.lineTo(x + R, y); c.stroke();
    c.translate(x, y - pitch * k); c.rotate(roll); const w = R * 0.62, col = level ? '#6fe0a0' : ORANGE;
    for (const [style, wide] of [['rgba(12,20,17,.75)', R * 0.17 + 3], [col, R * 0.17]] as const) { c.strokeStyle = style; c.lineWidth = wide * 0.55; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w, 0); c.lineTo(w, 0); c.moveTo(0, 0); c.lineTo(0, -R * 0.2); for (const s of [-1, 1]) { c.moveTo(s * w - R * 0.16, -R * 0.13); c.lineTo(s * w + R * 0.16, -R * 0.13); } c.stroke(); }
    c.restore(); c.strokeStyle = 'rgba(12,20,17,.7)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
    const says = tr(level ? 'level' : `tilt ${off.toFixed(0)}°`), below = y + R + (R > 40 ? 18 : 14); c.font = `600 ${R > 40 ? 13 : 12}px Barlow, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.8)'; c.strokeText(says, x, below); c.fillStyle = level ? '#6fe0a0' : PAPER; c.fillText(says, x, below);
  }

  private circle(f: NonNullable<HudState['focus']>, fov: number, W: number, H: number) {
    // A tall phone screen uses a wider lens (see View.update).
    const lens = W < H ? Math.max(fov, Math.min(112, (Math.atan((Math.tan(rad(34)) * H) / W) * 360) / Math.PI)) : fov, c = this.c, r = (Math.tan(rad(f.angle)) / Math.tan(rad(lens / 2))) * (H / 2);
    c.lineWidth = 2; c.strokeStyle = f.ok ? '#6fe0a0' : 'rgba(255,250,240,.7)'; c.setLineDash([10, 8]); c.beginPath(); c.arc(W / 2, H / 2, r, 0, 7); c.stroke(); c.setLineDash([]);
    if (f.part > 0) { c.lineWidth = 6; c.strokeStyle = '#6fe0a0'; c.beginPath(); c.arc(W / 2, H / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, f.part) * Math.PI * 2); c.stroke(); }
  }

  private readonly cellsCanvas = document.createElement('canvas'); private drawn: { id: object | null; version: number } = { id: null, version: -1 };
  private plot(p: NonNullable<HudState['plan']>, d: Drone, touch: boolean, W: number, H: number) {
    const c = this.c, a = p.area, w = a.x1 - a.x0, h = a.z1 - a.z0, { x, y, w: size } = sideBox(touch, W, H), k = (size - 10) / Math.max(w, h);
    if (size < 44) return;
    const X = (v: number) => x + 5 + (v - a.x0) * k, Y = (v: number) => y + 5 + (v - a.z0) * k;
    c.fillStyle = INK; c.beginPath(); c.roundRect(x, y, w * k + 10, h * k + 10, 6); c.fill();
    if (p.good && p.some) {
      if (this.drawn.id !== p.id || this.drawn.version !== p.version) {
        this.drawn = { id: p.id, version: p.version }; this.cellsCanvas.width = p.nx; this.cellsCanvas.height = p.nz;
        const g = this.cellsCanvas.getContext('2d')!, img = g.createImageData(p.nx, p.nz);
        for (let i = 0; i < p.good.length; i++) img.data.set(p.good[i] ? [62, 200, 118, 255] : p.some[i] > 0 ? [255, 140, 40, 255] : [255, 250, 240, 40], i * 4);
        g.putImageData(img, 0, 0);
      }
      c.imageSmoothingEnabled = false; c.drawImage(this.cellsCanvas, X(a.x0), Y(a.z0), w * k, h * k);
    }
    for (let i = 0; i + 1 < p.way.length; i += 2) { c.strokeStyle = i === (p.leg % p.way.length >> 1) * 2 ? ORANGE : 'rgba(255,250,240,.55)'; c.lineWidth = i === (p.leg % p.way.length >> 1) * 2 ? 2.5 : 1; c.beginPath(); c.moveTo(X(p.way[i][0]), Y(p.way[i][1])); c.lineTo(X(p.way[i + 1][0]), Y(p.way[i + 1][1])); c.stroke(); }
    for (const [u, v] of p.dots) { c.fillStyle = '#6fe0a0'; c.strokeStyle = '#0c1411'; c.lineWidth = 1.5; c.beginPath(); c.arc(X(u), Y(v), 4.5, 0, 7); c.fill(); c.stroke(); }
    const lim = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    c.save(); c.translate(lim(X(p.at[0]), x, x + w * k + 10), lim(Y(p.at[1]), y, y + h * k + 10)); c.rotate(rad(d.heading)); c.fillStyle = PAPER; c.strokeStyle = '#0c1411'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 6); c.lineTo(-5.5, 6); c.closePath(); c.stroke(); c.fill(); c.restore();
  }

  /** Top view with the nose pointing up, and a height bar beside it. */
  private radar(m: NonNullable<HudState['map']>, x: number, y: number, R: number) {
    const c = this.c, col = m.ok ? '#6fe0a0' : ORANGE, k = (R * 0.42) / m.r;
    c.fillStyle = INK; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.beginPath(); c.roundRect(x + R + 6, y - R, 12, R * 2, 6); c.fill();
    const d = Math.hypot(m.right, m.ahead) * k, lim = R * 0.92, f = d > lim ? lim / d : 1, gx = x + m.right * k * f, gy = y - m.ahead * k * f;
    c.save(); c.beginPath(); c.arc(x, y, R - 1, 0, 7); c.clip();
    c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.arc(gx, gy, m.r * k, 0, 7); c.stroke(); c.restore();
    c.fillStyle = PAPER; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 5, y + 5); c.lineTo(x - 5, y + 5); c.closePath(); c.fill();
    // Height: the band is the goal, the white mark is the drone. The scale is always the same: 5 m up and 5 m down, a line for each metre.
    const bx = x + R + 6, half = R - 4, { top, bottom, off } = heightBand(m.up, m.tall), px = half / BAR;
    c.fillStyle = 'rgba(255,250,240,.35)'; for (let i = 1 - BAR; i < BAR; i++) c.fillRect(bx, y - i * px - 0.5, 4, 1);
    c.fillStyle = col;
    if (off) { const s = Math.sign(off), ty = y - s * half; c.beginPath(); c.moveTo(bx + 6, ty); c.lineTo(bx + 12, ty + s * 9); c.lineTo(bx, ty + s * 9); c.closePath(); c.fill(); }
    else { const tall = Math.max(3, (top - bottom) * px); c.fillRect(bx, y - ((top + bottom) / 2) * px - tall / 2, 12, tall); }
    c.fillStyle = PAPER; c.fillRect(bx - 3, y - 1.5, 18, 3);
    const far = Math.abs(m.up), says = `${far < 0.05 ? '' : m.up > 0 ? '↑ ' : '↓ '}${far.toFixed(far < 10 ? 1 : 0)} m`; c.font = `600 ${R > 40 ? 13 : 12}px Barlow, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(12,20,17,.8)';
    const ly = y + R + (R > 40 ? 18 : 14); c.strokeText(says, bx + 2, ly); c.fillStyle = far <= m.tall ? '#6fe0a0' : PAPER; c.fillText(says, bx + 2, ly);
  }

  private age = 0; private card: [number, number, number] = [0, 0, 0];
  private marker(t: NonNullable<HudState['target']>, W: number, H: number, floor: number) {
    // Measured now and then: the card with the task grows and shrinks.
    if (this.age++ % 15 === 0) { const r = document.querySelector('.task')?.getBoundingClientRect(); this.card = r ? [r.left - 20, r.right + 20, r.bottom] : [0, 0, 0]; }
    const c = this.c, m = 64, [l, right, low] = this.card, hidden = t.x > l && t.x < right && t.y - 34 < low + 14;
    c.font = '600 13px "B612 Mono", monospace'; c.textAlign = 'center';
    const text = (en: string, x: number, y: number) => { const s = tr(en); c.lineWidth = 4; c.strokeStyle = 'rgba(12,20,17,.7)'; c.strokeText(s, x, y); c.fillStyle = PAPER; c.fillText(s, x, y); };
    if (t.front && !hidden && t.x > m && t.x < W - m && t.y > m && t.y < H - m) { if (t.label) text(t.label, t.x, t.y - 34); else if (t.dist > 5 && !t.quiet) text(`${t.dist.toFixed(0)} m`, t.x, t.y); return; }
    if (t.dist < 1 && !t.label) return;
    // Off screen: an arrow on an ellipse round the centre, pointing the shortest way there.
    const a = Math.atan2(-t.dy, t.dx), rx = Math.min(W / 2 - m, H * 0.62), ry = H / 2 - m - 20, x = W / 2 + Math.cos(a) * rx, y = Math.max(x > l && x < right ? low + 34 : 0, Math.min(floor, H / 2 + Math.sin(a) * ry));
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = t.color ?? ORANGE; c.strokeStyle = 'rgba(12,20,17,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(20, 0); c.lineTo(-10, -14); c.lineTo(-4, 0); c.lineTo(-10, 14); c.closePath(); c.stroke(); c.fill(); c.restore();
    text(t.quiet ? '' : t.label ?? `${t.dist.toFixed(0)} m`, x - Math.cos(a) * 34, y - Math.sin(a) * 30 + 5);
  }
}
