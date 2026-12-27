import type { FreeEvent } from '../race/free';
import { chargerAt } from '../sim/chargers';
import type { Drone } from '../sim/drone';
import { ARENA } from '../sim/sites';
import { headingVec, seeded, type MapDef, type V3 } from '../sim/world';
import { ModeFlight } from './types';

export type Task = { kind: 'ring'; at: V3; heading: number } | { kind: 'land'; at: V3 } | { kind: 'collect'; at: V3; items: V3[]; got: boolean[] };
export const RUN = { ring: 1.8, land: 1.8, reach: 1.4, crashes: 3, /** Tasks between two steps of the wind, and m/s a step. */ step: 3, wind: 1.2, most: 10, minutes: 1.3, fade: 0.96 };

/** Battery run: small tasks one after another. The wind grows, the battery gets weaker, and the third crash is the last. */
export class Survival extends ModeFlight {
  task: Task; tasks = 0;
  private readonly r: () => number; private readonly minutes: number; private side = 0;
  constructor(map: MapDef, drone: Drone, emit?: (e: FreeEvent) => void, seed = Date.now()) {
    super(map, drone, emit);
    this.r = seeded(seed); this.minutes = RUN.minutes; drone.spec = { ...drone.spec, hoverMinutes: this.minutes }; this.task = this.make();
  }
  /** A restart in the air is a way home for free, so it counts like a crash. */
  override reset() {
    const d = this.drone, started = this.started, charge = d.charge, free = d.crashed || d.onGround;
    super.reset(); if (!started) return;
    d.charge = charge; if (!free) { this.crashes++; this.sound('bad'); }
  }
  override crashed() { this.sound('bad'); }

  private make(): Task {
    const a = ARENA.clear, p = this.drone.pos, r = this.r; let x = 0, z = 0;
    for (let i = 0; i < 40; i++) { x = a.x0 + 6 + r() * (a.x1 - a.x0 - 12); z = a.z0 + 6 + r() * (a.z1 - a.z0 - 12); const far = Math.hypot(x - p.x, z - p.z); if (far > 14 && far < 38) break; }
    const kinds = (['ring', 'land', 'collect'] as const).filter((k) => k !== this.task?.kind), kind = kinds[Math.floor(r() * kinds.length)], y = 2.6 + r() * 5;
    if (kind === 'land') return { kind, at: [x, 0, z] };
    if (kind === 'ring') return { kind, at: [x, y, z], heading: (Math.atan2(x - p.x, p.z - z) * 180) / Math.PI + (r() - 0.5) * 80 };
    const turn = r() * 6.28, items = [0, 1, 2].map((i): V3 => [x + Math.sin(turn + i * 2.1) * 4, y + (i - 1) * 0.9, z + Math.cos(turn + i * 2.1) * 4]);
    return { kind, at: [x, y, z], items, got: [false, false, false] };
  }
  /** Which side of the ring the drone is on. */
  private along(t: Extract<Task, { kind: 'ring' }>) { const f = headingVec(t.heading), p = this.drone.pos; return (p.x - t.at[0]) * f.x + (p.z - t.at[2]) * f.z; }
  private finished(): boolean {
    const t = this.task, d = this.drone, p = d.pos, near = (q: V3) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]);
    if (t.kind === 'land') return d.onGround && d.speed < 0.5 && Math.hypot(p.x - t.at[0], p.z - t.at[2]) < RUN.land;
    if (t.kind === 'ring') { const was = this.side, now = (this.side = this.along(t)); return was !== 0 && was * now <= 0 && near(t.at) < RUN.ring; }
    t.items.forEach((q, i) => { if (!t.got[i] && near(q) < RUN.reach) { t.got[i] = true; if (!t.got.every(Boolean)) this.sound('tick'); } });
    return t.got.every(Boolean);
  }
  get windSpeed() { return Math.min(RUN.most, Math.floor(this.tasks / RUN.step) * RUN.wind); }

  update(dt: number) {
    const d = this.drone, step = Math.floor(this.tasks / RUN.step), w = headingVec(40 + step * 75).multiplyScalar(this.windSpeed);
    d.wind.lerp(w, Math.min(1, dt)); d.gust = d.wind.length() * 0.25;
    if (this.started && !d.crashed && this.finished()) {
      this.tasks++; this.sound(this.tasks % RUN.step ? 'good' : 'great'); this.side = 0; this.task = this.make();
      d.spec.hoverMinutes = this.minutes * RUN.fade ** this.tasks;
    }
    const t = this.task, left = RUN.crashes - this.crashes, at: V3 = t.kind === 'collect' ? t.items[Math.max(0, t.got.indexOf(false))] : t.at;
    this.goal = t.kind === 'land' ? { at: [at[0], 0.5, at[2]], r: RUN.land, tall: 1 } : { at, r: RUN.reach, tall: 1 };
    this.status = `Tasks ${this.tasks}   Battery ${Math.round(d.charge * 100)}%   Wind ${this.windSpeed.toFixed(0)} m/s   Crashes ${this.crashes} of ${RUN.crashes}`;
    this.progress = d.charge;
    this.text = !this.started ? '{Arm}, then {t+}.' : d.charging ? 'Charging. {Arm} when you have enough.' : chargerAt(this.map.chargers ?? [], d) && d.armed && d.charge < 0.9 && t.kind !== 'land' ? '{Disarm} to charge here.'
      : d.charge < 0.25 ? 'Battery low! Land on a blue pad and stop the motors.' : t.kind === 'ring' ? 'Fly through the ring, from any side.' : t.kind === 'land' ? 'Land inside the green ring.' : 'Collect the three stars.';
    if (d.charge <= 0 || left <= 0) this.result = { title: left <= 0 ? 'Third crash' : 'The battery is empty', rows: [['Tasks finished', String(this.tasks)], ['Strongest wind', `${this.windSpeed.toFixed(0)} m/s`], ['Time', `${Math.round(this.clock)} s`], ['Crashes', String(this.crashes)]] };
  }
}
