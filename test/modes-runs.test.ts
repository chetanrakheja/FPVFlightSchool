import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { POINTS, Precision } from '../src/modes/precision';
import { RUN, Survival } from '../src/modes/survival';
import { TIGHT, tightMap } from '../src/modes/tight';
import { Drone, DRONES, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { World, type V3 } from '../src/sim/world';
import { battery, hits, idle, ModePilot } from './mode-pilot';

describe('battery run', () => {
  const arena = getMap('arena'), make = (seed = 1) => new Survival(arena, battery(), undefined, seed);
  it('ends after the third crash, and a restart in the air counts as one', () => {
    const f = make(), d = f.drone; f.started = true; d.charge = 0.6;
    d.crashed = true; f.tick(idle); expect(f.crashes).toBe(1); for (let i = 0; i < 2 / STEP; i++) f.tick(idle); expect(f.crashes).toBe(1); expect(d.charge).toBeLessThan(0.9);
    d.onGround = false; f.reset(); expect(f.crashes).toBe(2); expect(f.result).toBeNull(); f.reset(); expect(f.crashes).toBe(2);
    d.crashed = true; f.tick(idle); expect(f.result!.title).toBe('Third crash');
  });
  it('ends when the battery is empty', () => { const f = make(); f.started = true; f.drone.charge = 0; f.drone.arm(0); f.tick(idle); expect(f.result!.title).toBe('The battery is empty'); });
  it.each([1, 2, 3])('a scripted pilot finishes tasks while the wind grows, and the run ends by itself, seed %i', (seed) => {
    const f = make(seed), d = f.drone, p = new ModePilot(f); let pad: V3 | null = null, wind = 0; const kinds = new Set<string>();
    for (let t = 0; t < 1500 && !f.result; t += STEP) {
      kinds.add(f.task.kind); if (f.windSpeed < wind) throw new Error('the wind fell'); wind = f.windSpeed;
      if (d.charge < 0.45 && !pad) pad = arena.chargers!.map((c) => c.at).sort((a, b) => Math.hypot(a[0] - d.pos.x, a[2] - d.pos.z) - Math.hypot(b[0] - d.pos.x, b[2] - d.pos.z))[0];
      if (pad && d.charge > 0.97 && !d.armed) pad = null;
      const g = f.goal?.at ?? [0, 3, 0]; if (pad) p.land(pad[0], pad[2], 8); else if (f.task.kind === 'land') { const off = Math.hypot(g[0] - d.pos.x, g[2] - d.pos.z); p.go([g[0], off > 0.9 ? 3 : d.pos.y - 0.7, g[2]], 7); } else p.go(g as V3, 7);
    }
    expect(f.result, `still flying after ${f.tasks} tasks`).not.toBeNull(); expect(f.tasks).toBeGreaterThan(RUN.step * 2); expect(wind).toBeGreaterThan(2); expect(kinds.size).toBe(3);
  }, 60000);
});

/** Extra points for the way between two openings, by the number of the opening that comes next. */
const VIA: Record<string, Record<number, V3[]>> = {
  house: { 3: [[4.5, 1.5, -14]], 4: [[9, 1.5, -14], [9, 1.5, -8]], 5: [[5.8, 1.5, -7.2]] }, pipes: { 4: [[4, 3.4, -2], [-3, 2.4, -2]] },
  windows: { 1: [[0, 1.7, -40], [0, 6.5, -40]], 2: [[0, 6.5, -53], [0, 10.9, -53]] }, train: { 0: [[3, 3, -4], [9, 2.15, -10]], 2: [[9, 2.15, -36]], 3: [[12.9, 2.15, -36], [15, 2.15, -34]] },
};
describe('precision', () => {
  it.each(TIGHT.map((t) => [t.id, t] as const))('%s: every opening is open, and a scripted pilot finishes without a touch', (id, t) => {
    const d = new Drone(DRONES[t.drone]), f = new Precision(t, d), p = new ModePilot(f), w = f.world, q = new Vector3();
    for (const g of t.gates) { const a = (g.heading * Math.PI) / 180; for (const s of [-0.5, 0, 0.5]) expect(hits(w, q.set(g.at[0] + Math.sin(a) * s, g.at[1], g.at[2] - Math.cos(a) * s), Math.min(g.w, g.h) / 2 - 0.12), `${id} ${g.at}`).toBe(false); }
    p.reach([0, t.gates[0].at[1], 0], 0.4, 3);
    t.gates.forEach((g, i) => {
      const a = (g.heading * Math.PI) / 180, k = id === 'pipes' ? 3.2 : t.drone === 'whoop' ? 0.6 : 1.2, by = (s: number): V3 => [g.at[0] + Math.sin(a) * s, g.at[1], g.at[2] - Math.cos(a) * s];
      for (const v of [...(VIA[id]?.[i] ?? []), by(-k), by(k)]) p.reach(v, 0.2, 3.5, 15);
      expect(f.gate, `${id}: opening ${i + 1}, at ${d.pos.toArray().map((n) => n.toFixed(1))}`).toBe(i + 1);
    });
    expect(f.finished).toBe(true); expect(f.touches).toBe(0); expect(f.crashes).toBe(0); expect(f.points).toBeGreaterThan(300);
  }, 60000);
  it('counts one touch for one scrape, and takes points for touches and seconds', () => {
    const t = TIGHT.find((q) => q.id === 'pipes')!, d = new Drone(), f = new Precision(t, d); f.started = true; const wall: V3 = [0, 1.9 - 1.15 + 0.15, -12];
    for (let i = 0; i < 100; i++) { d.spawn({ at: wall, heading: 0, air: true }, f.world); f.tick(idle); } expect(f.touches).toBe(1);
    d.spawn({ at: [0, 9, 0], heading: 0, air: true }, f.world); for (let i = 0; i < 400; i++) { d.freeze = 1; f.tick(idle); }
    d.spawn({ at: wall, heading: 0, air: true }, f.world); f.tick(idle); expect(f.touches).toBe(2); expect(f.points).toBe(Math.round(POINTS.full - 2 * POINTS.touch - f.clock * POINTS.second));
  });
  it('a crash ends the run without points, and a restart begins again', () => {
    const f = new Precision(TIGHT[0], new Drone(DRONES.whoop)); f.started = true; f.gate = 2; f.touches = 3; f.clock = 9; f.reset(); expect([f.gate, f.touches, f.clock, f.started]).toEqual([0, 0, 0, false]);
    f.started = true; f.drone.crashed = true; f.tick(idle); expect(f.finished).toBe(false); expect(f.result!.rows[0][1]).toBe('none');
  });
  it('the added walls leave the helipad and the way out of it clear', () => { for (const t of TIGHT) { const w = new World(tightMap(t)), p = new Vector3(); for (let y = 0.4; y < 4; y += 0.3) expect(hits(w, p.set(0, y, 0), 0.4), t.id).toBe(false); } });
});
