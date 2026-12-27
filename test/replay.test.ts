import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { clipAt, FlightMemory, KEEP, lookout, moment, speedAt, startOf } from '../src/race/replay';
import { Drone, holdThrottle, liftThrottle, STEP, type FlightMode, type Sticks } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { Load } from '../src/sim/load';
import { World, type MapDef, type Prop } from '../src/sim/world';

const flat = (props: Prop[] = [], heightAt = (_x: number, _z: number) => 0): MapDef => ({ id: 't', name: '', blurb: '', size: 400, ground: 'grass', props, start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 0, 0], heightAt });
type Fly = (d: Drone, t: number) => Partial<Sticks>;
/** Fly these sticks until the drone crashes, as the game does: every physics step is remembered. */
function crash(fly: Fly, o: { mode?: FlightMode; y?: number; at?: [number, number]; props?: Prop[]; map?: MapDef; vel?: [number, number, number]; heading?: number } = {}) {
  const w = new World(o.map ?? flat(o.props)), d = new Drone(), m = new FlightMemory(); d.mode = o.mode ?? 'angle';
  d.spawn({ at: [o.at?.[0] ?? 0, o.y ?? 10, o.at?.[1] ?? 0], heading: o.heading ?? 0, air: true }, w); d.freeze = 0; if (o.vel) d.vel.set(...o.vel);
  let t = 0; const step = () => { const s = { roll: 0, pitch: 0, yaw: 0, throttle: holdThrottle(d), ...fly(d, t) }; d.step(STEP, s, w); m.add(d, s); t += STEP; };
  while (!d.crashed && t < 40) step(); expect(d.crashed, 'it did not crash').toBe(true);
  for (let i = 0; i < 400; i++) step();
  return { d, m, w, t, clip: m.clip()!, id: m.clip()!.reason.id, text: m.clip()!.reason.text };
}
const wall = (x: number, z: number, sx: number, sz: number): Prop => ({ t: 'box', p: [x, 10, z], s: [sx, 20, sz], m: 'brick' });
/** Turn over quickly, then hold it there. */
const over: Fly = (d) => ({ roll: d.up.y > -0.9 ? 1 : 0, throttle: d.up.y > -0.9 ? 0.05 : 0.6 });

