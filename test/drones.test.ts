import { describe, expect, it } from 'vitest';
import { CROSS_TILT, taken, TiltReader, withTilt } from '../src/input/tilt';
import { padMap, radioMap, type PadLike } from '../src/input/mapping';
import { Wizard } from '../src/input/wizard';
import { ACTIVITIES } from '../src/lessons/activities';
import { HEAVY } from '../src/lessons/missions/heavy';
import { LessonRunner } from '../src/lessons/runner';
import { cleanCourse } from '../src/race/course';
import { Drone, DRONES, holdThrottle, liftThrottle, STEP, type Sticks } from '../src/sim/drone';
import { droneMode, RACERS } from '../src/sim/fleet';
import { inPicture } from '../src/sim/gimbal';
import { Load } from '../src/sim/load';
import { getMap } from '../src/sim/maps';
import { World } from '../src/sim/world';
import { flyLesson } from './helpers';

const world = new World(getMap('field')), S = (o: Partial<Sticks> = {}): Sticks => ({ roll: 0, pitch: 0, yaw: 0, throttle: 0, ...o });
const up = (id: string, y = 20) => { const d = new Drone(DRONES[id]); d.mode = 'angle'; d.spawn({ at: [0, y, 0], heading: 0, air: true }, world); d.freeze = 0; return d; };
const run = (d: Drone, sec: number, s: Partial<Sticks> = {}) => { for (let i = 0; i < sec / STEP; i++) d.step(STEP, S({ throttle: holdThrottle(d), ...s }), world); };

describe('camera drone', () => {
  it('stops and keeps its place when the sticks are let go, also in gusty wind', () => {
    const d = up('camera'); d.wind.set(4, 0, 2); d.gust = 1; run(d, 4, { pitch: 0.6, roll: 0.3 }); expect(d.speed).toBeGreaterThan(3); expect(d.speed).toBeLessThan(8);
    run(d, 5); const at = d.pos.clone(); run(d, 20); expect(d.pos.distanceTo(at)).toBeLessThan(0.8); expect(d.speed).toBeLessThan(0.4);
  });
  it('the middle of the throttle keeps the height, on every kind of controller', () => {
    const d = up('camera'); expect(holdThrottle(d)).toBe(0.5); expect(liftThrottle(d, 0)).toBe(0.5); expect(liftThrottle(d, 1)).toBe(1); expect(liftThrottle(d, -1)).toBe(0);
    run(d, 3, { throttle: 1 }); expect(d.vel.y).toBeCloseTo(3, 0); run(d, 3, { throttle: 0.5 }); const y = d.pos.y; run(d, 10, { throttle: 0.52 }); expect(Math.abs(d.pos.y - y)).toBeLessThan(0.1);
  });
  it('lifts off only above the middle, and lands softly with the throttle down', () => {
    const d = new Drone(DRONES.camera); d.mode = 'angle'; d.spawn({ at: [0, 0, 0], heading: 0 }, world); expect(d.arm(0)).toBeNull();
    run(d, 1, { throttle: 0.5 }); expect(d.onGround).toBe(true); run(d, 2, { throttle: 0.9 }); expect(d.pos.y).toBeGreaterThan(1.5); run(d, 8, { throttle: 0 }); expect(d.onGround).toBe(true); expect(d.crashed).toBe(false); expect(d.pos.y).toBeLessThan(0.1);
  });
  it('its camera tilts within its limits, by speed or to a place, and the picture stays level', () => {
    const d = up('camera'); run(d, 9, { tilt: -1 }); expect(d.camera).toBe(-90); run(d, 9, { tilt: 1 }); expect(d.camera).toBe(20); run(d, 9, { tiltTo: 0.5 }); expect(d.camera).toBeCloseTo(-35, 0);
    run(d, 9, { tiltTo: 90 / 110 }); const ahead = inPicture(d, [d.pos.x, d.pos.y, -50]); expect(ahead.x).toBeCloseTo(0, 1); expect(ahead.y).toBeCloseTo(0, 1);
    run(d, 1, { roll: 1, tiltTo: 90 / 110 }); expect(d.up.y).toBeLessThan(0.99); expect(inPicture(d, [d.pos.x, d.pos.y, -50]).y).toBeCloseTo(0, 1);
    const t = up('trainer'); run(t, 1, { tilt: 1 }); expect(t.camera).toBe(0);
  });
});

describe('heavy lifter', () => {
  it('needs longer to start and to stop than the trainer', () => {
    const test = (id: string) => { const d = up(id); let t = 0; while (d.speed < 3) { run(d, 0.02, { pitch: 0.5 }); t += 0.02; } const at = d.pos.clone(); run(d, 0.8, { pitch: -0.5 }); return { t, slide: d.pos.distanceTo(at), left: -d.vel.z }; };
    const a = test('trainer'), b = test('lifter'); expect(b.t).toBeGreaterThan(a.t * 1.5); expect(b.slide).toBeGreaterThan(a.slide * 1.3); expect(b.left).toBeGreaterThan(a.left);
  });
  it('its load hangs on a longer line and swings on after a stop', () => {
    const d = up('lifter'), l = (d.load = new Load({ what: 'tank', name: 'tank', grams: 3000, size: 0.45 }, d.spec)); l.hang(d); run(d, 3); expect(d.pos.y - l.pos.y).toBeCloseTo(2.4, 1); expect(l.share).toBeCloseTo(1 / 3, 1); expect(Math.abs(d.vel.y)).toBeLessThan(0.15);
    run(d, 2.5, { pitch: 0.6 }); run(d, 1.2, { pitch: -0.6 }); const swing = () => { let most = 0; for (let i = 0; i < 160; i++) { run(d, 0.02); most = Math.max(most, Math.hypot(l.pos.x - d.pos.x, l.pos.z - d.pos.z)); } return (Math.asin(Math.min(1, most / 2.4)) * 180) / Math.PI; };
    const first = swing(); run(d, 3); const later = swing(); expect(first).toBeGreaterThan(8); expect(later).toBeGreaterThan(1); expect(later).toBeLessThan(first); expect(d.crashed).toBe(false);
  });
  it('flies the heavy missions, and nothing small does', () => { expect(HEAVY.length).toBeGreaterThanOrEqual(3); for (const l of HEAVY) { expect(new LessonRunner(l, new Drone()).drone.spec.id).toBe('lifter'); expect(ACTIVITIES).toContain(l); } });
});

