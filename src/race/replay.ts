import { Quaternion, Vector3 } from 'three';
import { G, STEP, thrustCurve, type Crash, type Drone, type Sticks } from '../sim/drone';
import { headingVec, type World } from '../sim/world';
import { pack, unpack } from './ghost';

/** Seconds of flight kept in memory, and how often they are written down. */
export const KEEP = 10;
const EVERY = 10, RATE = EVERY * STEP, POINTS = KEEP / RATE, BYTES = 29;
/** Place and attitude, then speed in three directions, the sticks, motor power, and whether the motors were on. */
export interface Moment { pos: Vector3; q: Quaternion; vel: Vector3; sticks: Sticks; power: number; armed: boolean; /** The load, and whether it hangs on the line. */ load: Vector3; held: boolean }
export const moment = (): Moment => ({ pos: new Vector3(), q: new Quaternion(), vel: new Vector3(), sticks: { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, power: 0, armed: false, load: new Vector3(), held: false });

/** The last seconds before a crash and a little after it. `hit` is the time of the crash, in seconds from the start. */
export interface Clip { data: Uint8Array; hit: number; length: number; reason: Reason }

function read(v: DataView, o: number, m: Moment) {
  unpack(v, o, m.pos, m.q); m.vel.set(v.getInt16(o + 10) / 100, v.getInt16(o + 12) / 100, v.getInt16(o + 14) / 100);
  const s = m.sticks; s.roll = v.getInt8(o + 16) / 100; s.pitch = v.getInt8(o + 17) / 100; s.yaw = v.getInt8(o + 18) / 100; s.throttle = v.getInt8(o + 19) / 100;
  m.power = v.getUint8(o + 20) / 200; m.armed = v.getUint8(o + 21) === 1;
  m.load.set(v.getInt16(o + 22) / 50, v.getInt16(o + 24) / 50, v.getInt16(o + 26) / 50); m.held = v.getUint8(o + 28) === 1;
}
const a = moment(), b = moment();
/** Where the drone was `t` seconds into the clip. */
export function clipAt(c: Clip, t: number, out: Moment) {
  const n = c.data.length / BYTES, v = new DataView(c.data.buffer, c.data.byteOffset, c.data.byteLength), k = Math.max(0, Math.min(n - 1, t / RATE)), i = Math.min(Math.max(0, n - 2), Math.floor(k)), f = k - i;
  read(v, i * BYTES, a); read(v, Math.min(n - 1, i + 1) * BYTES, b);
  out.pos.lerpVectors(a.pos, b.pos, f); out.q.slerpQuaternions(a.q, b.q, f); out.vel.lerpVectors(a.vel, b.vel, f); out.power = a.power; out.armed = a.armed; out.load.lerpVectors(a.load, b.load, f); out.held = a.held;
  for (const x of ['roll', 'pitch', 'yaw', 'throttle'] as const) out.sticks[x] = a.sticks[x] + (b.sticks[x] - a.sticks[x]) * f;
}

/** Remembers the last ten seconds, in a ring of 15 kB that is made once. */
export class FlightMemory {
  private readonly ring = new Uint8Array(POINTS * BYTES); private readonly view = new DataView(this.ring.buffer);
  /** Points written since the flight began, and the point of the crash. */
  private n = 0; private wait = 0; private hit = -1; private reason: Reason | null = null; private readonly last = new Vector3();
  clear() { this.n = this.wait = 0; this.hit = -1; this.reason = null; }

  /** Call after every physics step. */
  add(d: Drone, s: Sticks) {
    // Held in the air before a start, or put back after a crash: a new flight begins.
    if (d.freeze > 0 || (this.hit >= 0 && !d.crashed)) { if (this.n) this.clear(); return; }
    if (d.crashed && this.hit < 0) { this.reason = why(d.crash, this.back(), d.spec.twr); this.write(d, s); this.hit = this.n - 1; this.wait = EVERY; return; }
    if (--this.wait > 0 || (this.hit >= 0 && this.n - this.hit > AFTER / RATE)) return;
    // Put somewhere else by a restart: what came before is another flight.
    if (this.n && this.hit < 0 && this.last.distanceTo(d.pos) > 3) this.clear();
    this.wait = EVERY; this.write(d, s);
  }
  private write(d: Drone, s: Sticks) {
    const v = this.view, o = (this.n++ % POINTS) * BYTES, small = (x: number) => Math.max(-32768, Math.min(32767, Math.round(x * 100)));
    this.last.copy(d.pos); pack(v, o, d.pos, d.q); v.setInt16(o + 10, small(d.vel.x)); v.setInt16(o + 12, small(d.vel.y)); v.setInt16(o + 14, small(d.vel.z));
    [s.roll, s.pitch, s.yaw, s.throttle].forEach((x, i) => v.setInt8(o + 16 + i, Math.round(x * 100)));
    v.setUint8(o + 20, Math.round(d.power * 200)); v.setUint8(o + 21, d.armed ? 1 : 0);
    const l = d.load, at = l?.pos ?? d.pos, half = (x: number) => small(x / 2); v.setInt16(o + 22, half(at.x)); v.setInt16(o + 24, half(at.y)); v.setInt16(o + 26, half(at.z)); v.setUint8(o + 28, l?.held ? 1 : 0);
  }
  /** The newest moments first. */
  private *back() { const m = moment(); for (let i = this.n - 1; i >= Math.max(0, this.n - POINTS); i--) { read(this.view, (i % POINTS) * BYTES, m); yield m; } }
  /** A copy of the crash, or null when there was none. */
  clip(): Clip | null {
    if (this.hit < 0 || !this.reason) return null;
    const from = Math.max(0, this.n - POINTS), data = new Uint8Array((this.n - from) * BYTES);
    for (let i = from; i < this.n; i++) data.set(this.ring.subarray((i % POINTS) * BYTES, (i % POINTS + 1) * BYTES), (i - from) * BYTES);
    return { data, hit: (this.hit - from) * RATE, length: (this.n - from - 1) * RATE, reason: this.reason };
  }
}

/* ------------------------------------------------------------------ why it crashed */
export type Cause = 'off' | 'cut' | 'flipped' | 'upside' | 'lean' | 'sink' | 'fast' | 'tilt' | 'hill' | 'front' | 'back' | 'side' | 'clip' | 'above' | 'traffic' | 'hit';
export interface Reason { id: Cause; text: string }
const kmh = (v: number) => `${Math.round(v * 3.6)} km/h`;

/**
 * One reason for a crash, from what was hit, how the drone moved at that moment, and the seconds before it.
 * `before` gives the newest moment first. The causes are measured in the speed they added, so a short wobble is never blamed for a long fall.
 */
export function why(c: Crash | null, before: Iterable<Moment>, twr: number): Reason {
  if (!c) return { id: 'hit', text: 'The drone hit something.' };
  if (c.by) return { id: 'traffic', text: c.by.ran ? `The ${c.by.name} ran into it. Listen for the horn, and keep off its path.` : `It flew into the ${c.by.name}.` };
  const n = c.normal, into = -c.vel.dot(n), flat = Math.hypot(c.vel.x, c.vel.z), down = -c.vel.y;
  if (!c.ground && n.y < -0.7) return { id: 'above', text: 'It flew up into something above it.' };
  if (!c.ground && n.y <= 0.7) {
    const f = headingVec(c.heading), r = headingVec(c.heading + 90), len = Math.hypot(n.x, n.z) || 1, ahead = -(n.x * f.x + n.z * f.z) / len, right = -(n.x * r.x + n.z * r.z) / len;
    const side = right > 0 ? 'right' : 'left', on = c.vel.x * f.x + c.vel.z * f.z, across = c.vel.x * r.x + c.vel.z * r.z;
    if (ahead > 0.7) return { id: 'front', text: `It flew into something in front of it at ${kmh(c.vel.length())}.` };
    if (ahead < -0.7) return { id: 'back', text: `It flew backward into something behind it at ${kmh(c.vel.length())}.` };
    return Math.abs(across) >= Math.abs(on) ? { id: 'side', text: `It slid sideways into something on its ${side}.` } : { id: 'clip', text: `It flew past something too closely and hit it with its ${side} side.` };
  }

  // Speed added by falling with the motors off or idle, right up to the impact, and speed added by motors that pushed downward.
  const up = new Vector3(); let off = 0, idle = 0, push = 0, leaning = 0, t = 0, offNow = true, idleNow = true;
  for (const m of before) {
    t += RATE; if (t > 3) break;
    const pull = G * twr * thrustCurve(m.power); up.set(0, 1, 0).applyQuaternion(m.q);
    offNow &&= !m.armed; idleNow &&= m.power < 0.1;
    if (offNow) off += G * RATE; if (idleNow) idle += G * RATE;
    if (t <= 1.5 && m.armed) push += pull * Math.max(0, -up.y) * RATE;
    if (t <= 0.8 && m.armed && pull > G * 0.4 && up.y < 0.57) leaning += RATE;
    if (!offNow && !idleNow && t > 1.5) break;
  }
  const hard = into >= 3.5;
  if (hard && off > into * 0.5) return { id: 'off', text: 'The motors were off in the air, so it fell.' };
  if (hard && push > 1.5 && push > into * 0.25) return { id: 'flipped', text: 'It was upside down with power on, so the motors pushed it down.' };
  if (c.ground && -(c.vel.x * n.x + c.vel.z * n.z) > into * 0.5) return { id: 'hill', text: 'The ground rises here, and it flew into the slope.' };
  const what = c.ground ? 'the ground' : 'something below it';
  if (c.up.y < 0) return { id: 'upside', text: `It was upside down when it touched ${what}.` };
  if (hard && leaning > 0.4) return { id: 'lean', text: 'It leaned over so far that the motors could not hold it up.' };
  if (hard && idle > into * 0.5) return { id: 'cut', text: 'The throttle was almost at zero in the air, so it fell.' };
  if (flat > 7 && (!hard || flat > down * 2)) return { id: 'fast', text: `It flew too fast near the ground: ${kmh(flat)} when it touched ${what}.` };
  if (hard) return { id: 'sink', text: `It came down too fast: ${kmh(down)} when it touched ${what}.` };
  return { id: 'tilt', text: `It was leaning over when it touched ${what}.` };
}

/* ------------------------------------------------------------------ playing it */
/** Seconds shown before the crash at normal speed, then slowly up to it, and slowly after it. */
export const LEAD = 3.4, SLOW = 0.8, AFTER = 0.5, SPEED = 0.3;
export const startOf = (c: Clip) => Math.max(0, c.hit - LEAD - SLOW);
export const speedAt = (c: Clip, t: number) => (t > c.hit - SLOW ? SPEED : 1);

/** A place to watch from: near the crash, not inside anything, with a clear view of as much of the last seconds as possible. */
export function lookout(c: Clip, w: World): [number, number, number] {
  const m = moment(), at = new Vector3(), path: Vector3[] = [], p = new Vector3();
  for (let t = c.hit; t >= Math.max(0, c.hit - 3); t -= 0.3) { clipAt(c, t, m); path.push(m.pos.clone()); }
  const end = path[0], from = path[Math.min(4, path.length - 1)], way = Math.atan2(end.x - from.x, end.z - from.z);
  const free = (q: Vector3, r: number) => { let ok = q.y > w.heightAt(q.x, q.z) + r; if (ok) w.collide(q, r, () => { ok = false; }); return ok; };
  let best: [number, number, number] = [end.x + 4, end.y + 3, end.z + 4], most = -1;
  // From the side first: there both the speed and the height are easy to see.
  for (const far of [6, 3.5, 1.8]) for (const turn of [90, -90, 60, -60, 120, -120, 150, -150, 30, -30, 180, 0]) for (const high of [2, 0.8, 4]) {
    const g = way + (turn * Math.PI) / 180; at.set(end.x + Math.sin(g) * far, 0, end.z + Math.cos(g) * far); at.y = Math.max(end.y, w.heightAt(at.x, at.z) + 0.3) + high * Math.min(1, far / 5);
    if (!free(at, 0.25)) continue;
    let seen = 0;
    path.forEach((q, i) => { const n = Math.ceil(q.distanceTo(at) / 0.4); let ok = true; for (let k = 1; k < n && ok; k++) { p.lerpVectors(at, q, k / n); if (p.distanceTo(q) > 0.5) ok = free(p, 0.02); } if (ok) seen += i ? 1 : 3; });
    const score = seen - Math.abs(Math.abs(turn) - 90) / 90 + (far === 6 ? 0.4 : 0);
    if (score > most) { most = score; best = at.toArray(); }
    if (seen === path.length + 2 && Math.abs(turn) <= 120) return best;
  }
  return best;
}
