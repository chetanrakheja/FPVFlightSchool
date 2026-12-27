import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Drone, STEP, type Sticks } from '../src/sim/drone';
import { DRONES } from '../src/sim/fleet';
import { getMap, MAP_IDS } from '../src/sim/maps';
import { FOOT, World, type MapDef, type Prop } from '../src/sim/world';
import { BAR, heightBand } from '../src/ui/hud';

const flat = (props: Prop[], heightAt: MapDef['heightAt'] = () => 0) => new World({ id: 'x', name: '', blurb: '', size: 90, ground: 'grass', start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 2, 5], props, heightAt });
const from = (w: World, y: number, x = 0, z = 0, r = 0.16) => w.clearance(new Vector3(x, y, z), r);
const OFF: Sticks = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };

describe('the height reading', () => {
  it('counts from the ground, whatever its level', () => { expect(from(flat([]), 3 + FOOT)).toBeCloseTo(3); expect(from(flat([], () => -2), 3 + FOOT)).toBeCloseTo(5); expect(from(flat([]), 0)).toBe(0); });
  it('counts from a roof below, not from one above or beside', () => {
    const w = flat([{ t: 'box', p: [0, 2, 0], s: [4, 4, 4], m: 'brick' }, { t: 'box', p: [0, 9, 0], s: [4, 0.2, 4], m: 'roof' }]);
    expect(from(w, 6.16)).toBeCloseTo(2); expect(from(w, 6 + FOOT, 3)).toBeCloseTo(6); expect(from(w, 10.26)).toBeCloseTo(1);
  });
  it('follows turned and leaning roofs and round tanks', () => {
    const turned = flat([{ t: 'box', p: [0, 1, 0], s: [8, 2, 2], yaw: 90, m: 'brick' }]); expect(from(turned, 5.16, 0, 3)).toBeCloseTo(3); expect(from(turned, 5 + FOOT, 3)).toBeCloseTo(5);
    const lean = flat([{ t: 'box', p: [0, 4, 0], s: [8, 0.2, 8], roll: 30, m: 'roof' }]), a = from(lean, 9, -2), b = from(lean, 9, 2);
    expect(Math.abs(a - b)).toBeCloseTo(4 * Math.tan(Math.PI / 6)); expect((a + b) / 2).toBeCloseTo(9 - 0.16 - 4 - 0.1 / Math.cos(Math.PI / 6));
    expect(from(flat([{ t: 'cyl', p: [0, 0, 0], r: 1, h: 2, m: 'metal' }]), 5.16)).toBeCloseTo(3);
  });
  it('does not jump over trees and wires, but is right just above them', () => {
    const w = flat([{ t: 'tree', p: [0, 0, 0], h: 8, kind: 'broad' }, { t: 'box', p: [9, 5, 0], s: [0.1, 0.1, 20], m: 'dark' }]);
    expect(from(w, 12 + FOOT)).toBeCloseTo(12); expect(from(w, 8 + FOOT, 9)).toBeCloseTo(8); expect(from(w, 5.05 + 0.16 + 0.1, 9)).toBeCloseTo(0.1);
  });
  it('sees crates put down in the flight', () => { const w = flat([]); w.setLoose([{ t: 'box', p: [0, 0.5, 0], s: [1, 1, 1], m: 'carton' }]); expect(from(w, 2.16)).toBeCloseTo(1); w.setLoose([]); expect(from(w, 2 + FOOT)).toBeCloseTo(2); });
});

it.each(MAP_IDS)('is zero when a drone of any size rests on something: %s', (id) => {
  const m = getMap(id), w = new World(m);
  for (const spec of Object.values(DRONES)) {
    let n = 0;
    for (const p of m.props) {
      if (n >= 12) break; if (p.t !== 'box' || p.ghost || p.roll || Math.min(p.s[0], p.s[2]) < 1.2) continue;
      const top = p.p[1] + p.s[1] / 2, d = new Drone(spec); if (top < m.heightAt(p.p[0], p.p[2]) + 0.05) continue;
      d.spawn({ at: [p.p[0], top + spec.radius + 0.1, p.p[2]], heading: 0, air: true }, w); d.freeze = d.power = 0; d.armed = false;
      let inside = false; w.collide(d.pos, spec.radius, () => { inside = true; }); if (inside) continue; // Something is stacked on it.
      for (let i = 0; i < 1 / STEP; i++) d.step(STEP, OFF, w);
      if (d.crashed || d.speed > 0.1 || Math.abs(d.pos.y - top) > spec.radius + 0.1) continue; // It slid off.
      n++; expect(w.clearance(d.pos, spec.radius), `${spec.id} on ${p.m} at ${p.p}`).toBeLessThan(0.05);
    }
    if (spec.id === 'trainer') expect(n).toBeGreaterThan(2);
  }
});

describe('the height bar', () => {
  it('has one scale for every goal', () => { for (const tall of [0.15, 1, 3]) { const b = heightBand(1.5, tall); expect(b.top - b.bottom).toBeCloseTo(2 * tall); expect((b.top + b.bottom) / 2).toBeCloseTo(1.5); } });
  it('shows an arrow only when the goal is beyond the bar', () => { expect(heightBand(BAR + 2, 1).off).toBe(1); expect(heightBand(-BAR - 2, 1).off).toBe(-1); expect(heightBand(BAR + 0.5, 1)).toEqual({ top: BAR, bottom: BAR - 0.5, off: 0 }); });
});
