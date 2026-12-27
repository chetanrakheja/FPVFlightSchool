import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import { FreeFlight } from '../src/race/free';
import { Flock, KEEP } from '../src/sim/birds';
import { Drone, holdThrottle, STEP } from '../src/sim/drone';
import { getMap, MAP_IDS, type MapId } from '../src/sim/maps';
import { FLOCKS, MOVERS, Mover, Traffic } from '../src/sim/traffic';
import { covered, WEATHER, weatherOf } from '../src/sim/weather';
import { World } from '../src/sim/world';
import { why } from '../src/race/replay';

const ids = Object.keys(MOVERS) as MapId[];
const all = ids.flatMap((id) => MOVERS[id].map((m, i) => [id, i, m] as const));
const still = (d: Drone) => ({ roll: 0, pitch: 0, yaw: 0, throttle: holdThrottle(d) });

describe('vehicles', () => {
  it.each(all)('%s %i: the whole way is free of walls, pads and the start', (id, _i, def) => {
    const map = getMap(id), w = new World(map), m = new Mover(def), p = new Vector3(), last = new Vector3();
    for (let t = 0; t < 130; t += 0.25) {
      m.place(t); if (t) expect(m.pos.distanceTo(last), `jump at ${t}`).toBeLessThan(2.6); last.copy(m.pos);
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
      for (let x = -m.half.x; x <= m.half.x + 0.01; x += m.half.x / 2) for (let z = -m.half.z; z <= m.half.z + 0.01; z += m.half.z / Math.ceil(m.half.z)) for (let y = 0.65; y <= m.top; y += 0.7)
        w.collide(p.set(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c), 0.15, () => { throw new Error(`${id} ${def.name} hits something at ${p.toArray().map((v) => v.toFixed(1))}, second ${t}`); });
      for (const q of [...map.chargers!, { at: map.pilot, r: 0.5 }]) { const dx = q.at[0] - m.pos.x, dz = q.at[2] - m.pos.z, u = dx * c - dz * s, v = dx * s + dz * c; expect(Math.abs(u) > m.half.x + q.r * 0.6 || Math.abs(v) > m.half.z + q.r * 0.6, `${id} over a pad at ${t}`).toBe(true); }
    }
  });
  it.each(all)('%s %i: vehicles of a map never meet each other', (id, i, def) => {
    const a = new Mover(def); for (const o of MOVERS[id].slice(i + 1)) { const b = new Mover(o); for (let t = 0; t < 200; t += 0.1) { a.place(t); b.place(t); expect(a.pos.distanceTo(b.pos)).toBeGreaterThan(2.4); } }
  });
  it('starts and stops the train softly', () => {
    const m = new Mover(MOVERS.railway[0]); let v = 0, top = 0;
    for (let t = 0; t < 120; t += 0.1) { m.place(t); expect(Math.abs(m.vel.z - v)).toBeLessThan(0.15); v = m.vel.z; top = Math.max(top, Math.abs(v)); } expect(top).toBeCloseTo(6, 1);
  });
  it('knows when the drone flew into a vehicle that stood still', () => {
    const map = getMap('railway'), d = new Drone(), f = new FreeFlight(map, null, d); f.traffic = new Traffic(map); f.tick(still(d)); const p = f.traffic.movers[0].pos;
    d.spawn({ at: [p.x, 2.5, p.z + 22], heading: 0, air: true }, f.world); d.freeze = 0; d.vel.set(0, 0, -7); for (let t = 0; t < 2 && !d.crashed; t += STEP) f.tick(still(d));
    expect(d.crashed).toBe(true); expect(why(d.crash, [], d.spec.twr).text).toBe('It flew into the train.');
  });
  it('is announced, then crashes a drone that stays in its way', () => {
    const map = getMap('railway'), d = new Drone(), events: string[] = [], f = new FreeFlight(map, null, d, (e) => events.push(e.t)); f.traffic = new Traffic(map);
    d.spawn({ at: [15, 2.5, 5], heading: 0, air: true }, f.world); d.freeze = 0; let warned = 0, hit = 0;
    for (let t = 0; t < 40 && !hit; t += STEP) { f.tick(still(d)); if (f.traffic.alert && !warned) warned = t; if (d.crashed) hit = t; }
    // A drone that stood still is not to blame, and the replay must not say so.
    expect(why(d.crash, [], d.spec.twr).text).toMatch(/^The train ran into it/);
    expect(warned).toBeGreaterThan(5); expect(hit - warned).toBeGreaterThan(2); expect(events).toContain('crash');
  });
  it('a drone can land on a coach that stands still, and beside the train nothing happens', () => {
    const map = getMap('railway'), top = new Drone(), f = new FreeFlight(map, null, top); f.traffic = new Traffic(map);
    top.spawn({ at: [15, 5, -50], heading: 0, air: true }, f.world); top.freeze = 0; for (let t = 0; t < 3; t += STEP) f.tick({ ...still(top), throttle: holdThrottle(top) * 0.96 });
    expect(top.crashed).toBe(false); expect(top.pos.y).toBeGreaterThan(4.4); expect(top.pos.y).toBeLessThan(4.7);
  });
  it('changes nothing for a drone that does not touch it', () => {
    for (const id of MAP_IDS) {
      const end = [false, true].map((on) => { const map = getMap(id), d = new Drone(), f = new FreeFlight(map, null, d); if (on) f.traffic = new Traffic(map); d.spawn({ at: [0, 2, 0], heading: 0, air: true }, f.world); for (let i = 0; i < 3000; i++) f.tick({ ...still(d), roll: Math.sin(i / 300) * 0.1 }); return [...d.pos.toArray(), ...d.q.toArray(), d.crashed]; });
      expect(end[1], id).toEqual(end[0]);
    }
  });
  it('is at the same place at the same second for everybody', () => { for (const id of ids) { const a = new Traffic(getMap(id)), b = new Traffic(getMap(id), 10), d = new Drone(); d.pos.set(0, 90, 0); for (let i = 0; i < 5000; i++) a.step(STEP, d); a.movers.forEach((m, i) => expect(m.pos.distanceTo(b.movers[i].pos)).toBeLessThan(1e-6)); } });
  it('stays out of every lesson that does not ask for it', () => {
    for (const l of [...LESSONS, ...ACTIVITIES]) expect(new LessonRunner(l, new Drone()).traffic !== null, l.id).toBe(l.id === 'mist');
    expect(new FreeFlight(getMap('village'), null, new Drone()).traffic).toBeNull();
  });
});

