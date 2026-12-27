import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ACTIVITIES } from '../src/lessons/activities';
import { homeFlight } from '../src/lessons/home';
import { LessonRunner } from '../src/lessons/runner';
import type { Lesson } from '../src/lessons/types';
import { MODES } from '../src/modes';
import { Roulette } from '../src/modes/roulette';
import { FreeFlight } from '../src/race/free';
import { Drone, holdThrottle, STEP } from '../src/sim/drone';
import { getMap, MAP_IDS } from '../src/sim/maps';
import { World } from '../src/sim/world';
import { flyLesson } from './helpers';

const idle = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };

it.each(MAP_IDS)('%s: the helipad comes first, and nothing stands on or over a pad', (id) => {
  const m = getMap(id), w = new World(m), p = new Vector3(); expect(m.chargers![0].at).toEqual(m.start.at); expect(m.chargers!.length).toBeGreaterThan(1);
  for (const c of m.chargers!) for (let a = 0; a < 12; a++) for (const k of [0, 0.5, 1]) {
    const x = c.at[0] + Math.cos(a) * c.r * k, z = c.at[2] + Math.sin(a) * c.r * k; expect(Math.abs(w.heightAt(x, z) - c.at[1]), `${x},${z}`).toBeLessThan(0.12);
    for (let y = 0.3; y < 2.2; y += 0.3) w.collide(p.set(x, c.at[1] + y, z), 0.2, () => { throw new Error(`something at ${x},${y},${z}`); });
  }
});

describe('charging', () => {
  const stand = (x: number, z: number) => { const d = new Drone(); d.batteryOn = true; const f = new FreeFlight(getMap('field'), null, d); d.charge = 0.3; d.spawn({ at: [x, 0, z], heading: 0 }, f.world); for (let t = 0; t < 3; t += STEP) f.tick(idle); return d; };
  it('fills on a pad and nowhere else', () => { const [x, , z] = getMap('field').chargers![1].at; expect(stand(x, z).charge).toBeCloseTo(0.55, 1); expect(stand(x, z).charging).toBe(true); expect(stand(x + 3, z).charge).toBe(0.3); });
  it('does not fill with the motors running', () => { const d = new Drone(); d.batteryOn = true; const f = new FreeFlight(getMap('field'), null, d); d.charge = 0.3; d.arm(0); for (let t = 0; t < 2; t += STEP) f.tick(idle); expect(d.charge).toBeLessThan(0.3); });
  const [x, , z] = getMap('field').chargers![2].at;
  const trip: Lesson = { ...ACTIVITIES[0], id: 'trip', battery: 0.4, whole: true, steps: [{ kind: 'arm', text: '' }, { kind: 'hover', text: '', at: [0, 3, 0], r: 2, tall: 1, hold: 1 }, { kind: 'charge', text: '', at: [x, z], r: 1.3, to: 0.9 }, { kind: 'arm', text: '' }, { kind: 'hover', text: '', at: [x, 3, z], r: 2, tall: 1, hold: 1 }] };
  it('a mission can ask for a charging stop, and the demo pilot makes it', () => { const { run, log } = flyLesson(trip); expect(run.done, log.join('\n')).toBe(true); expect(run.slips).toBe(0); expect(run.drone.charge).toBeGreaterThan(0.85); });
  it('an empty battery starts the mission again with the first charge', () => {
    const d = new Drone(), r = new LessonRunner({ ...trip, battery: 0.02 }, d); d.arm(0);
    for (let t = 0; t < 30 && !r.retries; t += STEP) { const s = { ...idle, throttle: d.pos.y < 1 ? 0.6 : holdThrottle(d) }; d.step(STEP, s, r.world); r.update(STEP, s); }
    expect(r.retries).toBe(1); expect(d.charge).toBe(0.02); expect(r.notice).toMatch(/battery was empty/); expect(d.onGround).toBe(true);
  });
  it('a step that began with a nearly empty battery can still be finished', () => {
    const d = new Drone(), r = new LessonRunner({ ...trip, whole: false, battery: 0.3, steps: [trip.steps[1]] }, d), left: number[] = []; d.spawn({ at: [0, 3, 0], heading: 0, air: true }, r.world); d.freeze = 0; d.drain = 40; d.charge = 0.01; (r as unknown as { full: number }).full = 0.01;
    for (let t = 0; t < 60 && r.retries < 2; t += STEP) { const n = r.retries, s = { ...idle, throttle: holdThrottle(d) }; d.freeze = 0; d.armed = true; d.pos.set(9, 6, 0); d.step(STEP, s, r.world); r.update(STEP, s); if (r.retries > n) left.push(d.charge); }
    expect(left).toEqual([0.3, 1]); expect(r.notice).toMatch(/another one/);
  });
  it('ordinary missions still have no battery limit', () => { const d = new Drone(); new LessonRunner({ ...trip }, d); new LessonRunner(ACTIVITIES[0], d); expect(d.batteryOn).toBe(false); expect(d.charge).toBe(1); });
});

it.each(MAP_IDS)('%s: the flight behind the menu leaves the helipad and lands on it', (id) => {
  const { run, log } = flyLesson(homeFlight(id)); expect(run.done, log.join('\n')).toBe(true); expect(run.crashes).toBe(0); expect(Math.hypot(run.drone.pos.x, run.drone.pos.z)).toBeLessThan(1.5);
});

it('roulette counts a landing on the lit pad only, waits for take-off, and ends', () => {
  const d = new Drone(), f = new Roulette(getMap('field'), d, undefined, 1); for (let i = 0; i < 1000; i++) f.tick(idle); expect(f.left).toBe(25);
  f.started = true; const put = (i: number) => { const c = f.pads[i]; d.spawn({ at: c.at, heading: 0 }, f.world); f.tick(idle); };
  put((f.target + 1) % 6); expect(f.landed).toBe(0); const was = f.target; put(was); expect(f.landed).toBe(1); expect(f.target).not.toBe(was);
  d.spawn({ at: [0, 0, 0], heading: 0 }, f.world); for (let i = 0; i < 26 / STEP && !f.result; i++) f.tick(idle); expect(f.result!.rows[0]).toEqual(['Pads', '1']);
});
it('every challenge has its own name and a map with a picture', () => { expect(new Set(MODES.map((m) => m.id)).size).toBe(MODES.length); for (const m of MODES) expect(MAP_IDS).toContain(m.map); });
