import { t } from '../lang';
import { courseStart, LIMITS, type Problem } from '../race/course';
import { Editor, SIZES, sizeOf, type Draft } from '../race/edit';
import { drawGates, fit } from './plan';
import { startMark, Table, type Desk } from './table';
import { h, setText } from './dom';

export interface BuilderHost { back(): void; fly(): void; /** Returns what to tell the builder. */ save(): string; share(): void; keep(d: Draft): void }

const words = (p: Problem) => p.kind === 'solid' ? `Gate ${p.gate + 1} is blocked by something solid. Move it.` : p.kind === 'ground' ? `Gate ${p.gate + 1} is partly in the ground. Make it higher.` : `Gates ${p.gate + 1} and ${p.other! + 1} are too close. Move them apart.`;

/** Build a course from above, with a mouse, a finger or the keyboard. */
export class Builder {
  readonly root: HTMLElement;
  private readonly edit: Editor; private readonly table: Table;
  private readonly tools = h('div', { class: 'tools' }); private readonly name: HTMLInputElement; private readonly undo: HTMLButtonElement;
  private said = ''; private bad: Problem[] = [];

  constructor(private readonly draft: Draft, private readonly host: BuilderHost) {
    this.edit = new Editor(draft, () => this.refresh());
    this.name = h('input', { class: 'name', type: 'text', maxlength: LIMITS.name, value: draft.name, 'aria-label': 'Name of the course', enterkeyhint: 'done', autocomplete: 'off', oninput: () => { draft.name = this.name.value; host.keep(draft); }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.name.blur(); } });
    const b = (t: string, go: () => void, cls = '') => h('button', { class: `btn ${cls}`, onclick: go }, t);
    this.undo = b('Undo', () => this.edit.undo());
    const two = (go: () => void) => () => (draft.gates.length < LIMITS.least ? this.tell('Add at least 2 gates first.') : go());
    this.table = new Table(this.desk(), 'The map from above. Drag a gate to move it.', this.name);
    this.root = h('div', { class: 'builder' }, h('header', {}, this.name, h('div', { class: 'row' }, b('Back', () => host.back()), this.undo, b('Save', two(() => this.tell(host.save()))), b('Share', two(() => host.share())), b('Fly', two(() => host.fly()), 'go'))), this.table.root, this.tools);
    this.refresh();
  }

  private tell(t: string) { this.said = t; this.refresh(); window.setTimeout(() => { if (this.said === t) { this.said = ''; this.refresh(); } }, 5000); }
  /** For the browser tests. */
  where(i: number) { const g = this.draft.gates[i]; return this.table.screen(g.at[0], g.at[2]); }
  private desk(): Desk {
    const ed = this.edit, d = this.draft;
    return {
      map: d.map, spots: () => d.gates.map((g) => [g.at[0], g.at[2]]), get chosen() { return ed.chosen; }, choose: (i) => ed.choose(i),
      heading: () => ed.gate?.heading ?? null, face: (a) => ed.face(a), turn: (by) => ed.turn(by), mark: () => ed.mark(), move: (x, z, snap) => ed.move(x, z, snap), undo: () => ed.undo(), remove: () => ed.remove(),
      step: () => (ed.gate && ed.gate.w < 2 ? 0.2 : 0.5),
      frame: (W, H) => {
        const g = d.gates;
        if (g.length < 2 && d.map === 'field' && Math.abs(g[0]?.at[0] ?? 0) < 70 && Math.abs(g[0]?.at[2] ?? 0) < 60) return fit([[-90, -106], [90, 78]], W, H, 13);
        const s = fit(g.length ? g.map((x) => [x.at[0], x.at[2]]) : [[-20, -20], [20, 20]], W, H, 80, 40); s.k = Math.max(0.8, Math.min(s.k, g.length < 3 ? 40 / (g[0]?.w ?? 3.2) : 40)); return s;
      },
      level: () => { const g = ed.gate ?? d.gates[0]; return g ? [g.at[1] - g.h / 2 - 0.2, g.at[1] + g.h / 2 + 0.2] : [0.5, 3]; },
      paint: (c, W, H, s, screen) => {
        if (d.map === 'field' && d.gates.length <= 1) {
          c.font = '600 13px Barlow, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fffaf0';
          for (const [en, a, b, w] of [['School', 0, 62, 70], ['Shed', -48, 36, 12]] as const) { const name = t(en); if (s.k * w > c.measureText(name).width + 4 && s.k > 1.3) c.fillText(name, ...screen(a, b + 4 / s.k)); }
        }
        if (d.gates.length) { const p = courseStart({ id: '', name: '', map: d.map, gates: d.gates }, ed.world).at; startMark(c, screen(p[0], p[2])); }
        drawGates(c, W, H, s, d.gates, { chosen: ed.chosen ?? undefined, bad: new Set(this.bad.flatMap((p) => (p.other === undefined ? [p.gate] : [p.gate, p.other]))) });
      },
    };
  }

  private refresh() {
    this.host.keep(this.draft); this.bad = this.edit.problems(); this.undo.disabled = !this.edit.canUndo;
    const { note } = this.table, p = this.bad.find((q) => q.gate === this.edit.chosen || q.other === this.edit.chosen) ?? this.bad[0], more = this.bad.length - 1;
    note.className = `note ${this.said ? '' : p ? 'bad' : ''}`; setText(note, this.said || (p ? `${words(p)}${more > 0 ? ` ${more} more to fix.` : ''}` : ''));
    if (!note.textContent && this.edit.gates.length === 1) setText(note, 'Drag gate 1, then add a gate.');
    this.panel(); this.table.draw();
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
}