it('small loads fly exactly as before the heavy lifter came', () => {
  // Time and place at the end of the flight of the demo pilot, noted before the change.
  const was: Record<string, number[]> = {"pickup": [17.22600000000133, 9.011748276429893, 1.8888845116458541, -16.009230882325586], "medicine": [44.04800000000787, 98.00170957413027, 1.8692698535964327, -90.00153201772649], "relief": [65.95400000002769, -29.9244305398284, 3.7199570365647325, -72.00040182209939], "tower": [76.30000000000358, -14.114567825435179, 4.3312903562722385, -13.638702791716243]};
  for (const [id, want] of Object.entries(was)) { const { run: r, drone: d } = flyLesson(ACTIVITIES.find((l) => l.id === id)!); expect([r.time, ...d.pos.toArray()], id).toEqual(want); }
}, 60000);

describe('old saves and links', () => {
  const gates = [{ at: [0, 2, -10], heading: 0, w: 3, h: 3 }, { at: [0, 2, -30], heading: 0, w: 3, h: 3 }];
  it('a course keeps its racing drone, and never asks for a working drone', () => {
    for (const drone of ['trainer', 'whoop', 'racer']) expect(cleanCourse({ map: 'field', name: 'x', gates, drone })!.drone).toBe(drone);
    for (const drone of ['camera', 'lifter', 'constructor', 5]) expect(cleanCourse({ map: 'field', name: 'x', gates, drone })!.drone).toBeUndefined();
    expect(RACERS.map((d) => d.id)).toEqual(['trainer', 'whoop', 'racer']);
  });
  it('working drones always level themselves, the others keep the chosen mode', () => { expect(droneMode(DRONES.camera, 'acro')).toBe('angle'); expect(droneMode(DRONES.racer, 'acro')).toBe('acro'); });
});

describe('camera tilt on every device', () => {
  const pad = (axes: number[], buttons: number[] = [], mapping = ''): PadLike => ({ id: 'x', mapping, axes, buttons: buttons.map((value) => ({ value })) });
  it('a game controller saved before gets the direction pad, unless it is in use', () => {
    const p = pad([0, 0, 0, 0], Array(17).fill(0), 'standard'), { tilt: _, ...old } = padMap(2); expect(withTilt(p, old).tilt).toEqual(CROSS_TILT);
    const busy = { ...old, reset: { src: { k: 'b' as const, i: 13 }, off: -1, on: 1, momentary: true } }; expect(withTilt(p, busy).tilt).toBeUndefined(); expect(withTilt(p, radioMap()).tilt).toBeUndefined();
    for (const s of [{ k: 'b', i: 12 }, { k: 'b', i: 13 }] as const) expect(taken(old, s)).toBe(false);
  });
  it('a knob waits until it is moved, and a button steps through three places', () => {
    const r = new TiltReader(), dial = { kind: 'dial', src: { k: 'a', i: 0 }, down: 1, up: -1 } as const; expect(r.read(pad([0.4]), dial).tiltTo).toBeNull(); expect(r.read(pad([1]), dial).tiltTo).toBe(0); expect(r.read(pad([-1]), dial).tiltTo).toBe(1);
    const b = new TiltReader(), step = { kind: 'step', button: { src: { k: 'b', i: 0 }, off: -1, on: 1, momentary: true } } as const, press = () => { b.read(pad([], [0]), step); return b.read(pad([], [1]), step).tiltTo; }; const a = [press(), press(), press(), press()]; expect(new Set(a).size).toBe(3); expect(a[3]).toBe(a[0]);
  });
  /** The wizard up to the question about the camera, with the release switch on axis 5. */
  const asked = (axis: number, rest = 0) => {
    const a = [0, 0, -1, 0, -1, -1, rest, 0], w = new Wizard(), go = (sec: number) => { for (let i = 0; i < sec * 60; i++) w.update(pad(a), 1 / 60); }; w.next(pad(a));
    for (const i of [2, 3, 1, 0]) { const r = a[i]; a[i] = 1; go(0.6); a[i] = r; go(0.2); } for (const v of [-1, 1]) { for (const i of [0, 1, 2, 3]) a[i] = v; go(0.1); } Object.assign(a, [0, 0, -1, 0]); go(0.1); w.next(pad(a));
    w.skip(); w.skip(); w.skip(); expect(w.phase).toBe('release'); a[5] = 1; go(1.2); expect(w.phase).toBe('tilt'); a[5] = -1; go(1.2); expect(w.phase).toBe('tilt');
    for (let i = 0; i < 40; i++) { a[axis] = rest + ((1 - rest) * i) / 40; go(0.05); } a[axis] = 1; go(1.2); expect(w.phase).toBe('done'); return w.result();
  };
  it('the wizard learns a slowly turned knob, and never offers a switch that is taken', () => { expect(asked(6).tilt).toEqual({ kind: 'dial', src: { k: 'a', i: 6 }, down: 1, up: -1 }); expect(asked(6, -0.9).tilt).toEqual({ kind: 'dial', src: { k: 'a', i: 6 }, down: 1, up: -0.9 }); });
});
