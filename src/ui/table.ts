import { t } from '../lang';
import type { MapId } from '../sim/maps';
import { h, setMark } from './dom';
import { drawMap, sharp, type Sight } from './plan';

/** What lies on the table: gates or tasks. The table only knows where they are. */
export interface Desk {
  map: MapId;
  spots(): [number, number][];
  readonly chosen: number | null; choose(i: number | null): void;
  /** The way the chosen thing looks, or null when it cannot be turned. */
  heading(): number | null; face(deg: number): void; turn(by: number): void;
  mark(): void; move(x: number, z: number, snap: number): void; undo(): void; remove(): void;
  /** Metres for one press of an arrow key. */
  step(): number;
  /** What to show at first, and after All. */
  frame(W: number, H: number): Sight;
  /** Things between these heights are dark on the map. */
  level(): [number, number];
  paint(c: CanvasRenderingContext2D, W: number, H: number, s: Sight, screen: (x: number, z: number) => [number, number]): void;
}
const KNOB = 52;

/** A map from above on which things can be moved and turned, with a mouse, a finger or the keyboard. Both builders use it. */
export class Table {
  readonly canvas = h('canvas', { class: 'sheet', tabindex: 0, role: 'application' });
  readonly note = h('div', { class: 'note', role: 'status' }); readonly root: HTMLElement;
  private sight: Sight = { x: 0, z: 0, k: 6 }; private W = 1; private H = 1; private ready = false; private drawing = 0;
  private readonly fingers = new Map<number, [number, number]>(); private drag: { what: 'pan' | 'move' | 'turn' | 'pinch'; dx: number; dz: number; from: [number, number]; moved: boolean; gap: number } | null = null;

  constructor(private readonly desk: Desk, label: string, /** The name box: a tap on the map takes the keyboard away from it. */ private readonly name: HTMLElement) {
    setMark(this.canvas, 'aria-label', label);
    this.root = h('div', { class: 'table-top' }, this.canvas, this.note, h('div', { class: 'zoom' }, h('button', { 'aria-label': 'Closer', onclick: () => this.zoom(1.4) }, '+'), h('button', { 'aria-label': 'Further away', onclick: () => this.zoom(1 / 1.4) }, '−'), h('button', { class: 'all', onclick: () => { this.frame(); this.draw(); } }, 'All')));
    this.pointers(); this.canvas.onkeydown = (e) => this.key(e);
    new ResizeObserver(() => this.resize()).observe(this.root);
  }
  private resize() {
    const b = this.root.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return;
    this.W = b.width; this.H = b.height; sharp(this.canvas, this.W, this.H); if (!this.ready) { this.ready = true; this.frame(); } this.draw();
  }
  private frame() { this.sight = this.desk.frame(this.W, this.H); }
  private zoom(f: number, x = this.W / 2, y = this.H / 2) {
    const s = this.sight, k = Math.max(0.8, Math.min(60, s.k * f)); s.x += (x - this.W / 2) * (1 / s.k - 1 / k); s.z += (y - this.H / 2) * (1 / s.k - 1 / k); s.k = k; this.draw();
  }
  private world(x: number, y: number): [number, number] { return [this.sight.x + (x - this.W / 2) / this.sight.k, this.sight.z + (y - this.H / 2) / this.sight.k]; }
  readonly screen = (x: number, z: number): [number, number] => [this.W / 2 + (x - this.sight.x) * this.sight.k, this.H / 2 + (z - this.sight.z) * this.sight.k];
  /** Bring a place into the picture if it is outside it or at its edge. */
  show(x: number, z: number) { if (!this.ready) return; const [u, v] = this.screen(x, z), e = 34; if (u > e && v > e && u < this.W - e && v < this.H - e) return; this.sight.x = x; this.sight.z = z; this.draw(); }
  private spot() { const i = this.desk.chosen; return i === null ? null : this.desk.spots()[i] ?? null; }
  private knob(): [number, number] | null { const g = this.spot(), t = this.desk.heading(); if (!g || t === null) return null; const [x, y] = this.screen(...g), a = (t * Math.PI) / 180; return [x + Math.sin(a) * KNOB, y - Math.cos(a) * KNOB]; }

