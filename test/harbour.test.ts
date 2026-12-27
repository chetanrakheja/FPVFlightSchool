import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ACTIVITIES } from '../src/lessons/activities';
import type { Drop } from '../src/lessons/jobs';
import { LessonRunner } from '../src/lessons/runner';
import { HALF, settle } from '../src/lessons/stack';
import { builtIn, bareWorld, problems } from '../src/race/course';
import { Drone, holdThrottle, STEP } from '../src/sim/drone';
import { markedTops } from '../src/sim/harbour';
import { Load } from '../src/sim/load';
import { getMap } from '../src/sim/maps';
import { HARBOUR } from '../src/sim/sites';
import { World } from '../src/sim/world';
import { flyLesson } from './helpers';

const map = getMap('harbour'), idle = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, by = (id: string) => ACTIVITIES.find((l) => l.id === id)!;
const p = new Vector3(), hits = (w: World, x: number, y: number, z: number, r = 0.3) => { let n = 0; w.collide(p.set(x, y, z), r, () => { n++; }); return n > 0; };

describe('the harbour', () => {
  const w = new World(map);
  it.each([['the open sea', -100, -90, -2.5], ['the pier', -60, -50, 0], ['the quay', -30, -10, 0]] as const)('%s holds a drone that comes down on it', (_, x, z, y) => {
    const d = new Drone(); d.spawn({ at: [x, y + 0.4, z], heading: 0, air: true }, w); d.freeze = 0; for (let i = 0; i < 700; i++) d.step(STEP, idle, w);
    expect(d.onGround).toBe(true); expect(d.crashed).toBe(false); expect(d.pos.y).toBeCloseTo(y + 0.05, 2);
  });
  it('the wall of the quay stops a drone that comes in low from the sea', () => {
    const d = new Drone(); d.spawn({ at: [-14, -1.5, -30], heading: 180, air: true, speed: 9 }, w); d.freeze = 0;
    for (let i = 0; i < 700; i++) { d.step(STEP, { ...idle, throttle: holdThrottle(d) }, w); expect(d.pos.z).toBeLessThan(HARBOUR.quay); }
    expect(d.crashed).toBe(true);
  });
  it('you can fly under each boom, through each crane and down every lane', () => {
    for (const c of HARBOUR.cranes) {
      for (let z = -5; z >= -24; z -= 0.4) for (const x of [-4, 0, 4]) for (const y of [1.5, 5, 9]) expect(hits(w, c + x, y, z, 0.4), `${c + x},${y},${z}`).toBe(false);
      for (let x = -8; x <= 8; x += 0.4) expect(hits(w, c + x, 18.5, -43, 0.8)).toBe(false);
      expect(hits(w, c + 1.6, HARBOUR.boom + 0.7, -40)).toBe(true);
    }
    for (let i = 1; i < HARBOUR.rows.length; i++) { const x = (HARBOUR.rows[i - 1] + HARBOUR.rows[i]) / 2; for (let z = -4; z < 41; z += 0.4) for (const y of [1, 3, 6]) expect(hits(w, x, y, z, 1.4), `${x},${y},${z}`).toBe(false); }
  });
  it('the marks lie on real roofs, with open sky above them', () => { for (const [x, y, z] of markedTops) { expect(hits(w, x, y + 0.05, z, 0.1)).toBe(true); for (let up = 0.6; up < 9; up += 0.5) expect(hits(w, x, y + up, z)).toBe(false); } });
  it('no gate of the circuit touches anything', () => expect(problems(bareWorld('harbour'), builtIn('harbour')!.gates)).toEqual([]));
});

