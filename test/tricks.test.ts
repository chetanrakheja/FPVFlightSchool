import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import { comboScore, TrickCounter, TrickFinder, TRICKS, type TrickEvent, type TrickId } from '../src/race/tricks';
import { Drone, holdThrottle, hoverThrottle, STEP, type FlightMode, type Sticks } from '../src/sim/drone';
import { DemoPilot } from '../src/sim/pilot';
import { RATE_PRESETS } from '../src/sim/rates';
import { World } from '../src/sim/world';

const world = new World({ id: 't', name: '', blurb: '', size: 100, ground: 'grass', props: [], start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 0, 0], heightAt: () => 0 });
type Move = [seconds: number | ((d: Drone) => boolean), sticks: Partial<Sticks>];
/** Fly a list of stick positions and say which tricks were named. */
function fly(moves: Move[], o: { rates?: string; mode?: FlightMode; y?: number; speed?: number } = {}) {
  const d = new Drone(), t = new TrickCounter(), log: TrickEvent[] = [];
  d.rates = structuredClone(RATE_PRESETS[o.rates ?? 'betaflight'].rates); d.mode = o.mode ?? 'acro';
  d.spawn({ at: [0, o.y ?? 60, 0], heading: 0, air: true, speed: o.speed ?? 0 }, world); d.freeze = 0;
  for (const [until, s] of moves) for (let i = 0; i < 5000 && (typeof until === 'number' ? i < until / STEP : !until(d)); i++) {
    d.step(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: hoverThrottle(d.spec), ...s }, world); log.push(...t.update(STEP, d));
  }
  return { log, d, names: log.flatMap((e) => (e.t === 'trick' ? [e.id] : [])) };
}
const spun = (axis: 'x' | 'y' | 'z', deg: number) => { let n = 0; return (d: Drone) => (n += Math.abs(d.omega[axis]) * STEP * 57.3) > deg; };
const calm: Move = [0.5, {}];

describe('each trick gets its own name', () => {
  const cases: [string, TrickId[], Move[], Parameters<typeof fly>[1]?][] = [
    ['roll right', ['roll'], [calm, [spun('z', 335), { roll: 1, throttle: 0.05 }], calm]],
    ['roll left, gentle rates', ['roll'], [calm, [spun('z', 340), { roll: -1, throttle: 0.05 }], calm], { rates: 'gentle' }],
    ['double roll', ['roll2'], [calm, [spun('z', 695), { roll: 1, throttle: 0.05 }], calm]],
    ['triple roll', ['roll3'], [calm, [spun('z', 1055), { roll: 1, throttle: 0.05 }], calm]],
    ['back flip', ['flipb'], [calm, [0.4, { throttle: 0.9 }], [spun('x', 335), { pitch: -1, throttle: 0.05 }], calm]],
    ['front flip', ['flipf'], [calm, [0.4, { throttle: 0.9 }], [spun('x', 335), { pitch: 1, throttle: 0.05 }], calm]],
    ['back flip while moving forward', ['flipb'], [calm, [spun('x', 335), { pitch: -1, throttle: 0.05 }], calm], { speed: 9 }],
    ['double back flip', ['flipb2'], [calm, [spun('x', 695), { pitch: -1, throttle: 0.05 }], calm]],
    ['double front flip', ['flipf2'], [calm, [spun('x', 695), { pitch: 1, throttle: 0.05 }], calm]],
    ['spin', ['spin'], [calm, [spun('y', 350), { yaw: 1 }], calm]],
    ['double spin', ['spin2'], [calm, [spun('y', 710), { yaw: -1 }], calm]],
    ['spin in self-level mode', ['spin'], [calm, [spun('y', 350), { yaw: 1 }], calm], { mode: 'angle', rates: 'gentle' }],
    ['hang and roll back', ['hang'], [calm, [spun('z', 170), { roll: 1, throttle: 0.1 }], [0.9, { throttle: 0.05 }], [spun('z', 165), { roll: -1, throttle: 0.1 }], calm]],
    ['half loop', ['halfloop'], [[spun('x', 172), { pitch: -0.4, throttle: 0.95 }], [spun('z', 168), { roll: 1, throttle: 0.15 }], calm], { speed: 18 }],
    ['two rolls with a stop between', ['roll', 'roll'], [calm, [spun('z', 335), { roll: 1, throttle: 0.05 }], calm, [spun('z', 335), { roll: 1, throttle: 0.05 }], calm]],
  ];
  it.each(cases)('%s', (_n, want, moves, o) => expect(fly(moves, o).names).toEqual(want));
});

