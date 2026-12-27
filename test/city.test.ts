import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ACTIVITIES } from '../src/lessons/activities';
import type { LeadBoat } from '../src/lessons/jobs';
import { LessonRunner } from '../src/lessons/runner';
import { FEST, KiteFest, LEVELS, type Level } from '../src/modes/kites';
import { long, onStreet, route, type Spot } from '../src/sim/canals';
import { Drone, STEP } from '../src/sim/drone';
import { roofs as townRoofs } from '../src/sim/flood';
import { Kites, PARTS } from '../src/sim/kites';
import type { Lot } from '../src/sim/lots';
import { getMap, type MapId } from '../src/sim/maps';
import { roofs as cityRoofs } from '../src/sim/rooftops';
import { FLOOD, ROOFTOPS } from '../src/sim/sites';
import { World, type V3 } from '../src/sim/world';
import { flyLesson } from './helpers';
import { hits, idle, ModePilot } from './mode-pilot';

describe('roofs', () => {
  it.each([['rooftops', cityRoofs], ['flood', townRoofs]] as [MapId, Lot[]][])('%s: a drone lands on every roof, and the wall below it is solid', (id, roofs) => {
    const w = new World(getMap(id)), p = new Vector3(); let landed = 0;
    for (const l of roofs) {
      const [cx, cz] = [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]; expect(w.heightAt(cx, cz)).toBe(l.h);
      expect(hits(w, p.set(cx, l.h - 1, cz), 0.1)).toBe(true);
      // The first free spot of the roof, looking down from above.
      spot: for (let x = l.x0 + 1; x < l.x1 - 1; x += 0.8) for (let z = l.z0 + 1; z < l.z1 - 1; z += 0.8) {
        for (let y = 0.4; y < 3; y += 0.3) if (hits(w, p.set(x, l.h + y, z), 0.3)) continue spot;
        const d = new Drone(); d.spawn({ at: [x, l.h + 0.4, z], heading: 0, air: true }, w); d.freeze = 0; for (let i = 0; i < 400; i++) d.step(STEP, idle, w);
        expect([d.onGround, d.crashed], `${id} ${x},${z}`).toEqual([true, false]); expect(d.pos.y).toBeCloseTo(l.h + 0.05, 1); landed++; break spot;
      }
    }
    expect(landed).toBe(roofs.length);
  });
  it('the roofs for jobs, kite flyers and people are open to the sky', () => {
    const p = new Vector3(), look = (id: MapId, at: V3, r: number) => { const w = new World(getMap(id)); expect(w.heightAt(at[0], at[2]), `${id} ${at}`).toBe(at[1]); for (let a = 0; a < 6.3; a += 0.5) for (let y = 0.5; y < 20; y += 0.4) if (hits(w, p.set(at[0] + r * Math.cos(a), at[1] + y, at[2] + r * Math.sin(a)), 0.3)) throw new Error(`${id} ${at}: blocked ${y} m up`); };
    for (const at of Object.values(ROOFTOPS.roofs)) look('rooftops', at, 1.6); for (const at of ROOFTOPS.flyers) look('rooftops', at, 0.6); for (const at of FLOOD.people) look('flood', at, 1);
  });
  it('the narrow lanes and the old gate are open from end to end', () => {
    const w = new World(getMap('rooftops')), p = new Vector3(), fly = (a: V3, b: V3) => { const u = new Vector3(...a), v = new Vector3(...b), n = Math.ceil(u.distanceTo(v) / 0.1); for (let i = 0; i <= n; i++) if (hits(w, p.lerpVectors(u, v, i / n), 0.35)) throw new Error(`blocked at ${p.toArray().map((q) => q.toFixed(1))}`); };
    for (const x of [-46.2, -24.7, 24.7, 46.2]) { fly([x, 2.5, 30], [x, 2.5, -46]); if (x < 46) fly([x, 2.5, -56], [x, 2.5, -105]); }
    fly([0, 2.5, -14], [0, 2.5, -105]); fly([-80, 3, -50.7], [-68, 3, -50.7]); fly([13.2, 3, -72], [13.2, 3, -88]);
  });
});

