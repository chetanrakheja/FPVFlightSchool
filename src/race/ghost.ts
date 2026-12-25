import { Quaternion, Vector3 } from 'three';
import type { Drone } from '../sim/drone';

/** A recorded lap: where the drone was and how it was tilted, about 20 times a second. */
export interface Ghost { time: number; splits: number[]; drone: string; step: number; data: Uint8Array }

const BYTES = 10, UNIT = 0.02, RATE = 1 / 20;
/** About 50 kB. A longer lap keeps every second point instead, so there is always a whole lap. */
export const MAX_POINTS = 3600;
/** Ghosts kept in the browser. The one not flown for longest goes first. */
export const MAX_GHOSTS = 12;

const HALF = Math.SQRT1_2;
/** Position and attitude in ten bytes. Also used to send a drone to friends. */
export function pack(v: DataView, o: number, p: Vector3, q: Quaternion) {
  [p.x, p.y, p.z].forEach((n, i) => v.setInt16(o + i * 2, Math.max(-32768, Math.min(32767, Math.round(n / UNIT)))));
  // The largest of the four parts can be worked out from the other three, so only its place is stored.
  const a = [q.x, q.y, q.z, q.w]; let big = 0;
  for (let i = 1; i < 4; i++) if (Math.abs(a[i]) > Math.abs(a[big])) big = i;
  const sign = a[big] < 0 ? -1 : 1; let bits = big;
  for (let i = 0; i < 4; i++) if (i !== big) bits = bits * 1024 + Math.max(0, Math.min(1023, Math.round((((a[i] * sign) / HALF + 1) / 2) * 1023)));
  v.setUint32(o + 6, bits);
}
export function unpack(v: DataView, o: number, p: Vector3, q: Quaternion) {
  p.set(v.getInt16(o) * UNIT, v.getInt16(o + 2) * UNIT, v.getInt16(o + 4) * UNIT);
  let bits = v.getUint32(o + 6), sum = 0; const a = [0, 0, 0, 0], big = Math.floor(bits / 2 ** 30); bits %= 2 ** 30;
  for (let i = 3; i >= 0; i--) if (i !== big) { a[i] = (((bits % 1024) / 1023) * 2 - 1) * HALF; bits = Math.floor(bits / 1024); sum += a[i] ** 2; }
  a[big] = Math.sqrt(Math.max(0, 1 - sum)); q.set(a[0], a[1], a[2], a[3]).normalize();
}

export class Recorder {
  private step = RATE; private n = 0;
  private data = new Uint8Array(BYTES * MAX_POINTS); private view = new DataView(this.data.buffer);
  reset() { this.n = 0; this.step = RATE; }
  /** Call every physics step with the seconds since the lap began. */
  add(t: number, d: Drone) {
    if (t + 1e-6 < this.n * this.step) return;
    if (this.n === MAX_POINTS) {
      for (let i = 1; i < MAX_POINTS / 2; i++) this.data.copyWithin(i * BYTES, i * 2 * BYTES, (i * 2 + 1) * BYTES);
      this.n = MAX_POINTS / 2; this.step *= 2;
      if (t + 1e-6 < this.n * this.step) return;
    }
    pack(this.view, this.n++ * BYTES, d.pos, d.q);
  }
  finish(time: number, splits: number[], drone: string): Ghost { return { time, splits: [...splits], drone, step: this.step, data: this.data.slice(0, this.n * BYTES) }; }
}

const a = new Vector3(), b = new Vector3(), qa = new Quaternion(), qb = new Quaternion();
/** Where the ghost is `t` seconds into its lap. False before the start and after the finish. */
export function ghostAt(g: Ghost, t: number, pos: Vector3, q: Quaternion): boolean {
  const n = g.data.length / BYTES; if (t < 0 || t > g.time || n < 2) return false;
  const v = new DataView(g.data.buffer, g.data.byteOffset, g.data.byteLength), k = Math.min(n - 1, t / g.step), i = Math.min(n - 2, Math.floor(k));
  unpack(v, i * BYTES, a, qa); unpack(v, (i + 1) * BYTES, b, qb);
  pos.lerpVectors(a, b, Math.min(1, k - i)); q.slerpQuaternions(qa, qb, Math.min(1, k - i));
  return true;
}

export function ghostText(g: Ghost): string {
  let s = ''; for (const x of g.data) s += String.fromCharCode(x);
  return JSON.stringify({ v: 1, time: +g.time.toFixed(3), splits: g.splits.map((x) => +x.toFixed(3)), drone: g.drone, step: g.step, data: btoa(s) });
}
export function ghostFrom(text: string | null): Ghost | null {
  try {
    const o = JSON.parse(text ?? ''), ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
    if (o.v !== 1 || !ok(o.time) || !ok(o.step) || !Array.isArray(o.splits) || !o.splits.every(ok) || typeof o.data !== 'string' || o.data.length > BYTES * MAX_POINTS * 1.4) return null;
    const data = Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
    return data.length % BYTES || data.length < BYTES * 2 ? null : { time: o.time, splits: o.splits, drone: String(o.drone), step: o.step, data };
  } catch { return null; }
}

/* Each ghost has its own key, so saving stars never has to write them all again. */
export const GHOST = 'fpv-school-ghost:', ORDER = 'fpv-school-ghosts';
type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const box = (): Box => localStorage;
function order(s: Box): string[] { try { const v = JSON.parse(s.getItem(ORDER) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } }

export function loadGhost(id: string, s?: Box): Ghost | null { try { return ghostFrom((s ?? box()).getItem(GHOST + id)); } catch { return null; } }
/** Newest first. When the browser has no room left, the oldest ghosts make way. False when it could not be saved at all. */
export function saveGhost(id: string, g: Ghost, s?: Box): boolean {
  try {
    s ??= box(); const list = [id, ...order(s).filter((x) => x !== id)], text = ghostText(g);
    while (list.length > MAX_GHOSTS) s.removeItem(GHOST + list.pop());
    for (;;) {
      try { s.setItem(GHOST + id, text); s.setItem(ORDER, JSON.stringify(list)); return true; }
      catch { if (list.length < 2) { s.removeItem(GHOST + id); s.removeItem(ORDER); return false; } s.removeItem(GHOST + list.pop()); }
    }
  } catch { return false; }
}
/** Delete ghosts of courses that are no longer wanted. With no test, delete them all. */
export function dropGhosts(drop: (id: string) => boolean = () => true, s?: Box) {
  try { s ??= box(); const list = order(s); for (const id of list.filter(drop)) s.removeItem(GHOST + id); s.setItem(ORDER, JSON.stringify(list.filter((x) => !drop(x)))); } catch { /* nothing saved here */ }
}
