import { Vector3 } from 'three';
import { Flock, type FlockSpot } from './birds';
import type { Drone } from './drone';
import { Loop } from './loop';
import { World, type V3 } from './world';

/** A box of a vehicle, round its own middle on the ground. The front looks to -z. One list makes the solid shape and the picture, so they agree. */
export interface Part { p: V3; s: V3; c: string; /** lamp: always bright. window: bright in the dark. */ glow?: 'lamp' | 'window' }
type Kind = 'train' | 'car' | 'tractor' | 'boat' | 'cart';
type Path =
  /** Round and round at one speed. */
  | { loop: V3[]; speed: number; from?: number; /** Corners are rounded over this many metres. */ ease?: number }
  /** To and fro on a straight line, with a wait at each stop. Stops are metres from the first point. */
  | { a: V3; b: V3; stops: number[]; wait: number; speed: number; push: number };
export interface MoverDef { kind: Kind; name: string; parts: Part[]; path: Path }

const at = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, glow?: Part['glow']): Part => ({ p: [x, y + h / 2, z], s: [w, h, d], c, glow });
const wheels = (x: number, zs: number[], size: number, w = 0.3) => zs.flatMap((z) => [-1, 1].map((s) => at(s * x, 0, z, w, size, size, '#1d2224')));

/** Three coaches with a cab at both ends, so it never has to turn round. */
function train(): Part[] {
  const p: Part[] = [];
  for (const k of [-1, 0, 1]) {
    const z = k * 12;
    p.push(at(0, 0.77, z, 3.1, 0.5, 11.9, '#23282a'), at(0, 1.27, z, 3.2, 1.1, 11.6, '#c8452c'), at(0, 2.37, z, 3.2, 1, 11.6, '#f4e8cf'), at(0, 3.37, z, 3.2, 0.75, 11.6, '#c8452c'), at(0, 4.12, z, 2.8, 0.3, 11.6, '#7d8588'));
    for (const s of [-1, 1]) { for (const n of [-4, -2.4, -0.8, 0.8, 2.4, 4]) p.push(at(s * 1.6, 2.45, z + n, 0.06, 0.82, 1.2, '#35505c', 'window')); for (const n of [-4.4, -3.2, 3.2, 4.4]) p.push(at(s * 0.95, 0.2, z + n, 0.3, 0.75, 0.8, '#1d2224')); }
  }
  for (const s of [-1, 1]) { p.push(at(0, 2.35, s * 17.82, 2.6, 1.1, 0.1, '#2b4450'), at(0, 1.3, s * 17.84, 3.1, 0.35, 0.12, '#f1b81c')); for (const x of [-1, 1]) p.push(at(x * 1.05, 1.75, s * 17.86, 0.35, 0.35, 0.12, '#fff3c4', 'lamp')); }
  return p;
}
const car = (color: string): Part[] => [at(0, 0.35, 0, 1.7, 0.6, 3.9, color), at(0, 0.95, 0.25, 1.5, 0.55, 2, '#33474f', 'window'), at(0, 1.5, 0.25, 1.54, 0.08, 2.04, color), ...wheels(0.75, [-1.2, 1.2], 0.66),
  ...[-1, 1].flatMap((s) => [at(s * 0.6, 0.6, -1.97, 0.32, 0.18, 0.08, '#fff3c4', 'lamp'), at(s * 0.65, 0.6, 1.97, 0.3, 0.16, 0.08, '#ff3b20', 'lamp')])];