describe('flooded streets', () => {
  it('the shortest way stays on the water and turns at the corners', () => {
    const { xs, zs } = FLOOD, on = ([x, z]: Spot) => xs.some((a) => Math.abs(a - x) < 1e-6) || zs.some((a) => Math.abs(a - z) < 1e-6), places: Spot[] = [];
    for (let x = -50; x <= 50; x += 9.7) for (let z = -100; z <= -10; z += 11.3) { const s = onStreet(x, z); expect(on(s)).toBe(true); places.push(s); }
    for (const a of places) for (const b of places) { const w = route(a, b), direct = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); expect(long(w)).toBeGreaterThanOrEqual(direct - 1e-6); expect(long(w)).toBeLessThan(direct + 28.1); w.slice(1).forEach((p, i) => { const q = w[i], mid: Spot = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; expect(on(mid)).toBe(true); expect(p[0] === q[0] || p[1] === q[1]).toBe(true); }); }
  });
  it('the boat has room in the middle of every street', () => {
    const w = new World(getMap('flood')), p = new Vector3();
    for (const x of FLOOD.xs) for (let z = -90; z <= -18; z += 0.5) expect(hits(w, p.set(x, FLOOD.water + 1.1, z), 1), `${x},${z}`).toBe(false);
    for (const z of FLOOD.zs) for (let x = -42; x <= 42; x += 0.5) expect(hits(w, p.set(x, FLOOD.water + 1.1, z), 1), `${x},${z}`).toBe(false);
  });
  const lesson = ACTIVITIES.find((l) => l.id === 'floodrescue')!, last = lesson.steps[lesson.steps.length - 1];
  const start = () => { const d = new Drone(), r = new LessonRunner({ ...lesson, steps: [last] }, d); d.freeze = 0; return { d, r, j: r.job as LeadBoat }; };
  const hold = (r: LessonRunner, d: Drone, at: V3, sec: number) => { for (let i = 0; i < sec / STEP && !r.done; i++) { d.pos.set(...at); d.vel.set(0, 0, 0); d.onGround = false; r.update(STEP, idle); } };
  it('the boat follows the light, waits without it, and never leaves the water', () => {
    const { d, r, j } = start(); hold(r, d, [-14, 10, -30], 1); expect(j.sees).toBe(true); const x = j.pos.x; expect(x).toBeLessThan(-2);
    hold(r, d, [-14, 10, -80], 2); expect(j.sees).toBe(false); const stop = j.pos.clone(); hold(r, d, [-14, 10, -80], 2); expect(j.pos.distanceTo(stop)).toBe(0);
    hold(r, d, [-14, 30, -18], 1); expect(j.sees).toBe(false); expect(j.coach).toMatch(/cannot see your light|Too high/);
    hold(r, d, [-14, 10, -31], 9); expect(Math.hypot(j.pos.x + 14, j.pos.z + 31)).toBeLessThan(3); expect(j.aboard).toEqual([true, false, false]);
  });
  it('a crash keeps the people who are on board', () => { const { d, r, j } = start(); hold(r, d, [-14, 10, -31], 14); expect(j.aboard[0]).toBe(true); r.respawn(); expect((r.job as LeadBoat).aboard[0]).toBe(true); });
  it('the boat goes the same way every time', () => { const one = { ...lesson, steps: [last] }, a = flyLesson(one, 'gentle', 20), b = flyLesson(one, 'gentle', 20); expect((a.run.job as LeadBoat).aboard[0]).toBe(true); expect(a.run.time).toBe(b.run.time); expect(a.drone.pos.toArray()).toEqual(b.drone.pos.toArray()); });
});

