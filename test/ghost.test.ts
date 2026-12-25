import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { cleanCourse, courseMap } from '../src/race/course';
import { FreeFlight, type FreeEvent } from '../src/race/free';
import { dropGhosts, GHOST, ghostAt, ghostFrom, ghostText, loadGhost, MAX_GHOSTS, MAX_POINTS, Recorder, saveGhost, type Ghost } from '../src/race/ghost';
import { Drone } from '../src/sim/drone';

const course = cleanCourse({ map: 'field', name: 'x', gates: [[0, -20, 0], [12, -34, 90], [24, -22, 180], [12, -8, 270]].map(([x, z, heading]) => ({ at: [x, 2, z], heading, w: 3.2, h: 3 })) })!;
/** One lap, with every position written down, against a ghost or alone. */
function lap(ghost: Ghost | null, pace = 5) {
  const d = new Drone(), m = courseMap(course), log: FreeEvent[] = [], f = new FreeFlight(m, course, d, (e) => log.push(e)), p = new LapPilot(m, d, pace), path: [number, number[], number[]][] = []; f.ghost = ghost;
  while (!log.some((e) => e.t === 'lap') && d.time < 120) { f.tick(p.fly(f.laps!.gate)); if (f.laps!.start !== null) path.push([f.laps!.time(d.time), d.pos.toArray(), d.q.toArray()]); }
  return { log, path, ghost: log.flatMap((e) => (e.t === 'lap' ? [e.ghost] : []))[0], time: d.time, pos: d.pos.toArray() };
}
const first = lap(null);

describe('recording a lap', () => {
  it('plays back within a few centimetres and degrees', () => {
    const p = new Vector3(), q = new Quaternion(); let off = 0, tilt = 0;
    for (const [t, at, turn] of first.path.slice(0, -40)) { expect(ghostAt(first.ghost, t, p, q)).toBe(true); off = Math.max(off, p.distanceTo(new Vector3(...at))); tilt = Math.max(tilt, q.angleTo(new Quaternion(...turn))); }
    expect(off).toBeLessThan(0.06); expect(tilt * 57.3).toBeLessThan(4);
  });
  it('is small, and the same after saving', () => {
    const text = ghostText(first.ghost), again = ghostFrom(text)!; expect(text.length / first.ghost.time).toBeLessThan(300); expect(again.data).toEqual(first.ghost.data); expect(again.splits.length).toBe(4); expect(again.time).toBeCloseTo(first.ghost.time, 2);
  });
  it('is there only during the lap', () => { const p = new Vector3(), q = new Quaternion(); expect(ghostAt(first.ghost, -0.1, p, q)).toBe(false); expect(ghostAt(first.ghost, first.ghost.time + 0.1, p, q)).toBe(false); });
  it('a very long lap keeps its whole length and stays small', () => {
    const r = new Recorder(), d = new Drone(), p = new Vector3(), q = new Quaternion(); for (let t = 0; t < 500; t += 0.01) { d.pos.set(t / 2, 5, 0); r.add(t, d); }
    const g = r.finish(500, [500], 'trainer'); expect(g.data.length).toBeLessThanOrEqual(MAX_POINTS * 10); for (const t of [1, 170, 333, 498]) { ghostAt(g, t, p, q); expect(Math.abs(p.x - t / 2)).toBeLessThan(0.15); }
  });
});

describe('flying against a ghost', () => {
  it('changes nothing about the flight', () => { const b = lap(first.ghost); expect(b.pos).toEqual(first.pos); expect(b.time).toBe(first.time); });
  it('says how far ahead or behind at every gate', () => {
    const gaps = (l: FreeEvent[]) => l.flatMap((e) => (e.t === 'gate' || e.t === 'lap' ? [e.ahead] : []));
    expect(gaps(first.log)).toEqual([null, null, null, null]); for (const a of gaps(lap(first.ghost).log)) expect(a).toBeCloseTo(0, 6);
    const slow = gaps(lap(first.ghost, 3.5).log); expect(slow.length).toBe(4); expect(slow[3]).toBeLessThan(-1);
  });
});

describe('saving ghosts', () => {
  const g = first.ghost;
  function box(room: number) { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k), setItem: (k: string, v: string) => { let n = v.length; for (const [a, b] of m) if (a !== k) n += b.length; if (n > room) throw new DOMException('full', 'QuotaExceededError'); m.set(k, v); } }; }
  const ghosts = (b: ReturnType<typeof box>) => [...b.m.keys()].filter((k) => k.startsWith(GHOST)).map((k) => k.slice(GHOST.length));
  it('keeps a fixed number and drops the oldest', () => { const b = box(1e9); for (let i = 0; i < MAX_GHOSTS + 3; i++) expect(saveGhost(`c${i}`, g, b)).toBe(true); expect(ghosts(b).length).toBe(MAX_GHOSTS); expect(loadGhost('c0', b)).toBeNull(); expect(loadGhost(`c${MAX_GHOSTS + 2}`, b)).not.toBeNull(); });
  it('makes room when the browser is full, and gives up quietly when there is none', () => {
    const size = ghostText(g).length, b = box(size * 2.5); for (const id of ['a', 'b', 'c']) expect(saveGhost(id, g, b)).toBe(true); expect(ghosts(b).sort()).toEqual(['b', 'c']);
    const none = box(size / 2); expect(saveGhost('a', g, none)).toBe(false); expect(ghosts(none)).toEqual([]);
  });
  it('deletes only the ones asked for', () => { const b = box(1e9); for (const id of ['race', 'day-1', 'day-2']) saveGhost(id, g, b); dropGhosts((id) => id.startsWith('day-'), b); expect(ghosts(b)).toEqual(['race']); });
  it('ignores damaged data', () => { for (const t of [null, '', '{}', 'null', '[]', ghostText(g).replace('"v":1', '"v":2'), ghostText(g).slice(0, -40), '{"v":1,"time":5,"splits":[1],"step":0.05,"drone":"x","data":"%%%"}', '{"v":1,"time":-5,"splits":[],"step":0.05,"drone":"x","data":""}']) expect(ghostFrom(t)).toBeNull(); });
});
