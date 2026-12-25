import { courseStart, LIMITS, type Problem } from '../race/course';
import { Editor, SIZES, sizeOf, type Draft } from '../race/edit';
import { drawGates, drawMap, fit, sharp, type Sight } from './plan';
import { h } from './dom';

export interface BuilderHost { back(): void; fly(): void; /** Returns what to tell the builder. */ save(): string; share(): void; keep(d: Draft): void }

const KNOB = 52;
const words = (p: Problem) => p.kind === 'solid' ? `Gate ${p.gate + 1} is blocked by something solid. Move it.` : p.kind === 'ground' ? `Gate ${p.gate + 1} is partly in the ground. Make it higher.` : `Gates ${p.gate + 1} and ${p.other! + 1} are too close. Move them apart.`;

/** Build a course from above, with a mouse, a finger or the keyboard. */
export class Builder {
  readonly root: HTMLElement;
  private readonly edit: Editor;
  private readonly canvas = h('canvas', { class: 'sheet', tabindex: 0, role: 'application', 'aria-label': 'The map from above. Drag a gate to move it.' });
  private readonly tools = h('div', { class: 'tools' }); private readonly note = h('div', { class: 'note', role: 'status' });
  private readonly name: HTMLInputElement; private readonly undo: HTMLButtonElement;
  private sight: Sight = { x: 0, z: 0, k: 6 }; private W = 1; private H = 1; private ready = false; private drawing = 0; private said = ''; private bad: Problem[] = [];
  private readonly fingers = new Map<number, [number, number]>(); private drag: { what: 'pan' | 'move' | 'turn' | 'pinch'; dx: number; dz: number; from: [number, number]; moved: boolean; gap: number } | null = null;

