import { Quaternion, Vector3 } from 'three';
import { FriendFlight, lineUp } from '../friends/flight';
import { Drone, DRONES, STEP, type Sticks } from '../sim/drone';
import { seeded } from '../sim/world';
import { LapPilot } from './autopilot';
import { courseMap, type Course } from './course';
import { FreeFlight, type FreeEvent } from './free';
import { ghostAt, Recorder, type Ghost } from './ghost';

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export type Level = typeof LEVELS[number];
export const pilots = [
  { name: 'You', color: '#fffaf0' }, { name: 'Meera', color: '#ff96c6' },
  { name: 'Kabir', color: '#71ddff' }, { name: 'Isha', color: '#ffcf5a' },
];
export interface Cup { course: Course; level: Level; rivals: number[] }
export interface Rival { id: number; flight: Ghost }
export interface Place { id: number; passes: number; distance: number; time: number | null }
export const firstRound = (course: Course, level: Level): Cup => ({ course, level, rivals: [1, 2, 3] });
export const laps = (c: Cup) => c.rivals.length === 1 ? 2 : 1;
export const roundName = (c: Cup) => c.rivals.length === 1 ? 'Final' : 'Round ' + (4 - c.rivals.length);
export const droneFor = (c: Cup) => DRONES[c.course.drone ?? 'trainer'] ?? DRONES.trainer;

/** Exact ties go by start number. At the line we know every other time, even if we got there first. */
export function order(rows: Place[]) {
  return [...rows].sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.passes - a.passes || a.distance - b.distance || a.id - b.id);
}
export function nextRound(c: Cup, result: Place[]): Cup | null {
  const out = result.at(-1)!.id;
  return out && c.rivals.length > 1 ? { ...c, rivals: c.rivals.filter((id) => id !== out) } : null;
}

function pace(c: Cup, id: number) {
  let seed = 13 * c.rivals.length + id;
  for (const ch of c.course.id) seed = Math.imul(seed, 31) + ch.charCodeAt(0);
  const indoor = droneFor(c).id === 'whoop', base = (indoor ? [1.05, 1.8, 2.55] : [1.6, 4, 7])[LEVELS.indexOf(c.level)];
  return base * (1 + (id - 1) * (indoor ? 0.075 : 0.15) + seeded(seed)() * 0.05);
}

/** Record from GO, including take-off. Splits include the very first gate and the finish.
 * Yield often so the caller can give the screen time to update between batches. */
function* attempt(c: Cup, id: number, speed: number, side: boolean): Generator<void, Ghost | null> {
  const course = c.course, map = lineUp({ mode: 'race', map: course.map, course, laps: laps(c) }, side ? id : 0);
  const d = new Drone(droneFor(c)), pilot = new LapPilot(map, d, speed), record = new Recorder(), splits: number[] = [];
  let far = false, steps = 0;
  const f = new FreeFlight(map, course, d, (e) => {
    if (e.t === 'far') far = true;
    if (e.t === 'gate' || e.t === 'start') splits.push(steps * STEP);
  });
  record.add(0, d);
  while (splits.length <= course.gates.length * laps(c)) {
    const g = course.gates[splits.length % course.gates.length], from = splits.length ? course.gates[(splits.length - 1) % course.gates.length].at : map.start.at;
    const limit = 12 + 2 * Math.hypot(g.at[0] - from[0], g.at[1] - from[1], g.at[2] - from[2]) / Math.min(speed, 3);
    const start = steps;
    do {
      steps++; f.tick(pilot.fly(f.laps!.gate));
      if (far || d.crashed || (steps - start) * STEP > limit || steps * STEP > 900) return null;
      record.add(steps * STEP, d);
      if (steps % 128 === 0) yield;
    } while (splits.at(-1) !== steps * STEP);
  }
  return record.finish(steps * STEP, splits, d.spec.id);
}

export function* prepare(c: Cup): Generator<void, Rival[] | null> {
  const rivals: Rival[] = [];
  for (const id of c.rivals) {
    const speed = pace(c, id);
    let flight = yield* attempt(c, id, speed, true);
    // A narrow start may need a single line. Try slower and slower approaches.
    for (const k of [0.97, 0.85, 0.7, 0.55, 0.4]) {
      if (flight || speed * k < 0.7) break;
      flight = yield* attempt(c, id, speed * k, false);
    }
    if (!flight) return null;
    rivals.push({ id, flight });
  }
  return rivals;
}

/** The round clock counts physics steps, including the time lost in a crash. Pausing stops it too. */
export class CupFlight extends FriendFlight {
  private steps = -3 / STEP;
  private readonly last: number;
  private readonly p = new Vector3(); private readonly q = new Quaternion();
  passes = 0; crashes = 0;
  result: Place[] | null = null;
  constructor(readonly cup: Cup, readonly rivals: Rival[], drone: Drone, emit: (e: FreeEvent) => void = () => {}) {
    drone.spec = droneFor(cup); drone.batteryOn = false;
    super(courseMap(cup.course), cup.course, drone, (e) => {
      if (e.t === 'gate' || e.t === 'start') this.passes++;
      if (e.t === 'crash') this.crashes++;
      emit(e);
    });
    this.last = Math.max(...rivals.map((r) => r.flight.time));
  }
  get time() { return this.steps * STEP; }
  get waiting() { return this.steps < 0; }
  get lap() { return Math.min(laps(this.cup), Math.max(1, Math.ceil(this.passes / this.cup.course.gates.length))); }
  tick(sticks: Sticks) {
    if (this.result) return;
    this.steps++;
    if (this.steps <= 0) return;
    super.tick(sticks);
    if (this.passes > this.cup.course.gates.length * laps(this.cup) || this.time >= this.last) this.result = this.standings(true);
  }
  standings(final = false): Place[] {
    const gates = this.cup.course.gates, pos = (id: number, passes: number, p: Vector3, time: number | null): Place => {
      const [x, y, z] = gates[passes % gates.length].at;
      return { id, passes, distance: time === null ? Math.hypot(x - p.x, y - p.y, z - p.z) : 0, time };
    };
    const me = pos(0, this.passes, this.drone.pos, this.passes > gates.length * laps(this.cup) ? this.time : null);
    return order([me, ...this.rivals.map(({ id, flight: f }) => {
      if (final || this.time >= f.time) return pos(id, f.splits.length, this.p, f.time);
      ghostAt(f, Math.max(0, this.time), this.p, this.q);
      let n = 0; while (f.splits[n] <= this.time) n++;
      return pos(id, n, this.p, null);
    })]);
  }
}
