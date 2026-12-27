import { Vector3 } from 'three';
import type { MapId } from '../sim/maps';
import { getMap } from '../sim/maps';
import { headingVec, seeded, type Gate, type World } from '../sim/world';
import { bareWorld, blocked, courseStart, problems, stand, type Course } from './course';

/** Places with room for a course. A fixed list: adding a map to the game must not change the courses of days already flown. */
const PLACES: [MapId, x: number, z: number, wide: number, deep: number, low: number, high: number][] = [
  ['field', 0, -28, 48, 42, 1.7, 7], ['race', 24, -26, 38, 32, 1.7, 6], ['bando', 0, -40, 40, 34, 2, 9], ['farm', 10, -48, 60, 34, 2, 8],
  ['village', 0, -80, 60, 40, 9, 16], ['energy', 58, -52, 46, 40, 5, 11], ['arena', 0, -36, 30, 27, 1.7, 9], ['valley', 8, -20, 40, 40, 4, 8], ['quake', 0, -72, 48, 46, 9, 15],
];
/** Maps that joined later, with the stricter rules below. */
const LATER: typeof PLACES = [...PLACES, ['stadium', 0, -28, 46, 42, 2, 10], ['fort', 12, -30, 48, 42, 11, 17], ['railway', 12, -40, 40, 50, 12, 18]];
const FIRST = ['Morning', 'Happy', 'Royal', 'Sunny', 'Purple', 'Lucky', 'Silver', 'Golden', 'Green', 'Red', 'Blue', 'Early', 'Bright', 'Jolly', 'Clever', 'Brave'];
const SECOND = ['Mango', 'Kite', 'Peacock', 'Monsoon', 'Tiger', 'Lotus', 'Rickshaw', 'Cricket', 'Banyan', 'River', 'Falcon', 'Lantern', 'Coconut', 'Chilli', 'Elephant', 'Comet'];

export const dayText = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Days since 1970 for a date written as 2026-01-31. */
export const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
export const isDaily = (id: string) => id.startsWith('day-');

/** Adding 0 turns minus zero into zero: the two are the same place, but not the same saved course. */
const tenth = (v: number) => Math.round(v * 10) / 10 + 0;
/** The angle from one compass direction to another, -180..180. */
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;

/** One try: gates at equal distances round a soft, closed, wavy loop. Null when something is in the way. */
function attempt(r: () => number, w: World, [, cx, cz, wide, deep, low, high]: (typeof PLACES)[number]): Gate[] | null {
  const size = 0.62 + r() * 0.38, b2 = r() * 0.26, b3 = r() * 0.16, p2 = r() * 6.28, p3 = r() * 6.28, q1 = r() * 6.28, q2 = r() * 6.28, way = r() < 0.5 ? 1 : -1, from = r() * 6.28;
  const n = 7 + Math.floor(r() * 4), N = 360, line: Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = from + (way * i * 2 * Math.PI) / N, k = size * (1 + b2 * Math.cos(2 * a + p2) + b3 * Math.cos(3 * a + p3)) / (1 + b2 + b3);
    const x = cx + Math.cos(a) * wide * k, z = cz + Math.sin(a) * deep * k, up = 0.5 + 0.34 * Math.sin(a + q1) + 0.16 * Math.sin(2 * a + q2);
    line.push(new Vector3(x, w.heightAt(x, z) * (low < 8 ? 1 : 0) + low + (high - low) * up, z));
  }
  const far = [0]; for (let i = 1; i <= N; i++) far.push(far[i - 1] + line[i % N].distanceTo(line[i - 1]));
  const gap = far[N] / n; if (gap < 15 || gap > 38) return null;
  // Hills are followed smoothly, not bump by bump.
  for (let pass = 0; pass < 12; pass++) for (let i = 0; i < N; i++) line[i].y = (line[(i + N - 6) % N].y + line[i].y * 2 + line[(i + 6) % N].y) / 4;
  const gates: Gate[] = [];
  for (let k = 0; k < n; k++) {
    const i = far.findIndex((f) => f >= gap * k - 1e-9) % N, p = line[i], q = line[(i + 3) % N], o = line[(i + N - 3) % N];
    gates.push({ at: [tenth(p.x), tenth(p.y), tenth(p.z)], heading: (Math.round((Math.atan2(q.x - o.x, o.z - q.z) * 180) / Math.PI) + 360) % 360, w: 3.4, h: 3.2 });
  }
  for (let k = 0; k < n; k++) {
    const g = gates[k], o = gates[(k + 1) % n], d = Math.hypot(o.at[0] - g.at[0], o.at[2] - g.at[2]);
    if (Math.abs(turn(g.heading, o.heading)) > 80 || Math.abs(o.at[1] - g.at[1]) > d * 0.35) return null;
    const bearing = (Math.atan2(o.at[0] - g.at[0], g.at[2] - o.at[2]) * 180) / Math.PI;
    if (Math.abs(turn(g.heading, bearing)) > 50) return null;
    if (g.at[1] - g.h / 2 < w.heightAt(g.at[0], g.at[2]) + 0.1) return null;
    // Wide clear air along the loop and along the straight line to the next gate, which is where people really fly.
    const f = headingVec(g.heading + 90);
    for (let s = 0; s <= 1; s += 1 / 24) for (const side of [-2.4, -1.2, 0, 1.2, 2.4]) for (const up of [-1.2, 0, 1.4]) {
      const x = g.at[0] + (o.at[0] - g.at[0]) * s + f.x * side, z = g.at[2] + (o.at[2] - g.at[2]) * s + f.z * side, y = g.at[1] + (o.at[1] - g.at[1]) * s + up;
      if (blocked(w, x, y, z, 0.45)) return null;
    }
  }
  for (let i = 0; i < N; i += 2) for (const [dx, dy, dz] of [[0, 0, 0], [2, 0, 0], [-2, 0, 0], [0, 0, 2], [0, 0, -2], [0, 1.4, 0], [0, -1.2, 0]]) if (blocked(w, line[i].x + dx, line[i].y + dy, line[i].z + dz, 0.45)) return null;
  return problems(w, gates).length ? null : gates.map((g) => stand(w, g));
}

