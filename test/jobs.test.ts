import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { Cover, Football, Loop, Trolley } from '../src/lessons/jobs';
import { LessonRunner } from '../src/lessons/runner';
import type { Lesson, Step } from '../src/lessons/types';
import { Drone, holdThrottle, STEP, type Sticks } from '../src/sim/drone';
import { Load } from '../src/sim/load';
import { flyLesson } from './helpers';

const by = (id: string) => ACTIVITIES.find((l) => l.id === id)!;
const still = (d: Drone): Sticks => ({ roll: 0, pitch: 0, yaw: 0, throttle: holdThrottle(d) });
const start = (steps: Step[], extra: Partial<Lesson> = {}) => { const d = new Drone(), r = new LessonRunner({ ...by('pickup'), ...extra, steps }, d); d.freeze = 0; return { d, r }; };
const wait = (r: LessonRunner, sec: number, sticks = still) => { for (let i = 0; i < sec / STEP && !r.done; i++) { const s = sticks(r.drone); r.drone.step(STEP, s, r.world); r.update(STEP, s); } };
const crate = { what: 'crate', name: 'crate', grams: 200 } as const;
const drop = (over: object = {}): Step => ({ kind: 'drop', text: '', at: [0, 0, 0], r: 2.5, soft: 1, cargo: crate, start: { at: [0, 2, 0], heading: 0, air: true }, ...over });

describe('carrying a load', () => {
  it('hangs under the drone, weighs it down, and a centred sprung throttle still holds height', () => {
    const { d, r } = start([drop({ at: [30, 0, 0], start: { at: [0, 8, 0], heading: 0, air: true } })]); wait(r, 4);
    expect(d.pos.y - d.load!.pos.y).toBeCloseTo(Load.LINE, 1); expect(d.load!.share).toBeCloseTo(200 / 620, 1); expect(Math.abs(d.vel.y)).toBeLessThan(0.1);
    expect(holdThrottle(d)).toBeGreaterThan(holdThrottle(Object.assign(new Drone(), {})));
  });
  it('swings and pulls the drone', () => {
    const { d, r } = start([drop({ at: [30, 0, 0], start: { at: [0, 8, 0], heading: 0, air: true } })]); d.load!.vel.x = 3; let most = 0;
    for (let i = 0; i < 100; i++) { wait(r, 0.02); most = Math.max(most, Math.abs(d.vel.x)); }
    expect(most).toBeGreaterThan(0.2); expect(d.crashed).toBe(false);
  });
  it('lets go by itself when held steady, so a radio needs no switch', () => { const { r } = start([drop()]); wait(r, 8); expect(r.done).toBe(true); expect(r.retries).toBe(0); });
  it('the release control works at once over the target', () => { const { r } = start([drop()]); wait(r, 0.5); r.release(); expect(r.load!.held).toBe(false); wait(r, 2); expect(r.done).toBe(true); });
  it('a miss or a hard knock starts the step again, with the load back on the hook', () => {
    const miss = start([drop({ at: [9, 0, 0] })]); wait(miss.r, 0.5); miss.r.release(); wait(miss.r, 3); expect(miss.r.retries).toBe(1); expect(miss.r.notice).toMatch(/outside the ring/); expect(miss.r.load!.held).toBe(true);
    const hard = start([drop({ start: { at: [0, 9, 0], heading: 0, air: true } })]); wait(hard.r, 0.3); hard.r.release(); wait(hard.r, 2.5); expect(hard.r.notice).toMatch(/too hard/);
  });
  it('the hook is locked on the way, and a crash gives the load back', () => {
    const { d, r } = start([{ kind: 'pickup', text: '', at: [0, 0, 0], cargo: crate, start: { at: [0, 1, 0], heading: 0, air: true } }, { kind: 'hover', text: '', at: [0, 9, 0], r: 1, tall: 1, hold: 5 }]);
    for (let i = 0; i < 4000 && r.index === 0; i++) { const s = still(d); if (d.load!.held) s.throttle += 0.12; d.step(STEP, s, r.world); r.update(STEP, s); }
    expect(r.index).toBe(1); r.release(); expect(r.load!.held).toBe(true);
    r.respawn(); expect(d.load!.held).toBe(true); expect(d.pos.y).toBeGreaterThan(2);
  });
  it('is not there in an ordinary lesson after a job', () => { const d = new Drone(); new LessonRunner(by('bullseye'), d); expect(d.load).not.toBeNull(); new LessonRunner(by('balloons'), d); expect(d.load).toBeNull(); });
  it('gives the same flight every time', () => { const a = flyLesson(by('medicine')), b = flyLesson(by('medicine')); expect(a.run.time).toBe(b.run.time); expect(a.drone.pos.toArray()).toEqual(b.drone.pos.toArray()); });
});

