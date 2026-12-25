import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { actualRate, RATE_PRESETS, stickForRate } from '../src/sim/rates';
import { Drone, DRONES, holdThrottle, hoverThrottle, liftThrottle, STEP, type Sticks } from '../src/sim/drone';
import { World, type Gate, type MapDef, type Prop } from '../src/sim/world';
import { getMap, MAP_IDS } from '../src/sim/maps';
import { GateWatch, LessonRunner } from '../src/lessons/runner';
import { DemoPilot } from '../src/sim/pilot';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS as BASIC } from '../src/lessons/curriculum';

const LESSONS = [...BASIC, ...ACTIVITIES];

const S = (o: Partial<Sticks> = {}): Sticks => ({ roll: 0, pitch: 0, yaw: 0, throttle: 0, ...o });
const flat = (props: Prop[] = []): MapDef => ({ id: 't', name: '', blurb: '', size: 100, ground: 'grass', props, start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 0, 0], heightAt: () => 0 });
const run = (d: Drone, w: World, s: Sticks, sec: number) => { for (let i = 0; i < sec / STEP; i++) d.step(STEP, s, w); };
const airborne = (w: World, mode: Drone['mode'] = 'acro', y = 20) => { const d = new Drone(); d.mode = mode; d.spawn({ at: [0, y, 0], heading: 0, air: true }, w); d.freeze = 0; return d; };

describe('Betaflight actual rates', () => {
  const r = RATE_PRESETS.betaflight.rates.roll;
  it.each([[0.25, 55], [0.5, 185], [0.75, 390], [1, 670]])('stick %f gives %f deg/s', (x, want) => expect(actualRate(x, r)).toBeCloseTo(want, 5));
  it('is odd and invertible', () => {
    expect(actualRate(-0.6, r)).toBeCloseTo(-actualRate(0.6, r));
    for (const x of [-0.9, -0.2, 0.1, 0.8]) expect(stickForRate(actualRate(x, RATE_PRESETS.freestyle.rates.yaw), RATE_PRESETS.freestyle.rates.yaw)).toBeCloseTo(x, 3);
  });
});

describe('stick directions (acro)', () => {
  const w = new World(flat());
  it('pitch forward dips the nose and moves north', () => { const d = airborne(w); run(d, w, S({ pitch: 0.5, throttle: 0.4 }), 0.25); expect(d.forward.y).toBeLessThan(-0.2); run(d, w, S({ throttle: 0.4 }), 1); expect(d.pos.z).toBeLessThan(-0.5); });
  it('roll right moves east', () => { const d = airborne(w); run(d, w, S({ roll: 0.5, throttle: 0.4 }), 0.25); run(d, w, S({ throttle: 0.4 }), 1); expect(d.pos.x).toBeGreaterThan(0.5); });
  it('yaw right increases the compass heading', () => { const d = airborne(w); run(d, w, S({ yaw: 0.5, throttle: 0.35 }), 0.5); expect(d.heading).toBeGreaterThan(20); expect(d.heading).toBeLessThan(170); });
});

describe('flight modes', () => {
  const w = new World(flat());
  it('acro keeps its angle when the stick is released; angle mode levels', () => {
    const a = airborne(w), b = airborne(w, 'angle');
    for (const d of [a, b]) { run(d, w, S({ roll: 0.6, throttle: 0.4 }), 0.3); run(d, w, S({ throttle: 0.4 }), 1); }
    expect(a.up.y).toBeLessThan(0.95); expect(b.up.y).toBeGreaterThan(0.999);
  });
  it('angle mode stops at 45 degrees', () => { const d = airborne(w, 'angle', 60); run(d, w, S({ roll: 1, throttle: 0.5 }), 1.5); expect(Math.acos(d.up.y) * 57.3).toBeCloseTo(45, 0); });
  it.each(Object.values(DRONES).map((s) => [s.id, s] as const))('%s hovers at its hover throttle', (_i, spec) => {
    const d = airborne(w); d.spec = spec; d.power = hoverThrottle(spec); run(d, w, S({ throttle: hoverThrottle(spec) }), 2);
    expect(Math.abs(d.vel.y)).toBeLessThan(0.1);
  });
  it('a centred, sprung throttle stops a climb in self-level mode', () => {
    const d = airborne(w, 'angle'); d.vel.y = 4; for (let i = 0; i < 3 / STEP; i++) d.step(STEP, S({ throttle: holdThrottle(d) }), w);
    expect(Math.abs(d.vel.y)).toBeLessThan(0.1); expect(d.pos.y).toBeLessThan(24);
  });
  it('top speed is believable for a 5-inch trainer', () => { const d = airborne(w, 'acro', 400); run(d, w, S({ pitch: 0.75 }), 0.4); run(d, w, S({ throttle: 1 }), 5); expect(d.speed).toBeGreaterThan(20); expect(d.speed).toBeLessThan(55); });
});