const tractor = (): Part[] => [at(0, 0.75, -0.9, 0.8, 0.75, 1.9, '#d8382a'), at(0, 0.6, 0.6, 1, 0.6, 1.3, '#a82a20'), at(0, 1.2, 0.8, 0.6, 0.6, 0.15, '#23282a'), at(0, 2.35, 0.55, 1.5, 0.1, 1.6, '#f4e8cf'), at(0.3, 1.5, -1.3, 0.1, 0.8, 0.1, '#23282a'),
  ...[-1, 1].flatMap((s) => [at(s * 0.7, 1.2, 1.25, 0.08, 1.15, 0.08, '#23282a'), at(s * 0.7, 1.2, -0.15, 0.08, 1.15, 0.08, '#23282a'), at(s * 0.85, 0, 0.7, 0.4, 1.5, 1.5, '#1d2224'), at(s * 0.85, 0.45, 0.7, 0.42, 0.6, 0.6, '#f1b81c'), at(s * 0.6, 0, -1.5, 0.25, 0.8, 0.8, '#1d2224'), at(s * 0.28, 1.15, -1.88, 0.2, 0.2, 0.06, '#fff3c4', 'lamp')])];
const boat = (): Part[] => [at(0, -0.3, 0.6, 2.4, 1.1, 5.6, '#f4f1e8'), at(0, -0.3, -2.8, 1.7, 1.15, 1.4, '#f4f1e8'), at(0, -0.3, -3.8, 0.9, 1.2, 0.8, '#f4f1e8'), at(0, 0.8, 0.6, 2.5, 0.12, 5.7, '#ff5a1f'), at(0, 0.9, 0.7, 1.7, 1.3, 2, '#dfe6e6'), at(0, 1.35, -0.33, 1.5, 0.6, 0.08, '#2b4450', 'window'), at(0, 2.2, 0.7, 1.9, 0.1, 2.3, '#ff5a1f'),
  at(0, 2.3, 1, 0.1, 1.2, 0.1, '#7d8588'), at(0, 3.5, 1, 0.22, 0.22, 0.22, '#fff6da', 'lamp'), at(-1.1, 1, -1.6, 0.12, 0.2, 0.3, '#ff3b20', 'lamp'), at(1.1, 1, -1.6, 0.12, 0.2, 0.3, '#3dff7a', 'lamp'), at(0, 0.3, 3.6, 0.6, 0.9, 0.5, '#23282a')];
/** A low robot that carries boxes. It looks the same from both ends. */
const cart = (): Part[] => [at(0, 0.12, 0, 1, 0.25, 1.4, '#f1b81c'), at(0, 0.37, 0, 0.7, 0.45, 0.8, '#b98a50'), ...wheels(0.45, [-0.45, 0.45], 0.24, 0.14), ...[-1, 1].map((s) => at(0, 0.2, s * 0.72, 0.6, 0.08, 0.05, '#8fe6ff', 'lamp'))];

/** One lane of the village road. Everybody drives on the left. */
const lane = (o: number, back = false): V3[] => { const l: V3[] = [[-72 - o, 0, -36 + o], [72 + o, 0, -36 + o], [72 + o, 0, -124 - o], [-72 - o, 0, -124 - o]]; return back ? l.reverse() : l; };

