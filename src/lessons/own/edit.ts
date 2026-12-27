import { reach } from '../../race/course';
import { getMap, type MapId } from '../../sim/maps';
import { headingVec, type V3 } from '../../sim/world';
import { faults, reachable, troubles } from './check';
import { cleanMission, HIGH, MOST_TASKS, missionWorld, PAR, pads, SPEC, stand, suggest, tiny, type Kind, type Mission, type Task } from './mission';

/** A mission being built. `par` is 0 until somebody chooses a time. `saved` is the id of the saved mission it came from. */
export interface MissionDraft { map: MapId; name: string; par: number; tasks: Task[]; saved?: string }
/** A thing on the map that can be dragged. A parcel has two: itself, and its target. */
export interface Handle { task: number; part: 0 | 1; at: V3 }

const near = (v: number, k: number) => Math.round(Math.round(v / k) * k * 10) / 10 + 0, lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Every change a mission builder can make, with undo. No graphics here, so it can be tested alone. */
export class MissionEditor {
  /** Number of the chosen handle. */
  chosen: number | null = null;
  private readonly past: string[] = [];
  constructor(readonly draft: MissionDraft, private readonly changed: () => void = () => {}) {}
  get tasks() { return this.draft.tasks; }
  get handles(): Handle[] { return this.tasks.flatMap((t, task): Handle[] => (t.kind === 'parcel' ? [{ task, part: 0, at: t.at }, { task, part: 1, at: t.to }] : [{ task, part: 0, at: t.at }])); }
  get handle(): Handle | null { return this.chosen === null ? null : this.handles[this.chosen] ?? null; }
  get task(): Task | null { const h = this.handle; return h && this.tasks[h.task]; }
  get canUndo() { return this.past.length > 0; }
  get full() { return this.tasks.length >= MOST_TASKS; }
  get par() { return this.draft.par || suggest(this.draft.map, this.tasks); }
  ground(p: V3) { return missionWorld(this.draft.map).heightAt(p[0], p[2]); }
  height(t: Task) { return Math.round((t.at[1] - this.ground(t.at)) * 10) / 10; }

  /** Remember how things are now. A drag calls this once, when it begins. */
  mark() { this.past.push(JSON.stringify([this.tasks, this.chosen, this.draft.par])); if (this.past.length > 60) this.past.shift(); }
  undo() { const s = this.past.pop(); if (!s) return; [this.draft.tasks, this.chosen, this.draft.par] = JSON.parse(s); this.changed(); }
  choose(i: number | null) { this.chosen = i; this.changed(); }
  /** Choose a task by its place in the order. */
  pick(task: number) { const i = this.handles.findIndex((h) => h.task === task); this.choose(i < 0 ? null : i); }

  private onMap(x: number, z: number): [number, number] { const far = reach(this.draft.map), d = Math.hypot(x, z); return d > far ? [near((x * far) / d, 0.1), near((z * far) / d, 0.1)] : [near(x, 0.1), near(z, 0.1)]; }
  /** Put a task back inside the limits. `up` is its height above the ground. */
  private settle(t: Task, up: number): Task {
    if (t.kind === 'charge') { const c = pads(this.draft.map)[t.n]; return { ...t, at: [...c.at], to: [...c.at] }; }
    const put = (p: V3, h: number): V3 => { const [x, z] = this.onMap(p[0], p[2]), y = missionWorld(this.draft.map).heightAt(x, z); return [x, h ? near(y + h, 0.1) : y, z]; };
    const at = put(t.at, SPEC[t.kind].air ? lim(up, 0.4, HIGH) : 0); return { ...t, at, to: t.kind === 'parcel' ? put(t.to, 0) : [...at], turn: ((Math.round(t.turn) % 360) + 360) % 360 };
  }
  private put(t: Task, up = this.height(t)) { this.tasks[this.handle!.task] = this.settle(t, up); this.changed(); }

