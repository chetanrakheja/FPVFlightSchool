import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Delivery, RUSH, STOPS } from '../src/modes/delivery';
import { STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { World, type V3 } from '../src/sim/world';
import { battery, hits, idle, ModePilot } from './mode-pilot';


describe('delivery rush', () => {
  const village = getMap('village'), make = (seed = 1) => new Delivery(village, battery(), undefined, seed);
  it('every stop has free air above it and level ground', () => {
    const w = new World(village), p = new Vector3();
    for (const { name, at: [x, y, z] } of STOPS) for (let a = -RUSH.ring; a <= RUSH.ring; a += 0.4) for (let b = -RUSH.ring; b <= RUSH.ring; b += 0.4) { if (w.heightAt(x + a, z + b) !== y) throw new Error(name); for (let h = 0.6; h < 28; h += 0.5) if (hits(w, p.set(x + a, y + h, z + b), 0.4)) throw new Error(`${name}: something ${h} m up`); }
  });
  it('waits for take-off, then runs for a fixed time and drops old orders', () => {
    const f = make(); for (let i = 0; i < 500; i++) f.tick(idle); expect(f.left).toBe(RUSH.time); expect(f.orders.length).toBe(2);
    f.started = true; let most = 0; for (let i = 0; !f.result; i++) { f.tick(idle); most = Math.max(most, f.orders.length); if (!f.orders.length || f.orders.some((o) => o.left < -0.1)) throw new Error('no order, or an old one is still open'); }
    expect(most).toBe(3); expect(f.clock).toBeCloseTo(RUSH.time, 0); expect(f.result!.rows[0][1]).toBe('Rs 0');
  });
  it('chooses the order the nose points at', () => {
    const f = make(3), d = f.drone;
    for (const o of f.orders) { d.spawn({ at: [0, 0, 0], heading: (Math.atan2(o.at[0], -o.at[2]) * 180) / Math.PI }, f.world); for (let i = 0; i < 3; i++) f.tick(idle); expect(f.chosen).toBe(o); }
  });
  it('a crash and an empty battery cost money, and give no free charge', () => {
    const f = make(), d = f.drone; f.started = true; f.money = 100; d.charge = 0.4; f.carrying = f.orders[0]; d.crashed = true;
    for (let i = 0; i < 2 / STEP; i++) f.tick(idle); expect(f.money).toBe(80); expect(f.carrying).toBeNull(); expect(d.crashed).toBe(false); expect(d.charge).toBeLessThan(0.7);
    d.spawn({ at: [0, 20, 0], heading: 0, air: true }, f.world); d.freeze = 0; d.charge = 0; f.tick(idle); expect(f.money).toBe(60); expect(d.charge).toBeLessThan(0.01); expect(d.pos.y).toBeLessThan(1);
  });
  it.each([1, 2, 3])('a scripted pilot earns money and has to charge, seed %i', (seed) => {
    const f = make(seed), d = f.drone, p = new ModePilot(f); let charges = 0, charging = false, pad: V3 | null = null;
    while (!f.result) {
      if (d.charge < 0.35 && !f.carrying && !pad) pad = f.map.chargers!.map((c) => c.at).sort((a, b) => Math.hypot(a[0] - d.pos.x, a[2] - d.pos.z) - Math.hypot(b[0] - d.pos.x, b[2] - d.pos.z))[0];
      if (d.charging && !charging) charges++; charging = d.charging;
      const goal: V3 = pad ?? f.goal?.at ?? [0, 3, 0], off = Math.hypot(goal[0] - d.pos.x, goal[2] - d.pos.z);
      if (pad && d.charge > 0.95 && !d.armed) pad = null;
      if (off > 1.5) p.go(d.pos.y < 9 && off > 12 ? [d.pos.x, 14, d.pos.z] : [goal[0], off > 14 ? 14 : 10, goal[2]], off > 14 ? 12 : 6, goal);
      else if (pad) d.pos.y > 4 ? p.go([goal[0], d.pos.y - 3, goal[2]]) : p.land(goal[0], goal[2]);
      else { const o = f.carrying, floor = o ? STOPS[o.to].at[1] : goal[1] - 1; p.go([goal[0], Math.max(floor + (o ? 2.2 : 1), d.pos.y - 2), goal[2]]); }
    }
    expect(f.crashes).toBe(0); expect(f.delivered, f.result!.rows.join(' ')).toBeGreaterThan(2); expect(f.money).toBeGreaterThan(100); expect(charges).toBeGreaterThan(0);
  }, 60000);
});