export const MOVERS: Record<string, MoverDef[]> = {
  railway: [{ kind: 'train', name: 'train', parts: train(), path: { a: [15, 0, 18], b: [15, 0, -126], stops: [68, 0, 68, 144], wait: 7, speed: 6, push: 0.8 } }],
  village: [{ kind: 'car', name: 'car', parts: car('#2f6fb5'), path: { loop: lane(1.5), speed: 6 } }, { kind: 'car', name: 'car', parts: car('#e0a92a'), path: { loop: lane(-1.5, true), speed: 5, from: 150 } }],
  farm: [{ kind: 'tractor', name: 'tractor', parts: tractor(), path: { loop: [[9, 0, -16.5], [66.9, 0, -16.5], [66.9, 0, -89], [9, 0, -89]], speed: 3, from: 20 } }],
  harbour: [{ kind: 'boat', name: 'boat', parts: boat(), path: { loop: [[-42, -2.5, -74], [60, -2.5, -72], [84, -2.5, -95], [60, -2.5, -118], [-20, -2.5, -112], [-44, -2.5, -95]], speed: 5, ease: 14 } }],
  warehouse: [{ kind: 'cart', name: 'robot cart', parts: cart(), path: { a: [8, 0, -8], b: [8, 0, -44], stops: [0, 14, 36, 22], wait: 4, speed: 1.6, push: 0.8 } }],
};
const crows = (x: number, y: number, z: number, r = 26, n = 9): FlockSpot => ({ at: [x, y, z], r, n, span: 1.5, color: '#20262b' });
export const FLOCKS: Record<string, FlockSpot> = {
  valley: { at: [20, 46, -120], r: 46, n: 16, span: 2.8, color: '#3a2c22' }, fort: { at: [15, 27, -35], r: 34, n: 14, span: 1.7, color: '#4b525c' }, harbour: { at: [-30, 28, -92], r: 32, n: 14, span: 1.8, color: '#f4f4ef' },
  rooftops: { at: [10, 44, -50], r: 38, n: 16, span: 1.4, color: '#5d6672' }, flood: crows(0, 32, -60),
  taj: { at: [44, 30, -44], r: 30, n: 12, span: 1.5, color: '#4a3a2a' },
  field: crows(-20, 24, -50), race: crows(80, 26, -90), bando: crows(20, 30, -60), farm: crows(-30, 22, -75), village: crows(20, 26, -85), energy: crows(60, 28, -50), quake: crows(0, 32, -70), arena: crows(0, 42, -40), stadium: crows(0, 42, -30), railway: crows(-40, 24, -60),
};

/** Seconds from one stop to the next: speed up, run, slow down. */
const trip = (far: number, v: number, a: number) => (far > (v * v) / a ? far / v + v / a : 2 * Math.sqrt(far / a));
/** Metres gone after `t` seconds of such a trip. */
function gone(t: number, far: number, v: number, a: number) {
  const all = trip(far, v, a), top = Math.min(v, Math.sqrt(far * a)), up = top / a;
  return t <= 0 ? 0 : t >= all ? far : t < up ? (a * t * t) / 2 : t > all - up ? far - (a * (all - t) ** 2) / 2 : top * (t - up / 2);
}

