import { LIMITS } from '../race/course';
import type { Trouble } from '../lessons/own/check';
import { MissionEditor, type MissionDraft } from '../lessons/own/edit';
import { KINDS, MOST_TASKS, pads, SPEC, tiny, type Kind, type Mission } from '../lessons/own/mission';
import { getMap } from '../sim/maps';
import { h, setText } from './dom';
import { fit } from './plan';
import { startMark, Table, type Desk } from './table';
import { drawTasks, extent } from './tasks';

export interface MissionHost { back(): void; fly(m: Mission): void; /** Returns what to tell the builder. */ save(m: Mission): string; share(m: Mission): void; keep(d: MissionDraft): void }

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const SAY: Record<Trouble['kind'], string> = {
  solid: 'stands inside something solid. Move it.', ground: 'is in the ground. Make it higher.', water: 'is on water. Move it to dry ground.', uneven: 'is on a slope or an edge. Move it to flat ground.',
  roof: 'has something hanging over it. The drone cannot come down there.', stand: 'has no room for the drone. Turn the photo or change the distance.', view: 'has something in the way of the camera. Turn the photo.', reach: 'cannot be reached. No way leads there.',
};
export const troubleText = (t: Trouble) => `Task ${t.task + 1}${t.part ? ' (target)' : ''} ${SAY[t.kind]}`;

/** Build a mission from above. The map, the fingers and the keys are the same as in the course builder. */
export class MissionBuilder {
  readonly root: HTMLElement;
  private readonly edit: MissionEditor; private readonly table: Table;
  private readonly tools = h('div', { class: 'tools' }); private readonly name: HTMLInputElement; private readonly undo: HTMLButtonElement;
  private said = ''; private bad: Trouble[] = []; private look = 0; /** Choosing the kind of a new task. */ private adding: boolean;