/** Courses from this day on use the later maps too, and need a level start and more room round every gate. Earlier days keep the course they always had. */
export const STRICT = '2027-01-15';
/** The Taj Mahal joins from this day. Days that people may have flown before it was published keep their course. */
const TAJ_FROM = '2027-02-15', NEWEST: typeof PLACES = [...LATER, ['taj', 0, -44, 48, 32, 11, 17]];
/** Level ground under the start, clear air above it, and nothing solid just beside, before or behind a gate. */
export function roomy(c: Course, w: World): boolean {
  const [x, y, z] = courseStart(c, w).at;
  for (let a = 0; a < 8; a++) if (Math.abs(w.heightAt(x + Math.cos((a * Math.PI) / 4), z + Math.sin((a * Math.PI) / 4)) - y) > 0.15) return false;
  // Open sky over the start, so nobody lifts off into a roof.
  for (let up = 0.6; up <= c.gates[0].at[1] - y + 1.5; up += 0.25) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (blocked(w, x + dx, y + up, z + dz, 0.4)) return false;
  for (const g of c.gates) {
    const f = headingVec(g.heading), r = headingVec(g.heading + 90);
    for (let on = -5; on <= 5; on++) for (let side = -4; side <= 4; side++) for (const up of [-1, 0, 1, 2.2]) {
      const px = g.at[0] + f.x * on + r.x * side, pz = g.at[2] + f.z * on + r.z * side;
      // Rising ground is fine here: only walls, trees and the like are in the way.
      if (blocked(w, px, Math.max(g.at[1] + up, w.heightAt(px, pz) + 0.5), pz, 0.4)) return false;
    }
  }
  return true;
}

/** The course of a day. It depends on the date and nothing else, so everybody gets the same one without a server. */
export function dailyCourse(day: string): Course {
  const n = dayNumber(day), r = seeded(Math.imul(n, 2654435761) ^ 0x5f0d), id = `day-${day}`;
  const name = `${FIRST[Math.floor(r() * FIRST.length)]} ${SECOND[Math.floor(r() * SECOND.length)]}`;
  // Every place comes once in nine days (about twelve with the later maps), and never twice running.
  const strict = day >= STRICT, places = day >= TAJ_FROM ? NEWEST : strict ? LATER : PLACES;
  for (let k = 0; k < places.length; k++) {
    const place = places[(n * (strict ? 5 : 4) + k) % places.length], w = bareWorld(place[0]);
    for (let i = 0; i < (strict ? 400 : 60); i++) {
      const gates = attempt(r, w, place); if (!gates) continue;
      const c: Course = { id, name, map: place[0], gates, drone: 'trainer' };
      if (courseStart(c, w) !== getMap(c.map).start && (!strict || roomy(c, w))) return c;
    }
  }
  throw new Error(`no course for ${day}`);
}

export interface Streak { last: string; run: number; best: number }
/** Count a finished lap. A course started before midnight counts for the day it belongs to. */
export function flown(s: Streak, day: string): Streak {
  const gap = s.last ? dayNumber(day) - dayNumber(s.last) : 99;
  if (gap <= 0) return s;
  const run = gap === 1 ? s.run + 1 : 1;
  return { last: day, run, best: Math.max(s.best, run) };
}
/** Days in a row that still count today: yesterday's run is alive until today ends. */
export const daysInRow = (s: Streak, today: string) => (s.last && dayNumber(today) - dayNumber(s.last) <= 1 ? s.run : 0);