describe('the reason for a crash', () => {
  it('came down too fast', () => { const r = crash((d) => ({ throttle: liftThrottle(d, -1) * (d.vel.y > -6 ? 0.75 : 1.15) }), { y: 15 }); expect(r.id).toBe('sink'); expect(r.text).toMatch(/^It came down too fast: \d\d km\/h when it touched the ground\.$/); });
  it('throttle at zero in the air', () => expect(crash(() => ({ throttle: 0 })).id).toBe('cut'));
  it('motors stopped in the air', () => expect(crash((d, t) => { if (t > 0.5) d.disarm(); return {}; }).id).toBe('off'));
  it('motors stopped at the last moment do not hide a fast descent', () => expect(crash((d) => { if (d.pos.y < 0.4) d.disarm(); return { throttle: 0.18 }; }, { vel: [0, -7, 0] }).id).toBe('sink'));
  it('upside down with power', () => expect(crash(over, { mode: 'acro', y: 15 }).id).toBe('flipped'));
  it('upside down without power', () => expect(crash((d) => ({ roll: d.up.y > -0.95 && d.pos.y > 3 ? 1 : 0, throttle: 0 }), { mode: 'acro', y: 4 }).id).toMatch(/upside|cut/));
  it('rolled and recovered, then dropped: the roll is not blamed', () => {
    const r = crash((_d, t) => (t < 0.9 ? { roll: 1, throttle: 0.05 } : { roll: 0, throttle: 0.2 }), { mode: 'horizon', y: 45 }); expect(['sink', 'cut']).toContain(r.id);
  });
  it('leaning too far in acro', () => expect(crash((d) => ({ pitch: d.up.y > 0.35 ? 0.7 : 0, throttle: 0.45 }), { mode: 'acro', y: 12 }).id).toBe('lean'));
  it('too fast near the ground', () => { const r = crash((d, t) => ({ pitch: 0.8, throttle: t < 2.5 ? holdThrottle(d) : liftThrottle(d, -0.5) }), { y: 3 }); expect(r.id).toBe('fast'); expect(r.text).toMatch(/\d\d km\/h/); });
  it('leaning when it touches', () => expect(crash((d) => ({ roll: d.up.y > 0.5 ? 0.8 : 0, throttle: 0.3 }), { mode: 'acro', y: 0.4 }).id).toBe('tilt'));
  it('forward into a wall', () => { const r = crash(() => ({ pitch: 0.6 }), { props: [wall(0, -20, 20, 1)] }); expect(r.id).toBe('front'); expect(r.text).toMatch(/in front of it at \d+ km\/h/); });
  it('backward into a wall', () => expect(crash(() => ({ pitch: -0.6 }), { props: [wall(0, 20, 20, 1)] }).id).toBe('back'));
  it('sideways into a wall, on the correct side, wherever the nose points', () => {
    expect(crash(() => ({ roll: 0.6 }), { props: [wall(20, 0, 1, 20)] }).text).toBe('It slid sideways into something on its right.');
    expect(crash(() => ({ roll: -0.6 }), { props: [wall(-20, 0, 1, 20)] }).text).toMatch(/on its left/);
    expect(crash(() => ({ roll: 0.6 }), { props: [wall(-20, 0, 1, 20)], heading: 180 }).text).toMatch(/on its right/);
  });
  it('clipped something while it flew past', () => { const r = crash(() => ({}), { vel: [3.4, 0, -12], at: [0, 0], props: [wall(1.5, -20, 1, 60)] }); expect(r.id).toBe('clip'); expect(r.text).toMatch(/right side/); });
  it('up into a roof', () => expect(crash(() => ({ throttle: 0.8 }), { y: 2, props: [{ t: 'box', p: [0, 12, 0], s: [20, 1, 20], m: 'roof' }] }).id).toBe('above'));
  it('down onto a roof is a hard landing, not something it flew into', () => { const r = crash(() => ({ throttle: 0.18 }), { y: 12, vel: [0, -5, 0], props: [{ t: 'box', p: [0, 2, 0], s: [20, 4, 20], m: 'roof' }] }); expect(r.id).toBe('sink'); expect(r.text).toMatch(/something below it/); });
  it('into rising ground', () => expect(crash(() => ({ pitch: 0.5 }), { y: 2, map: flat([], (_x, z) => Math.max(0, (-z - 15) * 0.8)) }).id).toBe('hill'));
  it('says so honestly when nothing is known', () => { const d = new Drone(), m = new FlightMemory(), w = new World(flat()); d.spawn({ at: [0, 5, 0], heading: 0, air: true }, w); d.freeze = 0; const s = { roll: 0, pitch: 0, yaw: 0, throttle: 0.4 }; for (let i = 0; i < 50; i++) { d.step(STEP, s, w); m.add(d, s); } d.crashed = true; m.add(d, s); expect(m.clip()!.reason).toEqual({ id: 'hit', text: 'The drone hit something.' }); });
});