describe('arming and crashing', () => {
  const w = new World(flat([{ t: 'box', p: [0, 5, -10], s: [10, 10, 1], m: 'brick' }]));
  it('refuses to arm with throttle up', () => { const d = new Drone(); d.spawn({ at: [0, 0, 0], heading: 0 }, w); expect(d.arm(0.5)).toMatch(/Throttle/); expect(d.armed).toBe(false); expect(d.arm(0)).toBeNull(); });
  it('does not lift off when disarmed', () => { const d = new Drone(); d.spawn({ at: [0, 0, 0], heading: 0 }, w); run(d, w, S({ throttle: 1 }), 1); expect(d.pos.y).toBeLessThan(0.1); });
  it('falling from 10 m is a crash, a slow landing is not', () => {
    const a = airborne(w, 'angle', 10); run(a, w, S(), 3); expect(a.crashed).toBe(true);
    const b = airborne(w, 'angle', 1); run(b, w, S({ throttle: hoverThrottle(b.spec) * 0.95 }), 4); expect(b.onGround).toBe(true); expect(b.crashed).toBe(false);
  });
  it('cannot pass through a wall at 40 m/s', () => { const d = airborne(w, 'acro', 5); d.vel.set(0, 0, -40); run(d, w, S({ throttle: 0.4 }), 1); expect(d.crashed).toBe(true); expect(d.pos.z).toBeGreaterThan(-9.6); });
  it('rotated boxes collide where they are drawn', () => {
    // A 10 m wall turned to heading 45: its long side runs from north-west to south-east.
    const t = new World(flat([{ t: 'box', p: [0, 1, 0], s: [10, 2, 0.4], yaw: 45, m: 'brick' }]));
    const hits = (x: number, z: number) => { let n = 0; t.collide(new Vector3(x, 1, z), 0.1, () => n++); return n; };
    expect(hits(3, 3)).toBe(1); expect(hits(3, -3)).toBe(0);
  });
});

describe('gates and maps', () => {
  const g: Gate = { at: [0, 2, -10], heading: 0, w: 3, h: 3 };
  const cross = (x: number, y: number, from: number, to: number) => { const gw = new GateWatch(), d = new Drone(); d.pos.set(x, y, from); gw.update(g, d); d.pos.z = to; return gw.update(g, d); };
  it('counts only the right opening and direction', () => { expect(cross(0, 2, -9, -11)).toBe('pass'); expect(cross(0, 2, -11, -9)).toBe('back'); expect(cross(2.2, 2, -11, -9)).toBeNull(); expect(cross(2.2, 2, -9, -11)).toBe('miss'); expect(cross(0, 5, -9, -11)).toBe('miss'); });
  it.each(MAP_IDS)('%s: nothing solid at the start or inside a gate', (id) => {
    const m = getMap(id), w = new World(m); let n = 0;
    w.collide(new Vector3(0, m.heightAt(0, 0) + 0.3, 0), 0.3, () => n++);
    for (const c of m.circuit ?? []) w.collide(new Vector3(...c.at), 0.5, () => n++);
    expect(n).toBe(0);
  });
  it('lesson targets are reachable: no box, gate or start is inside an object', () => {
    for (const l of LESSONS) {
      const r = new LessonRunner(l, new Drone());
      for (const s of l.steps) {
        const pts = [...(s.kind === 'gates' ? s.gates.map((x) => x.at) : []), ...(s.kind === 'hover' ? [s.at] : []), ...(s.kind === 'collect' ? s.items : []), ...(s.kind === 'pickup' || s.kind === 'drop' ? [[s.at[0], s.at[1] + 0.4, s.at[2]] as [number, number, number]] : []), ...(s.start?.air ? [s.start.at] : [])];
        for (const p of pts) r.world.collide(new Vector3(...p), 0.3, () => { throw new Error(`${l.id}: blocked at ${p}`); });
      }
    }
  });
});