describe('the crate tower', () => {
  /** Start at a crate for the tower, with the ones below it already placed at these distances east of the middle. */
  const [tx, , tz] = HARBOUR.tower, lesson = by('tower');
  const begin = (...below: number[]) => {
    const d = new Drone(), r = new LessonRunner(lesson, d);
    below.forEach((x, i) => { const l = new Load({ what: 'block', name: 'crate', grams: 160, size: 0.3 }); l.place(tx + x, i * 0.6, tz); r.placed.push(l); });
    settle(r); r.index = below.length * 2 + 1; const s = lesson.steps[r.index - 1]; if (s.kind !== 'pickup') throw new Error('not a pick-up');
    r.carrying = s.cargo; (r as unknown as { enter(): void }).enter(); return { d, r };
  };
  /** Let the crate go this far east of the middle, a little above whatever is there. */
  const letGo = (r: LessonRunner, d: Drone, x: number, top: number, up = 0.2) => {
    d.freeze = 0; d.pos.set(tx + x, top + up + 0.3 + Load.LINE, tz); d.vel.set(0, 0, 0); r.load!.hang(d); r.release();
    const step = r.index, tries = r.retries; for (let i = 0; i < 4 / STEP && r.index === step && r.retries === tries && !r.done; i++) { const s = { ...idle, throttle: holdThrottle(d) }; d.step(STEP, s, r.world); r.update(STEP, s); }
  };
  const stand = (r: LessonRunner, d: Drone, x: number, top: number, up?: number) => { letGo(r, d, x, top, up); return r.placed.at(-1)!.pos; };

  it('the first crate goes in the ring, and becomes something solid', () => {
    const { d, r } = begin(); const at = stand(r, d, 0.4, 0); expect(r.retries).toBe(0); expect(at.x - tx).toBeCloseTo(0.4, 1); expect(hits(r.world, tx + 0.4, 0.3, tz, 0.1)).toBe(true); expect(hits(r.world, tx + 0.4 + HALF + 0.3, 0.3, tz, 0.1)).toBe(false);
  });
  it('a crooked crate stays, and the ring moves to where it really stands', () => {
    const { d, r } = begin(0.3); expect((r.job as Drop).s.at[0]).toBeCloseTo(tx + 0.3); const at = stand(r, d, 0.85, 0.6);
    expect(r.retries).toBe(0); expect(r.placed.length).toBe(2); expect(at.y).toBeCloseTo(0.9, 2); expect(at.x - tx).toBeCloseTo(0.85, 1);
  });
  it.each([0.95, -1.2])('a crate let go %f m off slides down, but the tower stands and the crate comes back', (x) => {
    const { d, r } = begin(0, 0.1); letGo(r, d, x, 1.2);
    expect(r.retries).toBe(1); expect(r.notice).toMatch(/still stands/); expect(r.placed.length).toBe(2); expect(r.load!.held).toBe(true); expect(hits(r.world, tx + 0.1, 0.9, tz, 0.1)).toBe(true);
    const at = stand(r, d, 0.1, 1.2); expect(r.placed.length).toBe(3); expect(at.y).toBeCloseTo(1.5, 2);
  });
  it('a crate dropped from high up does not count', () => { const { d, r } = begin(0); letGo(r, d, 0, 0.6, 3); expect(r.notice).toMatch(/too hard/); expect(r.placed.length).toBe(1); expect(r.load!.held).toBe(true); });
  it('a crash keeps the tower and gives the crate back', () => { const { d, r } = begin(0, 0); d.freeze = 0; d.crashed = true; for (let i = 0; i < 2 / STEP && d.crashed; i++) r.update(STEP, idle); expect(r.crashes).toBe(1); expect(r.placed.length).toBe(2); expect(r.load!.held).toBe(true); expect(hits(r.world, tx, 0.9, tz, 0.1)).toBe(true); });
  it('the drone cannot fly through the tower', () => { const { d, r } = begin(0, 0, 0); d.spawn({ at: [tx - 4, 1, tz], heading: 90, air: true, speed: 8 }, r.world); d.freeze = 0; d.load = null; for (let i = 0; i < 400; i++) d.step(STEP, { ...idle, throttle: holdThrottle(d) }, r.world); expect(d.crashed).toBe(true); expect(d.pos.x).toBeLessThan(tx - HALF); });
  it('five crates make one tower, each over the one below', () => {
    const { run } = flyLesson(lesson); expect(run.placed.length).toBe(5);
    run.placed.forEach((l, i) => { expect(l.pos.y).toBeCloseTo(0.3 + 0.6 * i, 2); if (i) expect(Math.hypot(l.pos.x - run.placed[i - 1].pos.x, l.pos.z - run.placed[i - 1].pos.z)).toBeLessThan(HALF); });
  });
});

it.each(['crane', 'hull', 'containers', 'tower'])('%s repeats the same flight', (id) => {
  const a = flyLesson(by(id)), b = flyLesson(by(id)); if (process.env.MEASURE) console.log(id, a.run.time.toFixed(1), '/', a.run.lesson.par);
  expect(a.log).toEqual(b.log); expect(a.drone.pos.toArray()).toEqual(b.drone.pos.toArray());
});