describe('the flight memory', () => {
  it('keeps the last ten seconds, with the crash at the right moment', () => {
    const at = new Vector3(), seen: [number, Vector3, Quaternion][] = [];
    const r = crash((d, t) => { seen.push([t, d.pos.clone(), d.q.clone()]); if (d.crashed && !at.lengthSq()) at.copy(d.pos); return t < 14 ? { roll: 0.3 * Math.sin(t), yaw: 0.4 } : { throttle: 0 }; }), c = r.clip, m = moment();
    expect(c.length).toBeGreaterThan(KEEP - 0.1); expect(c.length).toBeLessThanOrEqual(KEEP); expect(c.length - c.hit).toBeCloseTo(0.5, 1);
    clipAt(c, c.hit, m); expect(m.pos.distanceTo(at)).toBeLessThan(0.1);
    const hit = seen.find(([, p]) => p.distanceTo(at) < 1e-9)![0];
    for (const back of [1, 3.33, 8]) { clipAt(c, c.hit - back, m); const [, p, q] = seen.reduce((x, y) => (Math.abs(y[0] - hit + back) < Math.abs(x[0] - hit + back) ? y : x)); expect(m.pos.distanceTo(p)).toBeLessThan(0.15); expect(m.q.angleTo(q)).toBeLessThan(0.05); }
    clipAt(c, c.hit - 6, m); expect(m.sticks.yaw).toBeCloseTo(0.4, 1); expect(m.armed).toBe(true);
    expect(speedAt(c, startOf(c))).toBe(1); expect(speedAt(c, c.hit - 0.1)).toBeLessThan(0.5);
  });
  it('forgets the crash when the drone is put back, and starts again', () => { const r = crash(() => ({ throttle: 0 })); r.d.spawn({ at: [0, 5, 0], heading: 0, air: true }, r.w); r.m.add(r.d, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }); expect(r.m.clip()).toBeNull(); });
  it('does not change the flight, and costs next to nothing', () => {
    const w = new World(flat()), fly = (memory: boolean) => { const d = new Drone(), m = new FlightMemory(); d.spawn({ at: [0, 30, 0], heading: 0, air: true }, w); d.freeze = 0; for (let i = 0; i < 5000; i++) { const s = { roll: Math.sin(i / 300) * 0.5, pitch: 0.1, yaw: 0.2, throttle: 0.43 }; d.step(STEP, s, w); if (memory) m.add(d, s); } return [...d.pos.toArray(), ...d.q.toArray()]; };
    expect(fly(true)).toEqual(fly(false));
  });
  it('watches from a free place that sees the crash, in the open and indoors', () => {
    for (const id of ['field', 'house', 'warehouse', 'bando', 'village'] as const) {
      const r = crash((_d, t) => (t > 5 ? { throttle: 0 } : { pitch: 0.5 }), { map: getMap(id), y: 1.5, vel: [0, 0, -4] }), eye = new Vector3(...lookout(r.clip, r.w)), m = moment(); clipAt(r.clip, r.clip.hit, m);
      expect(eye.y, id).toBeGreaterThan(r.w.heightAt(eye.x, eye.z)); r.w.collide(eye, 0.2, () => { throw new Error(`${id}: inside something`); });
      let clear = true; const p = new Vector3(), n = Math.ceil(eye.distanceTo(m.pos) / 0.1); for (let i = 1; i < n; i++) { p.lerpVectors(eye, m.pos, i / n); if (p.distanceTo(m.pos) > 0.6) r.w.collide(p, 0.02, () => { clear = false; }); } expect(clear, id).toBe(true);
    }
  });
});

it('remembers where the load was, so the replay does not tear it off its line', () => {
  const w = new World(flat()), d = new Drone(), m = new FlightMemory(), l = new Load({ what: 'crate', name: 'crate', grams: 200 }), out = moment(); d.spawn({ at: [0, 12, 0], heading: 0, air: true }, w); d.freeze = 0; d.load = l; l.hang(d);
  const step = (throttle: number) => { const s = { roll: 0, pitch: 0.4, yaw: 0, throttle }; d.step(STEP, s, w); m.add(d, s); }; for (let t = 0; t < 2; t += STEP) step(holdThrottle(d)); while (!d.crashed) step(0); for (let i = 0; i < 400; i++) step(0);
  const c = m.clip()!; clipAt(c, 1, out); expect(out.held).toBe(true); expect(out.pos.distanceTo(out.load)).toBeGreaterThan(0.8); expect(out.pos.distanceTo(out.load)).toBeLessThan(Load.LINE + 0.4); expect(out.load.y).toBeGreaterThan(5);
});
