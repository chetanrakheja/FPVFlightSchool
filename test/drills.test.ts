import { describe, expect, it } from 'vitest';
import { DRILLS } from '../src/lessons/missions/drills';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import { Drone, holdThrottle, STEP } from '../src/sim/drone';
import { flyLesson } from './helpers';

const by = (id: string) => DRILLS.lessons.find((l) => l.id === id)!;
const hands = (r: LessonRunner, sec: number, roll = 0) => { for (let i = 0; i < sec / STEP; i++) { const s = { roll, pitch: 0, yaw: 0, throttle: holdThrottle(r.drone) }; r.drone.step(STEP, s, r.world); r.update(STEP, s); } };
const at = (id: string, index: number) => { const d = new Drone(), l = by(id), r = new LessonRunner({ ...l, steps: l.steps.slice(index) }, d); if (!l.steps[index].start) d.spawn({ at: [0, 4, -12], heading: 0, air: true }, r.world); d.freeze = 0; return { d, r }; };

describe('emergency drills', () => {
  it('a weak motor pulls to its own side, and a small push holds the drone', () => {
    const left = at('weakmotor', 2); hands(left.r, 3.9); expect(Math.abs(left.d.pos.x)).toBeLessThan(0.05); hands(left.r, 3); expect(left.d.pos.x).toBeLessThan(-1.5); expect(left.r.coach + left.r.notice).toMatch(/\{R\+\}/);
    const right = at('weakmotor', 4); hands(right.r, 3); expect(right.d.pos.x).toBeGreaterThan(-9); expect(right.r.coach).toMatch(/\{R-\}/);
    const held = at('weakmotor', 4); hands(held.r, 3, -8 / 45); expect(Math.abs(held.d.pos.x + 10)).toBeLessThan(0.8); expect(Math.abs(held.d.vel.y)).toBeLessThan(0.6);
  });
  it('a gust comes suddenly, pushes hard and ends', () => {
    const { d, r } = at('gust', 0); hands(r, 2.9); expect(d.wind.length()).toBe(0); hands(r, 1.5); expect(d.wind.x).toBeCloseTo(9, 1); expect(r.notice).toMatch(/Gust from the left/); hands(r, 1); expect(d.vel.x).toBeGreaterThan(2); hands(r, 4); expect(d.wind.length()).toBe(0);
  });
  it('the picture goes and comes back, and a restart brings it back at once', () => {
    const { r } = at('nopicture', 1); hands(r, 3.9); expect(r.blind).toBe(false); hands(r, 1); expect(r.blind).toBe(true); r.respawn(); expect(r.blind).toBe(false); r.drone.freeze = 0; hands(r, 5); expect(r.blind).toBe(true); hands(r, 5); expect(r.blind).toBe(false);
  });
  it('home is too far with the first battery', () => {
    const l = by('lowbattery'), home = { ...l, steps: [{ ...l.steps[3], start: l.steps[0].start, pace: 2 }] }, r = new LessonRunner(home, new Drone()); hands(r, 100); expect(r.retries).toBe(1); expect(r.notice).toMatch(/battery was empty/);
  });
  it('nothing is left over in the next flight', () => {
    const d = new Drone(); d.rates = structuredClone(d.rates); hands(new LessonRunner({ ...by('weakmotor'), steps: [by('weakmotor').steps[4]] }, d), 3); expect(d.weak).toBe(-1);
    const r = new LessonRunner(LESSONS.find((l) => l.id === 'hover')!, d); expect([d.weak, d.wind.length(), d.batteryOn, r.blind]).toEqual([0, 0, false, false]);
  });
  it.each(DRILLS.lessons.map((l) => [l.id, l] as const))('%s repeats to the last digit', (_id, l) => { const a = flyLesson(l), b = flyLesson(l); expect(a.log).toEqual(b.log); expect(a.drone.pos.toArray()).toEqual(b.drone.pos.toArray()); }, 30000);
});