describe('the demo pilot', () => {
  const watch = (id: string) => {
    const d = new Drone(), lesson = LESSONS.find((l) => l.id === id)!, r = new LessonRunner(lesson, d), p = new DemoPilot(), t = new TrickFinder(), names: TrickId[] = [];
    while (!r.done && r.time < 200) { const s = p.fly(r, STEP); if (p.wantArm === true && !d.armed) d.arm(s.throttle); if (p.wantArm === false) d.disarm(); d.step(STEP, s, r.world); r.update(STEP, s); names.push(...t.update(STEP, d)); }
    // The lesson may end before the drone is calm again.
    for (let i = 0; i < 1 / STEP; i++) { d.step(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: hoverThrottle(d.spec) }, r.world); names.push(...t.update(STEP, d)); }
    return names;
  };
  it.each([['roll', ['roll', 'roll']], ['flip', ['flipf', 'flipb']], ['splits', ['splits']], ['powerloop', ['powerloop']]])('lesson %s is named the same', (id, want) => expect(watch(id).sort()).toEqual([...want].sort()));
  it.each(['turns', 'eight', 'spiral', 'acrohover', 'acroforward', 'acroturns', 'gates', 'recovery', 'punch', 'gaps', 'racelap', 'wind'])('lesson %s has no tricks in it', (id) => expect(watch(id)).toEqual([]));
});

describe('no false tricks', () => {
  it('steep turns, half rolls and turning to look round', () => {
    expect(fly([calm, [spun('z', 65), { roll: 1 }], [3, { pitch: -0.6, throttle: 0.7 }], [spun('z', 65), { roll: -1 }], calm], { speed: 12 }).names).toEqual([]);
    expect(fly([calm, [spun('z', 160), { roll: 1 }], [spun('z', 160), { roll: -1 }], calm]).names).toEqual([]);
    expect(fly([calm, [4, { yaw: 0.6 }], calm], { mode: 'angle', rates: 'gentle' }).names).toEqual([]);
  });
  it('a crash in the middle, or a tumble on the ground', () => {
    const { log, d } = fly([calm, [3, { roll: 1, throttle: 0 }]], { y: 5 }); expect(d.crashed).toBe(true); expect(log.filter((e) => e.t === 'trick')).toEqual([]);
  });
  it('being put back in the air upside down', () => {
    const d = new Drone(), t = new TrickCounter(); d.mode = 'acro'; d.spawn({ at: [0, 40, 0], heading: 0, air: true, roll: 180 }, world); d.freeze = 0; const all: TrickEvent[] = [];
    for (let i = 0; i < 1.5 / STEP; i++) { d.step(STEP, { roll: i * STEP < 0.45 ? 1 : 0, pitch: 0, yaw: 0, throttle: 0.2 }, world); all.push(...t.update(STEP, d)); }
    expect(all).toEqual([]);
  });
  it('random sticks in self-level mode never make a trick that goes upside down', () => {
    const d = new Drone(), t = new TrickFinder(); d.spawn({ at: [0, 60, 0], heading: 0, air: true }, world); d.freeze = 0; const s: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, names: TrickId[] = [];
    for (let i = 0; i < 60 / STEP; i++) { if (i % 200 === 0) { const r = (k: number) => Math.sin(i * k) * 1; s.roll = r(1.7); s.pitch = r(2.9); s.yaw = r(0.7); } s.throttle = holdThrottle(d); d.step(STEP, s, world); names.push(...t.update(STEP, d)); }
    expect(names.filter((n) => !n.startsWith('spin'))).toEqual([]);
  });
});

describe('scores', () => {
  const roll = (): Move => [spun('z', 335), { roll: 1, throttle: 0.1 }];
  it('adds the points and multiplies by the number of different tricks', () => { expect(comboScore(['roll'])).toBe(100); expect(comboScore(['roll', 'roll'])).toBe(200); expect(comboScore(['roll', 'flipb'])).toBe(400); expect(comboScore(['roll', 'flipb', 'powerloop'])).toBe(1350); });
  it('tricks within three seconds join, later ones do not', () => {
    const banks = (l: TrickEvent[]) => l.flatMap((e) => (e.t === 'bank' ? [e.score] : []));
    expect(banks(fly([calm, roll(), [1, {}], [spun('x', 335), { pitch: -1, throttle: 0.1 }], [3.5, {}]], { y: 90 }).log)).toEqual([400]);
    expect(banks(fly([calm, roll(), [3.4, {}], roll(), [3.4, {}]], { y: 90 }).log)).toEqual([100, 100]);
  });
  it('a crash before the three seconds are over loses the score', () => { const { log } = fly([calm, roll(), [0.4, {}], [3, { throttle: 0 }]], { y: 14 }); expect(log.map((e) => e.t)).toEqual(['trick', 'lost']); });
  it('every trick can be looked up, and its lesson exists', () => { expect(new Set(TRICKS.map((t) => t.id)).size).toBe(TRICKS.length); for (const t of TRICKS) if (t.lesson) expect(LESSONS.some((l) => l.id === t.lesson), t.id).toBe(true); });
});