describe('kite festival', () => {
  const map = getMap('rooftops'), make = (level: Level = 'few', seed = 1) => { const d = new Drone(); d.wind.set(FEST.wind * 0.85, 0, FEST.wind * 0.5); d.gust = FEST.wind * 0.25; return new KiteFest(map, d, undefined, level, seed); };
  it('no kite or string goes through a house, a tank or the ground, and they move slowly', () => {
    const w = new World(map), k = new Kites(LEVELS.many, 120), was = k.all.map((q) => q.pos.clone()), p = new Vector3();
    for (let t = 0; t < 60; t += 0.5) {
      k.update(0.5);
      k.all.forEach((q, i) => { expect(q.pos.distanceTo(was[i]) / 0.5).toBeLessThan(6); was[i].copy(q.pos); expect(q.line[0].distanceTo(p.set(...q.hand))).toBeLessThan(1e-6); expect(q.line[PARTS].distanceTo(q.pos)).toBeLessThan(1e-6);
        for (let n = 1; n <= PARTS; n++) for (const s of [0, 0.5]) if (hits(w, p.lerpVectors(q.line[n - 1], q.line[n], s), 0.05)) throw new Error(`kite ${i} at ${p.toArray().map((v) => v.toFixed(1))}`); });
    }
  });
  it('a string costs the drone, says why, and the third time ends the game', () => {
    const f = make(), d = f.drone; f.started = true;
    for (let n = 1; n <= FEST.lives; n++) {
      const k = f.kites.all[n], m = k.line[4]; d.spawn({ at: [m.x, m.y + 0.05, m.z], heading: 0, air: true }, f.world); d.freeze = 0; f.tick(idle); expect(d.crashed).toBe(true); f.tick(idle); expect(f.crashes).toBe(n);
      if (n < FEST.lives) { f.tick(idle); for (let i = 0; i < 100; i++) f.tick(idle); expect(f.text).toMatch(/string cut a propeller/); for (let i = 0; i < 2 / STEP; i++) f.tick(idle); expect(d.crashed).toBe(false); expect(Math.hypot(d.pos.x, d.pos.z)).toBeLessThan(1); }
    }
    expect(f.result!.title).toBe('No drones left');
  });
  it('warns before a string is touched', () => { const f = make(), d = f.drone, sounds: string[] = []; f.sound = (e) => sounds.push(e); f.started = true; const m = f.kites.all[2].line[5]; d.spawn({ at: [m.x + 2.5, m.y + 1, m.z], heading: 270, air: true }, f.world); f.tick(idle); expect(f.text).toMatch(/^String \d m /); expect(sounds).toContain('tick'); expect(d.crashed).toBe(false); });
  it('waits for take-off and ends after three minutes', () => { const f = make(); for (let i = 0; i < 500; i++) f.tick(idle); expect(f.left).toBe(FEST.time); f.started = true; f.left = 0.01; for (let i = 0; i < 20 && !f.result; i++) f.tick(idle); expect(f.result!.title).toBe('Time is up'); });
  it.each([['few', 1], ['few', 2], ['many', 3]] as [Level, number][])('a scripted pilot films kites without touching a string, %s kites, seed %i', (level, seed) => {
    const f = make(level, seed), d = f.drone, pilot = new ModePilot(f), TOP = 47, p = new Vector3(), q = new Vector3(); let spot: Vector3 | null = null, last = -1;
    /** Clear air from the top down to a place beside the kite. */
    const free = (at: Vector3) => { for (let y = at.y; y < TOP; y += 1.5) if (f.kites.nearest(p.set(at.x, y, at.z), q).far < 2.6) return false; return f.kites.nearest(at, q).far > 2.6; };
    const choose = () => { const k = f.kites.all[f.target].pos; let best: Vector3 | null = null, far = 0; for (let a = 0; a < 6.28; a += 0.35) for (const up of [0.5, 2.5]) { const at = new Vector3(k.x + 5.8 * Math.cos(a), k.y + up, k.z + 5.8 * Math.sin(a)); if (!free(at)) continue; const room = f.kites.nearest(at, q).far; if (room > far) { far = room; best = at; } } return best; };
    for (let t = 0; t < FEST.time + 5 && !f.result; t += STEP) {
      const k = f.kites.all[f.target]; if (f.target !== last) { last = f.target; spot = null; }
      const over = spot && Math.hypot(d.pos.x - spot.x, d.pos.z - spot.z) < 1.2;
      if (!spot && d.pos.y > TOP - 2) spot = choose(); if (spot && Math.floor(t / STEP) % 250 === 0 && !over) spot = choose();
      const look = k.pos.toArray(); if (!spot || (!over && d.pos.y < TOP - 2)) pilot.go([d.pos.x, TOP, d.pos.z], 6, look); else pilot.go(over ? spot.toArray() : [spot.x, TOP, spot.z], over ? 4 : 9, look);
    }
    expect(f.crashes, `filmed ${f.filmed}`).toBe(0); expect(f.filmed).toBeGreaterThan(3); expect(f.result!.title).toBe('Time is up');
  }, 60000);
});
