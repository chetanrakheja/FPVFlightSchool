import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ACTIVITIES } from '../src/lessons/activities';
import { LOST_DRONE, THINGS } from '../src/lessons/missions/checks';
import { HIGH_VILLAGE } from '../src/lessons/missions/deliveries';
import { FIRES, HERD_SIZES, NILGAI } from '../src/lessons/missions/lookout';
import type { Search } from '../src/lessons/jobs';
import { LessonRunner } from '../src/lessons/runner';
import { LOST, PATIENCE, Signal } from '../src/lessons/signal';
import { SCARE } from '../src/lessons/wildlife';
import { FreeFlight } from '../src/race/free';
import { Drone, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { DemoPilot } from '../src/sim/pilot';
import { World } from '../src/sim/world';

const by = (id: string) => ACTIVITIES.find((l) => l.id === id)!;
const idle = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
const begin = (id: string, index = 0) => { const d = new Drone(), l = by(id), r = new LessonRunner({ ...l, steps: l.steps.slice(index) }, d); return { d, r }; };
/** Hold the drone at a place for some seconds. */
const stay = (d: Drone, r: LessonRunner, at: [number, number, number], sec: number) => { d.freeze = 0; const before = r.retries; for (let t = 0; t < sec && r.retries === before; t += STEP) { d.pos.set(...at); d.vel.set(0, 0, 0); d.onGround = false; r.update(STEP, idle); } };

describe('charging pads that work', () => {
  it.each(['longhaul', 'powercut'])('%s: stops at the pad with power, and at no other', (id) => {
    const l = by(id), all = getMap(l.map).chargers!, s = l.steps.find((x) => x.kind === 'charge')!; if (s.kind !== 'charge') throw new Error('no stop');
    expect(l.pads).toHaveLength(1); expect([all[l.pads![0]].at[0], all[l.pads![0]].at[2]]).toEqual(s.at);
    all.forEach((p, i) => { const { d, r } = begin(id); d.charge = 0.3; d.spawn({ at: p.at, heading: 0 }, r.world); for (let t = 0; t < 1; t += STEP) r.update(STEP, idle); expect(d.charge > 0.3, `pad ${i}`).toBe(l.pads!.includes(i)); });
  });
  it.each(['longhaul', 'powercut'])('%s: without the stop the battery is empty before the end', (id) => {
    const l = by(id), at = l.steps.findIndex((x) => x.kind === 'charge'), d = new Drone(), r = new LessonRunner({ ...l, steps: l.steps.filter((_, i) => i !== at && i !== at + 1) }, d), p = new DemoPilot();
    for (let t = 0; t < 200 && !r.done && !r.retries; t += STEP) { const s = p.fly(r, STEP); if (p.wantArm && !d.armed) d.arm(s.throttle); if (p.wantRelease) r.release(); d.step(STEP, s, r.world); r.update(STEP, s); }
    expect(r.done).toBe(false); expect(r.notice).toMatch(/battery was empty/);
  });
  it('the fast battery does not follow the pilot into free flight or other missions', () => {
    const { d } = begin('longhaul'); expect(d.drain).toBeGreaterThan(1); new FreeFlight(getMap('field'), null, d); expect(d.drain).toBe(1);
    const e = begin('powercut').d; new LessonRunner(by('pickup'), e); expect(e.drain).toBe(1); expect(e.batteryOn).toBe(false);
  });
});

describe('video signal', () => {
  const w = new World(getMap('bando')), s = new Signal(w, getMap('bando').pilot);
  it('is full in open air, gone low behind the building, and back above it', () => { expect(s.at(0, 5, -20)).toBe(1); expect(s.at(8, 5, -60)).toBeLessThan(LOST); expect(s.at(8, 32, -60)).toBeGreaterThan(0.85); });
  it('hills block it too', () => { const v = new Signal(new World(getMap('valley')), [0, 1.7, 5]); expect(v.at(-128, 64, -264)).toBeLessThan(1); expect(v.at(0, 40, -40)).toBe(1); });
  it('changes slowly, so the noise never flashes', () => { const q = new Signal(w, getMap('bando').pilot), p = new Vector3(8, 5, -60); let last = q.value; for (let i = 0; i < 1000; i++) { q.update(STEP, p); expect(last - q.value).toBeLessThan(0.005); last = q.value; } expect(q.value).toBeLessThan(LOST); });
  it('coaches the pilot to climb, and gives up only after some seconds', () => {
    const { d, r } = begin('lostsignal', 2); stay(d, r, [8, 5, -60], 3); expect(r.coach).toMatch(/\{T\+\} to climb above the building/); expect(r.status).toMatch(/^Signal \d+%/); expect(r.retries).toBe(0);
    stay(d, r, [8, 5, -60], PATIENCE); expect(r.retries).toBe(1); expect(r.notice).toMatch(/No picture/); expect(r.signal!.value).toBeGreaterThan(0.9);
  });
  it('turning back is as good as climbing', () => { const { d, r } = begin('lostsignal', 1); stay(d, r, [8, 5, -60], 2); expect(r.index).toBe(0); stay(d, r, [23, 5, -30], 5); expect(r.index).toBe(1); });
  it('is not there in other missions', () => { const { d, r } = begin('goats'); stay(d, r, [0, 18, 0], 0.1); expect(r.signal).toBeNull(); expect(r.status).toMatch(/^Found/); });
});

describe('wildlife', () => {
  it('counts a group from high up and leaves it calm', () => { const { d, r } = begin('wildlife'), j = r.job as Search; stay(d, r, [-30, 26, -22], 2); expect(j.found[0]).toBe(true); expect(j.status).toMatch(/^Counted 3 animals/); expect(j.herds!.scares).toBe(0); expect(r.time).toBeLessThan(3); });
  it('a low drone makes a group run, costs time once, and takes it off the count', () => {
    const { d, r } = begin('wildlife'), j = r.job as Search; stay(d, r, [-30, 26, -22], 2); const was = [...j.at[0]], t = r.time;
    stay(d, r, [-30, 10, -44], 2); expect(j.found[0]).toBe(false); expect(j.herds!.scares).toBe(1); expect(r.time - t).toBeCloseTo(SCARE + 2, 0); expect(r.notice).toMatch(/ran away/);
    expect(Math.hypot(j.at[0][0] - was[0], j.at[0][2] - was[2])).toBeGreaterThan(12); expect(NILGAI[0]).toEqual([-30, 0.5, -48]);
  });
  it('knows how many there are in every group', () => { expect(HERD_SIZES).toHaveLength(NILGAI.length); });
});

describe('places of the missions', () => {
  it('the high village is flat enough for a box, with nothing over it', () => {
    const w = new World(getMap('valley')), [x, y, z] = HIGH_VILLAGE; for (let a = 0; a < 12; a++) for (const k of [0, 1.5, 2.4]) expect(Math.abs(w.heightAt(x + Math.cos(a) * k, z + Math.sin(a) * k) - y)).toBeLessThan(0.5);
    for (let h = 3; h < 25; h++) w.collide(new Vector3(x, y + h, z), 2, () => { throw new Error('blocked'); });
  });
  it('fires and lost things stand on the ground, in the open', () => {
    const v = new World(getMap('valley')); for (const f of FIRES) { expect(Math.abs(v.heightAt(f.at[0], f.at[2]) - f.at[1]), f.name).toBeLessThan(0.6); v.collide(new Vector3(f.at[0], f.at[1] + 3, f.at[2]), 2, () => { throw new Error(f.name); }); }
    for (const [map, list] of [['energy', THINGS], ['bando', [LOST_DRONE]]] as const) { const w = new World(getMap(map)); for (const t of list) w.collide(new Vector3(t[0], 1, t[2]), 0.9, () => { throw new Error(`${map} ${t}`); }); }
  });
});