  /** A new task after the chosen one, on a free place a short way further on. */
  add(kind: Kind): boolean {
    if (this.full) return false; this.mark();
    const { map } = this.draft, small = tiny(map), s = SPEC[kind], hs = this.handles, i = this.handle?.task ?? this.tasks.length - 1, upTo = hs.filter((h) => h.task <= i).map((h) => h.at), start = getMap(map).start;
    const from = upTo.at(-1) ?? start.at, before = upTo.at(-2) ?? start.at, dir = upTo.length ? (Math.atan2(from[0] - before[0], before[2] - from[2]) * 180) / Math.PI : start.heading, up = small ? 1.3 : kind === 'photo' ? 3 : 4;
    let best: Task | null = null, worst = Infinity;
    const attempt = (t: Task) => { const v = this.settle(t, up), bad = faults(map, v), n = bad.length || (reachable(map, kind === 'photo' ? stand(v) : [v.at[0], v.at[1] + (s.air ? 0 : 0.8), v.at[2]]) ? 0 : 1); if (n < worst) { worst = n; best = v; } return !n; };
    if (kind === 'charge') { const c = pads(map), n = c.map((p, k) => [Math.hypot(p.at[0] - from[0], p.at[2] - from[2]), k]).filter(([d]) => d > 2).sort((a, b) => a[0] - b[0])[0]?.[1] ?? 0; attempt({ kind, at: [0, 0, 0], to: [0, 0, 0], turn: 0, size: 1, n }); } else {
      const step = small ? 3 : 14, size = s.size[small ? 3 : 2], turns = [0, 30, -30, 60, -60, 90, -90, 130, -130, 180], go = (p: V3, t: number, far: number): V3 => { const f = headingVec(t); return [p[0] + f.x * far, 0, p[2] + f.z * far]; };
      search: for (const far of [step, step * 0.7, step * 1.4, step * 2, step * 3]) for (const a of turns) for (const b of kind === 'parcel' ? turns : [0]) {
        const at = go(from, dir + a, far + (kind === 'photo' ? size : 0)); if (attempt({ kind, at, to: go(at, dir + a + b, step), turn: dir + a, size, n: s.n[2] })) break search;
      }
    }
    this.tasks.splice(i + 1, 0, best!); this.chosen = this.handles.findIndex((h) => h.task === i + 1); this.changed(); return true;
  }
  /** While dragging. The height above the ground stays the same. A charging task jumps to the nearest pad. */
  move(x: number, z: number, snap = 0.5) {
    const t = this.task, h = this.handle; if (!t || !h) return;
    if (t.kind === 'charge') { const c = pads(this.draft.map), n = c.map((p, k) => [Math.hypot(p.at[0] - x, p.at[2] - z), k]).sort((a, b) => a[0] - b[0])[0][1]; return this.put({ ...t, n }, 0); }
    const p: V3 = [near(x, snap), 0, near(z, snap)]; this.put(h.part ? { ...t, to: p } : { ...t, at: p }, this.height(t));
  }
  face(turn: number, snap = 5) { const t = this.task; if (t && (t.kind === 'photo' || t.kind === 'coins')) this.put({ ...t, turn: Math.round(turn / snap) * snap }); }
  turn(by: number) { const t = this.task; if (t) { this.mark(); this.face(t.turn + by, 1); } }
  raise(by: number) { const t = this.task; if (t && SPEC[t.kind].air) { this.mark(); this.put(t, near(this.height(t) + by, 0.1)); } }
  resize(by: number) { const t = this.task; if (!t) return; const [a, b] = SPEC[t.kind].size, step = t.size + by * 0.01 >= 6 ? 2 : t.size + by * 0.01 >= 2 ? 0.5 : 0.2, size = lim(near(t.size + by * step, 0.1), a, b); if (size !== t.size) { this.mark(); this.put({ ...t, size }); } }
  /** One coin more or fewer, or the next charging pad. */
  count(by: number) {
    const t = this.task; if (!t) return; const n = t.kind === 'charge' ? (t.n + by + pads(this.draft.map).length) % pads(this.draft.map).length : lim(t.n + by, SPEC[t.kind].n[0], SPEC[t.kind].n[1]);
    if (n !== t.n) { this.mark(); this.put({ ...t, n }); }
  }
  time(by: number) { const p = this.par, step = p + by * 0.01 >= 120 ? 15 : 5; this.mark(); this.draft.par = lim(Math.round((p + by * step) / 5) * 5, ...PAR); this.changed(); }
  /** Do this task one place earlier or later. */
  reorder(by: number) { const h = this.handle, k = (h?.task ?? 0) + by; if (!h || k < 0 || k >= this.tasks.length) return; this.mark(); [this.tasks[h.task], this.tasks[k]] = [this.tasks[k], this.tasks[h.task]]; this.chosen = this.handles.findIndex((q) => q.task === k && q.part === h.part); this.changed(); }
  remove() { const h = this.handle; if (!h) return; this.mark(); this.tasks.splice(h.task, 1); this.chosen = this.tasks.length ? this.handles.findIndex((q) => q.task === Math.max(0, h.task - 1)) : null; this.changed(); }
  troubles(deep = true) { return troubles(this.draft.map, this.tasks, deep); }
  /** The mission as it would be saved, or null while it has no tasks. */
  mission(): Mission | null { return cleanMission({ ...this.draft, par: this.par }); }
}
