import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import { advice, dismiss, noHabits, SKILLS, Watcher } from '../src/progress/coach';
import { Drone, STEP } from '../src/sim/drone';

const flights = (n: number, each: (w: Watcher) => void, h = noHabits(), lesson = 'other') => { for (let i = 0; i < n; i++) { const w = new Watcher(h); each(w); w.done(lesson); } return h; };

describe('the weak-skill coach', () => {
  it('names a lesson that exists for every skill, in one sentence', () => { for (const s of Object.values(SKILLS)) { expect([...LESSONS, ...ACTIVITIES].some((l) => l.id === s.lesson), s.lesson).toBe(true); expect(s.why).toMatch(/^[^.]+\.$/); } });
  it('says nothing after one bad flight, however bad', () => expect(advice(flights(1, (w) => { for (let i = 0; i < 9; i++) w.crash('front', 'angle'); }))).toBeNull());
  it('sees a pattern over several flights', () => expect(advice(flights(2, (w) => { w.crash('sink', 'angle'); w.crash('cut', 'angle'); }))).toMatchObject({ skill: 'descent', lesson: 'ladder' }));
  it('one mistake now and then is not a pattern', () => expect(advice(flights(12, () => {}, flights(2, (w) => w.crash('side', 'angle'))))).toBeNull());
  it('gives one suggestion, the most frequent, and not the lesson just flown', () => {
    const h = flights(3, (w) => { w.missed('angle'); w.missed('angle'); w.crash('front', 'angle'); w.crash('front', 'angle'); }); h.n.stop = 9;
    expect(advice(h)!.lesson).toBe('forward'); expect(advice(h, 'forward')!.lesson).toBe('turns');
  });
  it('is quiet after "not now", and then needs a stronger pattern', () => {
    const h = flights(3, (w) => { w.missed('angle'); w.missed('angle'); }); dismiss(h, 'gates'); expect(advice(h)).toBeNull();
    flights(3, () => {}, h); expect(advice(h)).toBeNull(); flights(8, (w) => { w.missed('angle'); w.missed('angle'); }, h); expect(advice(h)!.skill).toBe('gates');
  });
  it('the lesson for a skill clears it', () => { const h = flights(3, (w) => { w.missed('angle'); w.missed('angle'); }); new Watcher(h).done('turns'); expect(advice(h)).toBeNull(); expect(h.n.gates).toBeUndefined(); });
  it('acro mistakes are only counted in acro', () => { const h = flights(4, (w) => { w.crash('tilt', 'angle'); w.crash('flipped', 'angle'); }); expect(advice(h)).toBeNull(); expect(advice(flights(3, (w) => { w.missed('acro'); w.missed('acro'); }))!.lesson).toBe('acroturns'); });
  it('notices a landing beside the pad, a sliding one, and a height that was lost, but not a good flight', () => {
    const go = (f: (d: Drone, r: LessonRunner, step: () => void) => void, id: string, index: number) => {
      const h = noHabits(), w = new Watcher(h), d = new Drone(), r = new LessonRunner(LESSONS.find((l) => l.id === id)!, d); r.index = index; d.freeze = 0; f(d, r, () => { for (let i = 0; i < 60; i++) w.see(r, STEP); }); return h.n;
    };
    const touch = (x: number, vx: number) => go((d, _r, step) => { d.pos.set(x, 2, 0); d.onGround = false; step(); d.vel.set(vx, 0, 0); d.onGround = true; step(); }, 'takeoff', 2);
    expect(touch(0, 0)).toEqual({}); expect(touch(5, 0)).toEqual({ landing: 1 }); expect(touch(0, 2)).toEqual({ landing: 1 });
    const heights = (...ys: number[]) => go((d, _r, step) => { d.onGround = false; for (const y of ys) { d.pos.set(0, y, 0); step(); } }, 'hover', 2);
    expect(heights(0.3, 1, 2.5, 2.6, 2.4)).toEqual({}); expect(heights(0.3, 2.5, 4, 2.5, 1)).toEqual({ height: 1 });
  });
});