/** One vehicle. Where it is depends on the clock alone, so the same second always looks the same. */
export class Mover {
  readonly pos = new Vector3(); readonly vel = new Vector3();
  /** Turn about the vertical, as `rotation.y`. */
  yaw = 0;
  /** Half the width, half the length and the height of the whole thing. */
  readonly half = { x: 0, z: 0 }; readonly top: number;
  private readonly shape: World; private readonly loop: Loop | null = null; private readonly length: number = 0;
  private readonly legs: { from: number; to: number; at: number; take: number }[] = []; private readonly round: number = 0;
  private readonly was = new Vector3(); private readonly p = new Vector3(); private readonly n = new Vector3();
  constructor(readonly def: MoverDef) {
    // The same collision rules as the map, in a little world that travels with the vehicle.
    this.shape = new World({ id: 'mover', name: '', blurb: '', size: 0, ground: 'grass', start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 0, 0], heightAt: () => -1e9, props: def.parts.map((b) => ({ t: 'box', p: b.p, s: b.s, m: 'metal' })) });
    let top = 0; for (const { p, s } of def.parts) { this.half.x = Math.max(this.half.x, Math.abs(p[0]) + s[0] / 2); this.half.z = Math.max(this.half.z, Math.abs(p[2]) + s[2] / 2); top = Math.max(top, p[1] + s[1] / 2); } this.top = top;
    const path = def.path;
    if ('loop' in path) this.loop = new Loop(path.loop, path.ease ?? 5);
    else {
      this.length = Math.hypot(path.b[0] - path.a[0], path.b[2] - path.a[2]); let t = 0;
      path.stops.forEach((from, i) => { const to = path.stops[(i + 1) % path.stops.length], take = trip(Math.abs(to - from), path.speed, path.push); this.legs.push({ from, to, at: t + path.wait, take }); t += path.wait + take; }); this.round = t;
      this.yaw = Math.atan2(path.a[0] - path.b[0], path.a[2] - path.b[2]);
    }
  }
  private put(t: number, out: Vector3) {
    const path = this.def.path;
    if ('loop' in path) return this.loop!.point((path.from ?? 0) + t * path.speed, out);
    const now = t % this.round, leg = this.legs.filter((l) => now >= l.at - path.wait).pop()!, s = leg.from + Math.sign(leg.to - leg.from) * gone(now - leg.at, Math.abs(leg.to - leg.from), path.speed, path.push), k = s / this.length;
    return out.set(path.a[0] + (path.b[0] - path.a[0]) * k, path.a[1], path.a[2] + (path.b[2] - path.a[2]) * k);
  }
  place(t: number) {
    const dt = 0.05; this.put(t, this.pos); this.put(t + dt, this.was); this.vel.copy(this.was).sub(this.pos).divideScalar(dt);
    if (this.loop) this.yaw = Math.atan2(-this.vel.x, -this.vel.z);
  }
  /** A world direction or offset seen from the vehicle, or back again with -1. */
  private spin(v: Vector3, way = 1) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw) * way, x = v.x; v.x = x * c - v.z * s; v.z = x * s + v.z * c; return v; }
  /** Seconds until it reaches the drone, when the drone is in its way. Otherwise Infinity. */
  reaches(q: Vector3) {
    const speed = this.vel.length(); if (speed < 0.3) return Infinity;
    const p = this.spin(this.p.copy(q).sub(this.pos)), v = this.spin(this.n.copy(this.vel)), ahead = p.z * Math.sign(v.z) - this.half.z;
    return Math.abs(p.x) > this.half.x + 0.6 || p.y > this.top + 0.6 || ahead < 0 ? Infinity : ahead / speed;
  }
  /** Push the drone out of the vehicle. Hitting it, or being hit by it, at 3 m/s or more is a crash. */
  meet(d: Drone) {
    const p = this.p.copy(d.pos).sub(this.pos), r = d.spec.radius;
    if (Math.abs(p.x) + Math.abs(p.z) > 1.5 * (this.half.x + this.half.z) + 1 || p.y > this.top + r) return;
    this.shape.collide(this.spin(p), r, ({ normal, depth }) => {
      const n = this.spin(this.n.copy(normal), -1), v = d.vel, vn = (v.x - this.vel.x) * n.x + (v.y - this.vel.y) * n.y + (v.z - this.vel.z) * n.z;
      d.pos.addScaledVector(n, depth); if (vn >= 0) return;
      d.impact(-vn, 3, n, false, { name: this.def.name, ran: this.vel.dot(n) > -v.dot(n) }); v.addScaledVector(n, -vn * 1.3);
      // Resting on it, the drone is carried along.
      v.sub(this.vel).multiplyScalar(d.crashed ? 0.8 : 0.96).add(this.vel);
    });
  }
}

/** Everything that moves by itself on a map. It never touches a flight unless the drone and a vehicle really meet. */
export class Traffic {
  readonly movers: Mover[]; readonly flock: Flock | null;
  /** What is about to drive into the drone, such as "train". Empty when the way is clear. */
  alert = '';
  constructor(map: { id: string; heightAt(x: number, z: number): number }, public time = 0) {
    this.movers = (MOVERS[map.id] ?? []).map((m) => new Mover(m)); this.flock = FLOCKS[map.id] ? new Flock(FLOCKS[map.id], map.heightAt) : null; for (const m of this.movers) m.place(time);
  }
  /** Put everything where it is at this second, only to be looked at. Used by the replay. */
  show(time: number) { for (const m of this.movers) m.place(time); }
  step(dt: number, d: Drone) {
    this.time += dt; this.alert = '';
    for (const m of this.movers) { m.place(this.time); m.meet(d); if (!d.crashed && m.reaches(d.pos) < 3.5) this.alert = m.def.name; }
  }
}