  constructor(private readonly draft: Draft, private readonly host: BuilderHost) {
    this.edit = new Editor(draft, () => this.refresh());
    this.name = h('input', { class: 'name', type: 'text', maxlength: LIMITS.name, value: draft.name, 'aria-label': 'Name of the course', enterkeyhint: 'done', autocomplete: 'off', oninput: () => { draft.name = this.name.value; host.keep(draft); }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.name.blur(); } });
    const b = (t: string, go: () => void, cls = '') => h('button', { class: `btn ${cls}`, onclick: go }, t);
    this.undo = b('Undo', () => this.edit.undo());
    const two = (go: () => void) => () => (draft.gates.length < LIMITS.least ? this.tell('Add at least 2 gates first.') : go());
    this.root = h('div', { class: 'builder' }, h('header', {}, this.name, h('div', { class: 'row' }, b('Back', () => host.back()), this.undo, b('Save', two(() => this.tell(host.save()))), b('Share', two(() => host.share())), b('Fly', two(() => host.fly()), 'go'))),
      h('div', { class: 'table-top' }, this.canvas, this.note, h('div', { class: 'zoom' }, h('button', { 'aria-label': 'Closer', onclick: () => this.zoom(1.4) }, '+'), h('button', { 'aria-label': 'Further away', onclick: () => this.zoom(1 / 1.4) }, '−'), h('button', { class: 'all', onclick: () => { this.frame(); this.draw(); } }, 'All'))), this.tools);
    this.pointers();
    this.canvas.onkeydown = (e) => this.key(e);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement!);
    this.refresh();
  }

  private tell(t: string) { this.said = t; this.refresh(); window.setTimeout(() => { if (this.said === t) { this.said = ''; this.refresh(); } }, 5000); }
  private resize() {
    const b = this.canvas.parentElement!.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return;
    this.W = b.width; this.H = b.height; sharp(this.canvas, this.W, this.H); if (!this.ready) { this.ready = true; this.frame(); } this.draw();
  }
  private frame() {
    const g = this.draft.gates;
    if (g.length < 2 && this.draft.map === 'field' && Math.abs(g[0]?.at[0] ?? 0) < 70 && Math.abs(g[0]?.at[2] ?? 0) < 60) {
      this.sight = fit([[-90, -106], [90, 78]], this.W, this.H, 13); return;
    }
    this.sight = fit(g.length ? g.map((x) => [x.at[0], x.at[2]]) : [[-20, -20], [20, 20]], this.W, this.H, 80, 40); this.sight.k = Math.max(0.8, Math.min(this.sight.k, g.length < 3 ? 40 / (g[0]?.w ?? 3.2) : 40)); }
  private zoom(f: number, x = this.W / 2, y = this.H / 2) {
    const s = this.sight, k = Math.max(0.8, Math.min(60, s.k * f)); s.x += (x - this.W / 2) * (1 / s.k - 1 / k); s.z += (y - this.H / 2) * (1 / s.k - 1 / k); s.k = k; this.draw();
  }
  private world(x: number, y: number): [number, number] { return [this.sight.x + (x - this.W / 2) / this.sight.k, this.sight.z + (y - this.H / 2) / this.sight.k]; }
  private screen(x: number, z: number): [number, number] { return [this.W / 2 + (x - this.sight.x) * this.sight.k, this.H / 2 + (z - this.sight.z) * this.sight.k]; }
  /** For the browser tests. */
  where(i: number) { const g = this.draft.gates[i]; return this.screen(g.at[0], g.at[2]); }
  private knob(): [number, number] | null { const g = this.edit.gate; if (!g) return null; const [x, y] = this.screen(g.at[0], g.at[2]), a = (g.heading * Math.PI) / 180; return [x + Math.sin(a) * KNOB, y - Math.cos(a) * KNOB]; }

  private pointers() {
    const c = this.canvas, at = (e: PointerEvent): [number, number] => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = (e) => {
      if (e.button) return; c.setPointerCapture(e.pointerId); c.focus({ preventScroll: true }); if (document.activeElement === this.name) this.name.blur();
      const p = at(e); this.fingers.set(e.pointerId, p);
      if (this.fingers.size === 2) { const [a, b] = [...this.fingers.values()]; this.drag = { what: 'pinch', dx: 0, dz: 0, from: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], moved: true, gap: Math.hypot(a[0] - b[0], a[1] - b[1]) }; return; }
      if (this.fingers.size > 2) return;
      const reach = e.pointerType === 'mouse' ? 18 : 28, k = this.knob(), away = (q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]);
      const near = this.draft.gates.map((g, i) => [away(this.screen(g.at[0], g.at[2])), i]).sort((a, b) => a[0] - b[0])[0];
      if (k && away(k) < reach && !(near && near[1] === this.edit.chosen && near[0] < away(k))) this.drag = { what: 'turn', dx: 0, dz: 0, from: p, moved: false, gap: 0 };
      else if (near && near[0] < reach) {
        if (near[1] !== this.edit.chosen) this.edit.choose(near[1]);
        const g = this.draft.gates[near[1]], w = this.world(...p); this.drag = { what: 'move', dx: g.at[0] - w[0], dz: g.at[2] - w[1], from: p, moved: false, gap: 0 };
      } else this.drag = { what: 'pan', dx: 0, dz: 0, from: p, moved: false, gap: 0 };
    };
    c.onpointermove = (e) => {
      if (!this.fingers.has(e.pointerId)) { c.style.cursor = this.over(at(e)); return; }
      const p = at(e), d = this.drag; this.fingers.set(e.pointerId, p); if (!d) return;
      if (d.what === 'pinch') {
        if (this.fingers.size < 2) return; const [a, b] = [...this.fingers.values()], mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap = Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1]));
        this.sight.x -= (mid[0] - d.from[0]) / this.sight.k; this.sight.z -= (mid[1] - d.from[1]) / this.sight.k; d.from = mid; this.zoom(gap / Math.max(10, d.gap), ...mid); d.gap = gap; return;
      }
      if (!d.moved) { if (Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < 5) return; d.moved = true; if (d.what !== 'pan') this.edit.mark(); }
      if (d.what === 'pan') { this.sight.x -= (p[0] - d.from[0]) / this.sight.k; this.sight.z -= (p[1] - d.from[1]) / this.sight.k; d.from = p; this.draw(); return; }
      const w = this.world(...p), g = this.edit.gate; if (!g) return;
      if (d.what === 'move') this.edit.move(w[0] + d.dx, w[1] + d.dz, this.sight.k > 12 ? 0.1 : 0.5); else this.edit.face((Math.atan2(w[0] - g.at[0], g.at[2] - w[1]) * 180) / Math.PI);
    };
    c.onpointerup = c.onpointercancel = (e) => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (this.drag?.what === 'pan' && !this.drag.moved && this.edit.chosen !== null) this.edit.choose(null);
      // One finger left after a pinch: do nothing with it until it is lifted.
      this.drag = null;
    };
    c.onwheel = (e) => { e.preventDefault(); const b = c.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - b.left, e.clientY - b.top); };
  }
  private over(p: [number, number]) { const k = this.knob(), hit = (q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 18; return k && hit(k) ? 'crosshair' : this.draft.gates.some((g) => hit(this.screen(g.at[0], g.at[2]))) ? 'move' : 'grab'; }
  private key(e: KeyboardEvent) {
    const ed = this.edit, g = ed.gate, step = e.shiftKey ? 5 : g && g.w < 2 ? 0.2 : 0.5, go: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); ed.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (go[e.key] && g) { e.preventDefault(); if (!e.repeat) ed.mark(); ed.move(g.at[0] + go[e.key][0] * step, g.at[2] + go[e.key][1] * step, 0.1); }
    else if (e.key === '[' || e.key === ']') ed.turn(e.key === '[' ? -15 : 15);
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); ed.remove(); }
  }

  private refresh() {
    this.host.keep(this.draft); this.bad = this.edit.problems(); this.undo.disabled = !this.edit.canUndo;
    const p = this.bad.find((q) => q.gate === this.edit.chosen || q.other === this.edit.chosen) ?? this.bad[0], more = this.bad.length - 1;
    this.note.className = `note ${this.said ? '' : p ? 'bad' : ''}`; this.note.textContent = this.said || (p ? `${words(p)}${more > 0 ? ` ${more} more to fix.` : ''}` : '');
    if (!this.note.textContent && this.edit.gates.length === 1) this.note.textContent = 'Drag gate 1, then add a gate.';
    this.panel(); this.draw();
  }
  private panel() {
    const ed = this.edit, g = ed.gate, n = ed.gates.length, i = ed.chosen ?? 0, held = document.activeElement?.closest('.tools') ? (document.activeElement as HTMLElement).dataset.k : null;
    const b = (k: string, t: string, label: string, go: () => void, off = false) => h('button', { 'data-k': k, title: label, 'aria-label': label, disabled: off, onclick: go }, t);
    const add = h('button', { 'data-k': 'add', class: 'btn go', disabled: n >= LIMITS.gates, onclick: () => ed.add() }, 'Add a gate');
    if (!g) this.tools.replaceChildren(h('p', {}, n ? 'Tap a gate to change it. Drag it to move it. Drag the ground to look round.' : 'Tap Add a gate to begin.'), add);
    else {
      const two = (name: string, a: HTMLElement, mid: string, z: HTMLElement) => h('div', { class: 'tool' }, h('span', {}, name), a, h('b', {}, mid), z), up = g.h < 2 ? 0.2 : 0.5, size = sizeOf(g);
      this.tools.replaceChildren(
        h('div', { class: 'tool pick' }, b('prev', '‹', 'Gate before', () => ed.choose((i + n - 1) % n), n < 2), h('b', {}, `Gate ${i + 1} of ${n}`), b('next', '›', 'Gate after', () => ed.choose((i + 1) % n), n < 2)),
        two('Height', b('low', '−', 'Lower', () => ed.raise(-up)), `${ed.height(g).toFixed(1)} m`, b('high', '+', 'Higher', () => ed.raise(up))),
        two('Turn', b('left', '↺', 'Turn left', () => ed.turn(-15)), `${g.heading}°`, b('right', '↻', 'Turn right', () => ed.turn(15))),
        two('Size', b('small', '−', 'Smaller', () => ed.resize(-1), size === 0), `${g.w.toFixed(1)} m`, b('big', '+', 'Bigger', () => ed.resize(1), size === SIZES.length - 1)),
        two('Order', b('early', 'Earlier', 'Fly this gate earlier in the order', () => ed.reorder(-1), i === 0), `${i + 1}`, b('late', 'Later', 'Fly this gate later in the order', () => ed.reorder(1), i === n - 1)),
        h('div', { class: 'row' }, add, h('button', { 'data-k': 'del', class: 'btn', onclick: () => ed.remove() }, 'Delete')),
        h('p', { class: 'small hint' }, `Dark things on the map are as high as this gate.${g.ghost ? ' No room for posts here, so this gate floats.' : ''}`));
    }
    if (held) this.tools.querySelector<HTMLElement>(`[data-k=${held}]`)?.focus();
  }
  private grid(c: CanvasRenderingContext2D) {
    const { W, H, sight: s } = this, metres = [1, 2, 5, 10, 20, 50, 100].find((v) => v * s.k >= 27)!, gap = metres * s.k;
    const [x, y] = this.screen(0, 0);
    c.save(); c.strokeStyle = 'rgba(27,39,35,.15)'; c.lineWidth = 1; c.beginPath();
    for (let i = x % gap; i < W; i += gap) { c.moveTo(i, 0); c.lineTo(i, H); }
    for (let j = y % gap; j < H; j += gap) { c.moveTo(0, j); c.lineTo(W, j); }
    c.stroke();
    if (this.draft.map === 'field' && this.edit.gates.length <= 1) {
      c.font = '600 13px Barlow, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fffaf0';
      for (const [name, a, b, w] of [['School', 0, 62, 70], ['Shed', -48, 36, 12]] as const) {
        if (s.k * w > c.measureText(name).width + 4 && s.k > 1.3) c.fillText(name, ...this.screen(a, b + 4 / s.k));
      }
    }
    c.translate(10, H - 10); c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(0, -34, gap + 54, 34, 5); c.fill();
    c.fillStyle = c.strokeStyle = '#1b2723'; c.font = '600 14px Barlow, sans-serif'; c.textAlign = 'center';
    c.fillText('↑ N', 18, -12); c.fillText(metres + ' m', 42 + gap / 2, -15);
    c.lineWidth = 2; c.beginPath(); c.moveTo(42, -12); c.lineTo(42, -7); c.lineTo(42 + gap, -7); c.lineTo(42 + gap, -12); c.stroke(); c.restore();
  }
  private draw() {
    if (this.drawing || !this.ready) return;
    this.drawing = requestAnimationFrame(() => {
      this.drawing = 0; const c = this.canvas.getContext('2d')!, { W, H, sight: s } = this, g = this.edit.gate, all = this.draft.gates, base = g ?? all[0];
      drawMap(c, W, H, s, this.draft.map, base ? [base.at[1] - base.h / 2 - 0.2, base.at[1] + base.h / 2 + 0.2] : [0.5, 3]);
      this.grid(c);
      if (all.length) {
        const [x, y] = this.screen(...((p) => [p[0], p[2]] as [number, number])(courseStart({ id: '', name: '', map: this.draft.map, gates: all }, this.edit.world).at));
        c.strokeStyle = '#1b5c3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 25, y); c.stroke();
        c.fillStyle = '#1b5c3a'; c.beginPath(); c.roundRect(x + 23, y - 11, 44, 22, 5); c.fill();
        c.font = '600 14px Barlow, sans-serif'; c.textAlign = 'left'; c.fillStyle = '#fffaf0'; c.fillText('Start', x + 30, y + 5);
      }
      drawGates(c, W, H, s, all, { chosen: this.edit.chosen ?? undefined, bad: new Set(this.bad.flatMap((p) => (p.other === undefined ? [p.gate] : [p.gate, p.other]))) });
      const k = this.knob(); if (k && g) { const [x, y] = this.screen(g.at[0], g.at[2]); c.strokeStyle = '#c9410f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(...k); c.stroke(); c.beginPath(); c.arc(k[0], k[1], 11, 0, 7); c.fillStyle = '#fffaf0'; c.fill(); c.stroke(); c.fillStyle = '#c9410f'; c.font = '600 15px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('↻', k[0], k[1] + 5); }
    });
  }
}