describe('lesson rules', () => {
  const by = (id: string) => LESSONS.find((l) => l.id === id)!;
  it('doing nothing never finishes a lesson', () => {
    for (const l of LESSONS) { const d = new Drone(), r = new LessonRunner(l, d); for (let i = 0; i < 20 / STEP; i++) { d.step(STEP, S(), r.world); r.update(STEP, S()); } expect(r.done, l.id).toBe(false); }
  });
  it('a red zone restarts the step', () => { const d = new Drone(), r = new LessonRunner(by('airspace'), d); d.spawn({ at: [0, 5, -34], heading: 0, air: true }, r.world); d.freeze = 0; r.update(STEP, S()); expect(r.retries).toBe(1); expect(r.notice).toMatch(/Red zone/); });
  it('a crash is counted once and respawns', () => { const d = new Drone(), r = new LessonRunner(by('acrohover'), d); for (let i = 0; i < 6 / STEP; i++) { d.step(STEP, S(), r.world); r.update(STEP, S()); } expect(r.crashes).toBe(1); expect(d.crashed).toBe(false); });
  it('a wrong quiz answer does not move on', () => { const r = new LessonRunner(by('preflight'), new Drone()); r.answer(0); r.continueQuiz(); expect(r.index).toBe(0); r.answer(1); r.continueQuiz(); expect(r.index).toBe(1); });
  it('ids are unique', () => expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length));
  it('a crash starts a whole flight again, and a step lesson keeps its place', () => {
    const until = (id: string, crash: (r: LessonRunner) => boolean) => {
      const d = new Drone(), r = new LessonRunner(LESSONS.find((l) => l.id === id)!, d), p = new DemoPilot(); let hit = false;
      const go = (s: number) => { for (let i = 0; i < s / STEP; i++) { const st = p.fly(r, STEP); if (p.wantArm === true && !d.armed) d.arm(st.throttle); if (p.wantArm === false) d.disarm(); if (p.wantRelease) r.release(); d.step(STEP, st, r.world); r.update(STEP, st); if (!hit && crash(r)) { hit = true; d.crashed = true; d.armed = false; return; } if (r.done) return; } };
      go(200); expect(hit).toBe(true); const at = r.index; for (let i = 0; i < 1.7 / STEP; i++) { d.step(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, r.world); r.update(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }); }
      return { r, d, at, go };
    };
    const lap = until('racelap', (r) => r.gateIndex === 5); expect([lap.r.gateIndex, lap.r.crashes, lap.r.slips]).toEqual([0, 1, 0]); expect(lap.r.time).toBeLessThan(0.2); lap.go(200); expect(lap.r.done).toBe(true); expect(lap.r.stars).toBe(3);
    const box = until('pickup', (r) => r.index === 3 && r.stepTime > 1); expect(box.r.index).toBe(0); expect(box.r.carrying).toBeNull(); expect(box.d.load).toBeNull(); expect(box.d.onGround).toBe(true); box.go(200); expect(box.r.done).toBe(true); expect(box.r.placed.length).toBe(1);
    const coins = until('coins', (r) => r.job!.progress > 0.4); expect(coins.r.job!.progress).toBe(0);
    const slide = until('slide', (r) => r.index === 4); expect(slide.r.index).toBe(slide.at); expect(slide.r.slips).toBe(1);
  }, 30000);
  it('a short push on a sprung stick is a small climb, and letting go stops it', () => {
    const w = new World(flat()), d = new Drone(); d.mode = 'angle'; d.spawn({ at: [0, 0, 0], heading: 0 }, w); d.armed = true;
    const go = (y: number, s: number) => { for (let i = 0; i < s / STEP; i++) d.step(STEP, S({ throttle: d.onGround && y <= 0.05 ? 0 : liftThrottle(d, y) }), w); };
    go(0.5, 0.8); const at = d.pos.y; expect(at).toBeGreaterThan(0.4); go(0, 2); expect(d.pos.y - at).toBeLessThan(1); expect(Math.abs(d.vel.y)).toBeLessThan(0.1);
    go(1, 0.75); go(0, 2); expect(d.pos.y).toBeLessThan(8); const top = d.pos.y; go(-0.7, 2); expect(top - d.pos.y).toBeGreaterThan(2.5); go(-1, 6); expect(d.onGround).toBe(true); expect(d.crashed).toBe(false);
  });
});
