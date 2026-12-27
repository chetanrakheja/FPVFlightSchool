import { getMap, type MapId } from '../sim/maps';
import { DRONES } from '../sim/fleet';
import { headingVec, type Gate, type World } from '../sim/world';
import { bareWorld, LIMITS, problems, reach, stand, suits } from './course';

/** A course being built. `saved` is the id of the saved course it came from, if any. */
export interface Draft { map: MapId; name: string; gates: Gate[]; drone?: string; saved?: string }

export const SIZES: [number, number][] = [[1, 1], [1.4, 1.3], [1.8, 1.6], [2.5, 2.3], [3.2, 3], [4.2, 3.8], [5.6, 4.8], [8, 6]];
const near = (v: number, k: number) => Math.round(Math.round(v / k) * k * 10) / 10 + 0, lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const sizeOf = (g: Gate) => SIZES.reduce((best, [w], i) => (Math.abs(w - g.w) < Math.abs(SIZES[best][0] - g.w) ? i : best), 0);

/** Every change a builder can make, with undo. No graphics here, so it can be tested alone. */
export class Editor {
  chosen: number | null = null;
  readonly world: World;
  private readonly past: string[] = [];
  constructor(readonly draft: Draft, private readonly changed: () => void = () => {}) { this.world = bareWorld(draft.map); if (!draft.gates.length) this.first(); }
  get gates() { return this.draft.gates; }
  get gate(): Gate | null { return this.chosen === null ? null : this.gates[this.chosen] ?? null; }
  get canUndo() { return this.past.length > 0; }
  height(g: Gate) { return Math.round((g.at[1] - this.world.heightAt(g.at[0], g.at[2])) * 10) / 10; }

  /** Remember how things are now. A drag calls this once, when it begins. */
  mark() { this.past.push(JSON.stringify([this.gates, this.chosen])); if (this.past.length > 60) this.past.shift(); }
  undo() { const s = this.past.pop(); if (!s) return; [this.draft.gates, this.chosen] = JSON.parse(s); this.changed(); }

  /** Put a gate back inside the limits: on the map, above the ground, and on posts where they fit. */
  private settle(g: Gate, up: number): Gate {
    let [x, , z] = g.at; const far = reach(this.draft.map), d = Math.hypot(x, z); if (d > far) { x *= far / d; z *= far / d; }
    x = near(x, 0.1); z = near(z, 0.1);
    const y = near(this.world.heightAt(x, z) + lim(up, g.h / 2 + 0.1, LIMITS.high), 0.1);
    return stand(this.world, { ...g, at: [x, y, z], heading: ((Math.round(g.heading) % 360) + 360) % 360 });
  }
  private put(i: number, g: Gate, up: number) { this.gates[i] = this.settle(g, up); this.changed(); }

  private get small() { return !!DRONES[suits(getMap(this.draft.map)) ?? '']?.small; }
  private first() {
    const s = getMap(this.draft.map).start, [w, h] = SIZES[this.small ? 2 : 4]; let g: Gate | null = null;
    // Straight ahead if there is room, or else a little to the side.
    for (const far of this.small ? [3, 2, 5] : [12, 8, 16, 20]) for (const side of [0, 30, -30, 60, -60, 90, -90]) {
      if (g && !problems(this.world, [g]).length) break;
      const f = headingVec(s.heading + side); g = this.settle({ at: [s.at[0] + f.x * far, 0, s.at[2] + f.z * far], heading: s.heading + side, w, h }, h / 2 + 0.1);
    }
    this.gates.push(g!); this.chosen = 0;
  }
  /** A new gate after the chosen one. At the end it goes on round a loop; between two gates it goes in the middle. */
  add(): boolean {
    if (this.gates.length >= LIMITS.gates) return false;
    this.mark(); if (!this.gates.length) { this.first(); this.changed(); return true; }
    const i = this.chosen ?? this.gates.length - 1, a = this.gates[i], b = this.gates[i + 1], up = this.height(a), { w, h } = a, step = Math.max(this.small ? 4 : 14, w * 2);
    let best: Gate | null = null, faults = Infinity;
    const tryAt = (g: Gate) => { const s = this.settle(g, up), n = problems(this.world, [...this.gates, s]).filter((p) => p.gate === this.gates.length || p.other === this.gates.length).length; if (n < faults) { best = s; faults = n; } return n === 0; };
    if (b) {
      const u = headingVec(a.heading), v = headingVec(b.heading), l = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]) / 8, dir = Math.atan2(b.at[0] - a.at[0], a.at[2] - b.at[2]) * (180 / Math.PI);
      tryAt({ at: [(a.at[0] + b.at[0]) / 2 + (u.x - v.x) * l, 0, (a.at[2] + b.at[2]) / 2 + (u.z - v.z) * l], heading: dir, w, h });
    } else for (const far of [step, step * 0.75, step * 1.4]) { if ([45, 30, 60, 0, 90, -45, -90, 135, 180].some((t) => { const f = headingVec(a.heading + t / 2); return tryAt({ at: [a.at[0] + f.x * far, 0, a.at[2] + f.z * far], heading: a.heading + t, w, h }); })) break; }
    this.gates.splice(i + 1, 0, best!); this.chosen = i + 1; this.changed(); return true;
  }
  /** While dragging. Height above the ground stays the same. */
  move(x: number, z: number, snap = 0.5) { const g = this.gate; if (g) this.put(this.chosen!, { ...g, at: [near(x, snap), 0, near(z, snap)] }, this.height(g)); }
  face(heading: number, snap = 5) { const g = this.gate; if (g) this.put(this.chosen!, { ...g, heading: Math.round(heading / snap) * snap }, this.height(g)); }
  turn(by: number) { const g = this.gate; if (g) { this.mark(); this.face(g.heading + by, 1); } }
  raise(by: number) { const g = this.gate; if (g) { this.mark(); this.put(this.chosen!, g, near(this.height(g) + by, 0.1)); } }
  resize(by: number) {
    const g = this.gate; if (!g) return; const [w, h] = SIZES[lim(sizeOf(g) + by, 0, SIZES.length - 1)]; if (w === g.w) return;
    // A gate that stands on the ground stays on the ground.
    this.mark(); const up = this.height(g), low = up - g.h / 2 < 0.4; this.put(this.chosen!, { ...g, w, h }, low ? h / 2 + 0.1 : up);
  }
  /** Fly this gate one place earlier or later. */
  reorder(by: number) { const i = this.chosen, k = (i ?? 0) + by; if (i === null || k < 0 || k >= this.gates.length) return; this.mark(); [this.gates[i], this.gates[k]] = [this.gates[k], this.gates[i]]; this.chosen = k; this.changed(); }
  remove() { const i = this.chosen; if (i === null) return; this.mark(); this.gates.splice(i, 1); this.chosen = this.gates.length ? Math.max(0, i - 1) : null; this.changed(); }
  choose(i: number | null) { this.chosen = i; this.changed(); }
  problems() { return problems(this.world, this.gates); }
}