  constructor(private readonly draft: MissionDraft, private readonly host: MissionHost) {
    this.edit = new MissionEditor(draft, () => this.refresh()); this.adding = !draft.tasks.length;
    this.name = h('input', { class: 'name', type: 'text', maxlength: LIMITS.name, value: draft.name, 'aria-label': 'Name of the mission', enterkeyhint: 'done', autocomplete: 'off', oninput: () => { draft.name = this.name.value; host.keep(draft); }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.name.blur(); } });
    const b = (t: string, go: () => void, cls = '') => h('button', { class: `btn ${cls}`, onclick: go }, t), ready = (go: (m: Mission) => void) => () => { const m = this.edit.mission(); if (m) go(m); else this.tell('Add a task first.'); };
    this.undo = b('Undo', () => this.edit.undo());
    this.table = new Table(this.desk(), 'The map from above. Drag a task to move it.', this.name);
    this.root = h('div', { class: 'builder missions' }, h('header', {}, this.name, h('div', { class: 'row' }, b('Back', () => host.back()), this.undo, b('Save', ready((m) => this.tell(host.save(m)))), b('Share', ready((m) => host.share(m))), b('Fly', ready((m) => host.fly(m)), 'go'))), this.table.root, this.tools);
    this.refresh();
  }
  private tell(t: string) { this.said = t; this.refresh(); window.setTimeout(() => { if (this.said === t) { this.said = ''; this.refresh(); } }, 5000); }
  /** For the browser tests. */
  where(i: number) { const p = this.edit.handles[i].at; return this.table.screen(p[0], p[2]); }

  private desk(): Desk {
    const ed = this.edit, d = this.draft, small = tiny(d.map), start = getMap(d.map).start.at;
    return {
      map: d.map, spots: () => ed.handles.map((q) => [q.at[0], q.at[2]]), get chosen() { return ed.chosen; }, choose: (i) => { this.adding = false; ed.choose(i); },
      heading: () => (ed.task?.kind === 'photo' ? ed.task.turn : null), face: (a) => ed.face(a), turn: (by) => ed.turn(by), mark: () => ed.mark(), move: (x, z, snap) => ed.move(x, z, snap), undo: () => ed.undo(), remove: () => ed.remove(),
      step: () => (small ? 0.2 : 0.5),
      frame: (W, H) => { const top = W < 500 && H < 500 && innerHeight > innerWidth ? 50 : 0, /* the zoom buttons lie along the top of a phone */ p = d.tasks.flatMap(extent), s = fit([[start[0], start[2]], ...(p.length ? p : [[-20, -40], [20, 10]] as [number, number][])], W, H - top, Math.min(60, H / 7), small ? 40 : 14); s.k = Math.max(0.8, s.k); s.z -= top / 2 / s.k; return s; },
      level: () => { const t = ed.task ?? d.tasks[0]; return t && SPEC[t.kind].air ? [t.at[1] - 0.4, t.at[1] + 0.4] : t ? [t.at[1] + 0.3, t.at[1] + 2.2] : [0.5, 3]; },
      paint: (c, W, H, s, screen) => { startMark(c, screen(start[0], start[2])); drawTasks(c, W, H, s, d.map, d.tasks, { chosen: ed.handle ?? undefined, bad: new Set(this.bad.map((t) => t.task)) }); },
    };
  }

  private refresh() {
    this.host.keep(this.draft); this.undo.disabled = !this.edit.canUndo;
    // Looking for a way to each task takes longer, so it waits until the finger rests.
    this.bad = this.edit.troubles(false); clearTimeout(this.look); this.look = window.setTimeout(() => { if (!this.root.isConnected) return; this.bad = this.edit.troubles(); this.warn(); this.table.draw(); }, 250);
    if (!this.draft.tasks.length) this.adding = true;
    this.warn(); this.panel(); this.table.draw();
  }
  /** Bring the chosen task into the picture. */
  private follow() { const g = this.edit.handle; if (g) this.table.show(g.at[0], g.at[2]); }
  private warn() {
    const { note } = this.table, p = this.bad.find((t) => t.task === this.edit.handle?.task) ?? this.bad[0], more = this.bad.length - 1;
    note.className = `note ${this.said ? '' : p ? 'bad' : ''}`; setText(note, this.said || (p ? `${troubleText(p)}${more > 0 ? ` ${more} more to fix.` : ''}` : ''));
  }
  private panel() {
    const ed = this.edit, t = ed.task, n = ed.tasks.length, i = ed.handle?.task ?? 0, held = document.activeElement?.closest('.tools') ? (document.activeElement as HTMLElement).dataset.k : null;
    const b = (k: string, text: string, label: string, go: () => void, off = false) => h('button', { 'data-k': k, title: label, 'aria-label': label, disabled: off, onclick: go }, text);
    const two = (name: string, a: HTMLElement, mid: string, z: HTMLElement) => h('div', { class: 'tool' }, h('span', {}, name), a, h('b', {}, mid), z);
    const add = h('button', { 'data-k': 'add', class: 'btn go', disabled: ed.full, onclick: () => { this.adding = true; this.panel(); this.tools.querySelector<HTMLElement>('.kinds button')?.focus(); } }, ed.full ? `${MOST_TASKS} tasks: full` : 'Add a task');
    const time = two('3rd star', b('less', '−', 'Less time for the third star', () => ed.time(-1)), clock(ed.par), b('more', '+', 'More time for the third star', () => ed.time(1)));
    if (this.adding) {
      const put = (k: Kind) => { this.adding = false; ed.add(k); this.follow(); this.tools.querySelector<HTMLElement>('[data-k=add]')?.focus({ preventScroll: true }); };
      this.tools.replaceChildren(h('p', {}, n ? 'What comes next?' : 'The drone starts on the helipad. What comes first?'), h('div', { class: 'kinds' }, KINDS.map((k) => h('button', { class: 'btn', 'data-k': k, onclick: () => put(k) }, SPEC[k].name))), n ? h('button', { class: 'btn', onclick: () => { this.adding = false; this.panel(); add.focus(); } }, 'Cancel') : '');
    } else if (!t) this.tools.replaceChildren(h('p', {}, 'Tap a task to change it. Drag it to move it. Drag the ground to look round.'), time, add);
    else {
      const s = SPEC[t.kind], up = ed.height(t) < 2 ? 0.2 : 0.5, pad = pads(this.draft.map).length, rows: HTMLElement[] = [];
      if (s.air) rows.push(two('Height', b('low', '−', 'Lower', () => ed.raise(-up)), `${ed.height(t).toFixed(1)} m`, b('high', '+', 'Higher', () => ed.raise(up))));
      if (t.kind !== 'charge') rows.push(two({ fly: 'Size', land: 'Size', parcel: 'Target', coins: 'Circle', photo: 'Distance' }[t.kind], b('small', '−', t.kind === 'photo' ? 'Nearer' : 'Smaller', () => ed.resize(-1), t.size <= s.size[0]), `${t.size.toFixed(1)} m`, b('big', '+', t.kind === 'photo' ? 'Further away' : 'Bigger', () => ed.resize(1), t.size >= s.size[1])));
      if (t.kind === 'photo') rows.push(two('Turn', b('left', '↺', 'Turn left', () => ed.turn(-15)), `${t.turn}°`, b('right', '↻', 'Turn right', () => ed.turn(15))));
      if (t.kind === 'coins') rows.push(two('Coins', b('fewer', '−', 'Fewer coins', () => ed.count(-1), t.n <= s.n[0]), String(t.n), b('plenty', '+', 'More coins', () => ed.count(1), t.n >= s.n[1])));
      if (t.kind === 'charge') rows.push(two('Pad', b('padback', '‹', 'Pad before', () => ed.count(-1)), t.n ? `${t.n + 1} of ${pad}` : 'Helipad', b('padon', '›', 'Next pad', () => ed.count(1))));
      this.tools.replaceChildren(
        h('div', { class: 'tool pick' }, b('prev', '‹', 'Task before', () => { ed.pick((i + n - 1) % n); this.follow(); }, n < 2), h('b', {}, `${i + 1}. ${s.name}`), b('next', '›', 'Task after', () => { ed.pick((i + 1) % n); this.follow(); }, n < 2)), ...rows,
        two('Order', b('early', 'Earlier', 'Do this task earlier in the order', () => ed.reorder(-1), i === 0), `${i + 1}/${n}`, b('late', 'Later', 'Do this task later in the order', () => ed.reorder(1), i === n - 1)), time,
        h('div', { class: 'row' }, add, h('button', { 'data-k': 'del', class: 'btn', onclick: () => ed.remove() }, 'Delete')),
        h('p', { class: 'small hint' }, t.kind === 'parcel' ? 'Drag the box and its target. Dark things on the map can be in the way.' : t.kind === 'charge' ? 'The battery starts half full. It charges on the pads of this map.' : t.kind === 'photo' ? 'The blue point is the drone. The line is what it photographs.' : s.air ? 'Dark things on the map are as high as this task.' : 'Dark things on the map can be in the way.'));
    }
    if (held) this.tools.querySelector<HTMLElement>(`[data-k=${held}]`)?.focus();
  }
}