  private pointers() {
    const c = this.canvas, d0 = this.desk, at = (e: PointerEvent): [number, number] => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = (e) => {
      if (e.button) return; c.setPointerCapture(e.pointerId); c.focus({ preventScroll: true }); if (document.activeElement === this.name) this.name.blur();
      const p = at(e); this.fingers.set(e.pointerId, p);
      if (this.fingers.size === 2) { const [a, b] = [...this.fingers.values()]; this.drag = { what: 'pinch', dx: 0, dz: 0, from: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], moved: true, gap: Math.hypot(a[0] - b[0], a[1] - b[1]) }; return; }
      if (this.fingers.size > 2) return;
      const reach = e.pointerType === 'mouse' ? 18 : 28, k = this.knob(), away = (q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]);
      const near = d0.spots().map((g, i) => [away(this.screen(...g)), i]).sort((a, b) => a[0] - b[0])[0];
      if (k && away(k) < reach && !(near && near[1] === d0.chosen && near[0] < away(k))) this.drag = { what: 'turn', dx: 0, dz: 0, from: p, moved: false, gap: 0 };
      else if (near && near[0] < reach) {
        if (near[1] !== d0.chosen) d0.choose(near[1]);
        const g = d0.spots()[near[1]], w = this.world(...p); this.drag = { what: 'move', dx: g[0] - w[0], dz: g[1] - w[1], from: p, moved: false, gap: 0 };
      } else this.drag = { what: 'pan', dx: 0, dz: 0, from: p, moved: false, gap: 0 };
    };
    c.onpointermove = (e) => {
      if (!this.fingers.has(e.pointerId)) { c.style.cursor = this.over(at(e)); return; }
      const p = at(e), d = this.drag; this.fingers.set(e.pointerId, p); if (!d) return;
      if (d.what === 'pinch') {
        if (this.fingers.size < 2) return; const [a, b] = [...this.fingers.values()], mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap = Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1]));
        this.sight.x -= (mid[0] - d.from[0]) / this.sight.k; this.sight.z -= (mid[1] - d.from[1]) / this.sight.k; d.from = mid; this.zoom(gap / Math.max(10, d.gap), ...mid); d.gap = gap; return;
      }
      if (!d.moved) { if (Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < 5) return; d.moved = true; if (d.what !== 'pan') d0.mark(); }
      if (d.what === 'pan') { this.sight.x -= (p[0] - d.from[0]) / this.sight.k; this.sight.z -= (p[1] - d.from[1]) / this.sight.k; d.from = p; this.draw(); return; }
      const w = this.world(...p), g = this.spot(); if (!g) return;
      if (d.what === 'move') d0.move(w[0] + d.dx, w[1] + d.dz, this.sight.k > 12 ? 0.1 : 0.5); else d0.face((Math.atan2(w[0] - g[0], g[1] - w[1]) * 180) / Math.PI);
    };
    c.onpointerup = c.onpointercancel = (e) => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (this.drag?.what === 'pan' && !this.drag.moved && d0.chosen !== null) d0.choose(null);
      // One finger left after a pinch: do nothing with it until it is lifted.
      this.drag = null;
    };
    c.onwheel = (e) => { e.preventDefault(); const b = c.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - b.left, e.clientY - b.top); };
  }
  private over(p: [number, number]) { const k = this.knob(), hit = (q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 18; return k && hit(k) ? 'crosshair' : this.desk.spots().some((g) => hit(this.screen(...g))) ? 'move' : 'grab'; }
  private key(e: KeyboardEvent) {
    const d = this.desk, g = this.spot(), step = e.shiftKey ? 5 : d.step(), go: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); d.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (go[e.key] && g) { e.preventDefault(); if (!e.repeat) d.mark(); d.move(g[0] + go[e.key][0] * step, g[1] + go[e.key][1] * step, 0.1); }
    else if (e.key === '[' || e.key === ']') d.turn(e.key === '[' ? -15 : 15);
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); d.remove(); }
  }

  private grid(c: CanvasRenderingContext2D) {
    const { W, H, sight: s } = this, metres = [1, 2, 5, 10, 20, 50, 100].find((v) => v * s.k >= 27)!, gap = metres * s.k;
    const [x, y] = this.screen(0, 0);
    c.save(); c.strokeStyle = 'rgba(27,39,35,.15)'; c.lineWidth = 1; c.beginPath();
    for (let i = x % gap; i < W; i += gap) { c.moveTo(i, 0); c.lineTo(i, H); }
    for (let j = y % gap; j < H; j += gap) { c.moveTo(0, j); c.lineTo(W, j); }
    c.stroke();
    c.translate(10, H - 10); c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(0, -34, gap + 54, 34, 5); c.fill();
    c.fillStyle = c.strokeStyle = '#1b2723'; c.font = '600 14px Barlow, sans-serif'; c.textAlign = 'center';
    c.fillText('↑ N', 18, -12); c.fillText(metres + ' m', 42 + gap / 2, -15);
    c.lineWidth = 2; c.beginPath(); c.moveTo(42, -12); c.lineTo(42, -7); c.lineTo(42 + gap, -7); c.lineTo(42 + gap, -12); c.stroke(); c.restore();
  }
  draw() {
    if (this.drawing || !this.ready) return;
    this.drawing = requestAnimationFrame(() => {
      this.drawing = 0; const c = this.canvas.getContext('2d')!, { W, H, sight: s } = this, g = this.spot();
      drawMap(c, W, H, s, this.desk.map, this.desk.level()); this.grid(c); this.desk.paint(c, W, H, s, this.screen);
      const k = this.knob(); if (k && g) { const [x, y] = this.screen(...g); c.strokeStyle = '#c9410f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(...k); c.stroke(); c.beginPath(); c.arc(k[0], k[1], 11, 0, 7); c.fillStyle = '#fffaf0'; c.fill(); c.stroke(); c.fillStyle = '#c9410f'; c.font = '600 15px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('↻', k[0], k[1] + 5); }
    });
  }
}

/** The word Start, with a line to the place it names. */
export function startMark(c: CanvasRenderingContext2D, [x, y]: [number, number]) {
  c.strokeStyle = '#1b5c3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 25, y); c.stroke();
  const word = t('Start'); c.font = '600 14px Barlow, sans-serif'; c.textAlign = 'left';
  c.fillStyle = '#1b5c3a'; c.beginPath(); c.roundRect(x + 23, y - 11, Math.max(44, c.measureText(word).width + 14), 22, 5); c.fill();
  c.fillStyle = '#fffaf0'; c.fillText(word, x + 30, y + 5);
}