describe('birds', () => {
  it('stay above the ground and out of solid things', () => {
    for (const [id, spot] of Object.entries(FLOCKS)) { const map = getMap(id as MapId), w = new World(map), f = new Flock(spot, map.heightAt), far = new Vector3(0, 500, 0);
      for (let t = 0; t < 90; t += 0.5) { f.update(t, far); for (const p of f.pos) { expect(p.y - map.heightAt(p.x, p.z), id).toBeGreaterThan(2.9); w.collide(p, 0.4, () => { throw new Error(`${id} bird in a wall at ${p.toArray()}`); }); } } }
  });
  it('keep away from the drone, wherever it flies', () => {
    const f = new Flock(FLOCKS.fort, () => 0), d = new Vector3(); for (let t = 0; t < 60; t += 0.05) { d.set(15 + Math.sin(t) * 34, 27 + Math.sin(t * 0.7) * 6, -35 + Math.cos(t * 1.3) * 34); f.update(t, d); for (const p of f.pos) expect(p.distanceTo(d)).toBeGreaterThanOrEqual(KEEP - 1e-6); }
  });
});

describe('weather', () => {
  it('reads old and broken saves as clear', () => { for (const w of [undefined, null, 'snow', 5, '__proto__']) expect(weatherOf(w)).toBe('clear'); expect(weatherOf('fog')).toBe('fog'); });
  it('adds wind for rain only', () => { expect(WEATHER.clear.wind).toBe(0); expect(WEATHER.fog.wind).toBe(0); expect(WEATHER.rain.wind).toBeGreaterThan(0); });
  it('knows a roof', () => { const w = new World(getMap('warehouse')); expect(covered(w, new Vector3(0, 1.5, 0))).toBe(true); expect(covered(new World(getMap('field')), new Vector3(0, 1.5, 0))).toBe(false); });
});