describe('covering a plot', () => {
  const push = (id: string, path: [number, number][], y: number, speed: number, sec = 400) => {
    const d = new Drone(), r = new LessonRunner(by(id), d); d.freeze = 0; let i = 0;
    d.pos.set(path[0][0], y, path[0][1]);
    for (let t = 0; t < sec && i < path.length && !r.done && !r.retries; t += STEP) {
      const [x, z] = path[i], dx = x - d.pos.x, dz = z - d.pos.z, n = Math.hypot(dx, dz); if (n < 0.1) { i++; continue; }
      d.vel.set((dx / n) * speed, 0, (dz / n) * speed); d.pos.addScaledVector(d.vel, STEP); d.onGround = false; r.update(STEP, still(d));
    }
    return { r, j: r.job as Cover };
  };
  const field = (xs: number[]): [number, number][] => xs.flatMap((x, i) => (i % 2 ? [[x, -80], [x, -20]] : [[x, -20], [x, -80]]) as [number, number][]);
  it('one pass is not a map: each spot must be seen from two rows', () => { const { j } = push('mapfield', field([39, 39]), 20, 5); expect(j.photos).toBeGreaterThan(20); expect(j.covered).toBe(0); });
  it('photos taken too fast do not make a map', () => { const { r, j } = push('mapfield', field([16.5, 25.5, 34.5, 43.5, 52.5, 61.5]), 20, 13); expect(r.done).toBe(false); expect(j.covered / j.good.length).toBeLessThan(0.7); });
  it('photos from the wrong height do not count', () => expect(push('mapfield', field([16.5, 25.5]), 30, 5).j.photos).toBe(0));
  it('spray outside the crop starts the job again, and wind carries it there', () => {
    const edge: [number, number][] = [[-12.6, -21], [-12.6, -59]];
    expect(push('spray', edge, 2.7, 3).r.notice).toMatch(/outside the crop/); expect(push('spray', [[-27, -21], [-27, -59]], 2.7, 3).j.outside).toBeLessThan(0.05);
    expect(push('spraywind', [[-15.6, -21], [-15.6, -59], [-15.6, -21]], 3.4, 3).r.retries).toBe(1);
  });
});

it('a loop has no jumps, so the jeep never teleports', () => {
  const s = by('jeep').steps[0]; if (s.kind !== 'follow') throw new Error('not a follow step');
  const l = new Loop(s.path); let last = l.point(0).clone();
  for (let d = 0.1; d < l.length + 5; d += 0.1) { const p = l.point(d).clone(); expect(p.distanceTo(last)).toBeLessThan(0.11); last = p; }
});

it.each(['mapfield', 'spray'])('%s: before the first row the coach shows the way to it, and never says off the row', (id) => {
  const s = by(id).steps.find((x) => x.kind === 'cover')!; if (s.kind !== 'cover') throw new Error('no rows'); const { d, r } = start([s]), said: string[] = [], a = s.area;
  const at = (x: number, z: number) => { d.spawn({ at: [x, s.y, z], heading: 0, air: true }, r.world); d.freeze = 0; r.update(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: 0.4 }); said.push(r.coach); return r.coach; };
  const [x, z] = (r.job as Cover).way[0]; expect(at(x, a.z1 + 25)).toMatch(/^The first row is ahead, \d+ m away\. .*\{P\+\}/i); expect(at(x + 15, z - 2)).toMatch(/^The first row is to the left/); expect(at(x - 15, z - 2)).toMatch(/^The first row is to the right/);
  at(x, z - 2); expect(at(x - 8, z - 6)).toMatch(/off the row/i); expect(said.slice(0, 3).join()).not.toMatch(/off the row/i);
});

it('counts a pass under the limbo bar but never over it', () => {
  const { d, r } = start(by('limbo').steps, by('limbo'));
  for (const y of [4, 1]) {
    for (const z of [1, -1]) { d.pos.set(18, y, z); r.update(STEP, still(d)); }
    expect(r.gateIndex).toBe(y === 4 ? 0 : 1);
  }
});

describe('drone football', () => {
  it('a save bounces the drone back without a goal or crash', () => {
    const { d, r } = start(by('football').steps, by('football')), j = r.job as Football;
    d.pos.copy(j.keeper); d.vel.z = -5; r.update(STEP, still(d));
    expect(d.vel.z).toBeGreaterThan(0); expect(d.pos.z).toBeGreaterThan(j.keeper.z);
    expect(j.goals).toBe(0); expect(d.crashed).toBe(false);
    expect(j.coach).toMatch(/Saved/);
  });

  it('requires a forward crossing and a trip back over the half line', () => {
    const { d, r } = start(by('football').steps, by('football')), j = r.job as Football;
    r.stepTime = 2;
    const go = (z: number, y = 3.5) => { d.pos.set(39, y, z); r.update(STEP, still(d)); };
    go(-36, 6); go(-34); expect(j.goals).toBe(0);
    go(-36); expect(j.goals).toBe(1); expect(j.returning).toBe(true);
    go(-24.1); go(-36); expect(j.goals).toBe(1);
    go(-23.9); expect(j.returning).toBe(false); go(-36); expect(j.goals).toBe(2);
    r.stepTime = 181; r.update(STEP, still(d));
    expect((r.job as Football).goals).toBe(0); expect(r.retries).toBe(1);
  });
});

it('the deck catches a low drone only after it matches speed and stays there', () => {
  const { d, r } = start(by('trolley').steps, by('trolley')), j = r.job as Trolley;
  d.pos.copy(j.pos); d.pos.y += 0.05;
  wait(r, 0.7); expect(j.progress).toBe(0); expect(r.index).toBe(0);
  d.pos.copy(j.pos); d.pos.y += 0.06; d.vel.copy(j.vel); d.vel.y = -0.3;
  wait(r, 0.35); expect(j.progress).toBeGreaterThan(0); expect(r.index).toBe(0);
  wait(r, 0.3); expect(r.index).toBe(1); expect(d.crashed).toBe(false);
  expect((r.job as Trolley).s.speed).toBeGreaterThan(j.s.speed);
  r.respawn(); expect((r.job as Trolley).pos.z).toBe(1);
});

it.each(['football', 'trolley', 'tracks', 'relay', 'stepwell', 'goats', 'limbo', 'slalom'])('%s repeats the same flight', id => {
  const a = flyLesson(by(id)), b = flyLesson(by(id));
  expect(a.log).toEqual(b.log); expect(a.run.time).toBe(b.run.time);
  expect(a.drone.pos.toArray()).toEqual(b.drone.pos.toArray());
});
