import { describe, expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { bareMap, builtIn, builtIns, cleanCourse, courseId, courseMap, courseStart, problems, stand, bareWorld, type Course } from '../src/race/course';
import { FreeFlight, type FreeEvent } from '../src/race/free';
import { Drone, STEP } from '../src/sim/drone';
import { getMap, MAP_IDS, RACE_CIRCUIT } from '../src/sim/maps';
import type { Gate } from '../src/sim/world';

const gate = (x: number, y: number, z: number, heading: number, o: Partial<Gate> = {}): Gate => ({ at: [x, y, z], heading, w: 3.2, h: 3, ...o });
export const square: Gate[] = [gate(0, 1.6, -20, 0), gate(12, 2, -34, 90), gate(24, 1.6, -22, 180), gate(12, 1.6, -8, 270)];
const own = (gates = square, name = 'Mine'): Course => cleanCourse({ map: 'field', name, gates })!;
/** The demo pilot flies laps. */
export function laps(c: Course, n = 1, pace = 5, max = 200) {
  const d = new Drone(), log: FreeEvent[] = [], m = courseMap(c), f = new FreeFlight(m, c, d, (e) => log.push(e)), p = new LapPilot(m, d, pace); let done = 0;
  while (d.time < max && !d.crashed) { f.tick(p.fly(f.laps!.gate)); done = log.filter((e) => e.t === 'lap').length; if (done === n) break; }
  return { f, d, log, times: log.flatMap((e) => (e.t === 'lap' ? [e.time] : [])) };
}

describe('courses', () => {
  it('the race track keeps the name its laps were saved under', () => { const c = builtIn('race')!; expect(c.id).toBe('race'); expect(c.gates).toBe(RACE_CIRCUIT); expect(courseMap(c)).toBe(getMap('race')); });
  it('every map with a circuit has a course, and its drone exists', () => { expect(builtIns().map((c) => c.id)).toEqual(MAP_IDS.filter((id) => getMap(id).circuit)); expect(builtIn('field')).toBeNull(); expect(builtIn('house')?.drone).toBe('whoop'); });
  it('the same gates make the same id, and moving one makes a new id', () => {
    const a = own(), b = own(square.map((g) => ({ ...g, at: [...g.at] })), 'Other name'), c = own([...square.slice(0, 3), gate(12.5, 1.6, -8, 270)]);
    expect(b.id).toBe(a.id); expect(c.id).not.toBe(a.id); expect(courseId('farm', square)).not.toBe(courseId('field', square)); expect(a.id).toMatch(/^c-[a-z0-9]+$/);
  });
  it('another course on the race map does not keep the gates or marks of the track', () => {
    const c = cleanCourse({ map: 'race', name: 'x', gates: square })!, m = courseMap(c); expect(m.circuit).toEqual(square); expect(bareMap('race').props.length).toBeLessThan(getMap('race').props.length); expect(getMap('race').circuit).toBe(RACE_CIRCUIT);
  });
  it('starts on open ground in front of gate 1, facing it', () => { const s = courseStart(own()); expect(s.heading).toBe(0); expect(s.at[2]).toBeGreaterThan(-20); expect(Math.abs(s.at[0])).toBeLessThan(0.01); });
});

describe('laps', () => {
  it('counts from gate 1 to gate 1, again and again', () => {
    const { times, log, f } = laps(own(), 2); expect(times.length).toBe(2); expect(times[1]).toBeGreaterThan(8); expect(times[1]).toBeLessThan(40);
    expect(log.slice(0, 6).map((e) => e.t)).toEqual(['start', 'gate', 'gate', 'gate', 'lap', 'start']); expect(f.laps!.last).toBe(times[1]);
  });
  it.each(builtIns().map((c) => [c.id, c] as const))('the demo pilot can fly a lap of %s', (id, c) => { const { times, d } = laps(c, 1, id === 'house' ? 2 : 5); expect(d.crashed).toBe(false); expect(times.length).toBe(1); });
  it('a restart stops the clock', () => { const { f } = laps(own(), 1); f.reset(); expect(f.laps!.start).toBeNull(); expect(f.laps!.gate).toBe(0); });
  it('flying far away or crashing goes back to the start', () => {
    const d = new Drone(), log: FreeEvent[] = [], f = new FreeFlight(getMap('field'), null, d, (e) => log.push(e)), none = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
    d.pos.set(400, 20, 0); d.onGround = false; f.tick(none); expect(log).toEqual([{ t: 'far' }]); expect(d.pos.x).toBe(0);
    d.pos.set(0, 30, -30); d.onGround = false; for (let i = 0; i < 8 / STEP; i++) f.tick(none); expect(log.map((e) => e.t)).toEqual(['far', 'crash']); expect(d.crashed).toBe(false);
  });
});

describe('checking gates', () => {
  const w = bareWorld('field'), kinds = (gates: Gate[]) => problems(w, gates).map((p) => p.kind);
  it('good gates have no problems', () => { expect(kinds(square)).toEqual([]); for (const c of builtIns()) if (c.id === 'race') expect(problems(bareWorld('race'), c.gates)).toEqual([]); });
  it('finds a gate in a wall, one in the ground, and two too close', () => {
    expect(kinds([gate(0, 3, 62, 0), square[0]])).toEqual(['solid']); expect(kinds([gate(0, 0.6, -20, 0), square[1]])).toEqual(['ground']); expect(kinds([square[0], gate(1, 1.6, -22, 0)])).toEqual(['close']);
  });
  it('posts only where there is room for them', () => { expect(stand(w, gate(0, 6, -20, 0)).ghost).toBeUndefined(); expect(stand(w, gate(0, 12, 62, 0)).ghost).toBe(true); expect(stand(w, gate(0, 6, -20, 0, { ghost: true })).ghost).toBeUndefined(); });
});
