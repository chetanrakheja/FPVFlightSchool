import { Quaternion, Vector3 } from 'three';
import { newer } from './wire';

interface Point { t: number; p: Vector3; q: Quaternion }
/** Draw friends a little in the past, so there are always two known places to move between. */
export const DELAY = 130;

/** Turns about 20 places a second, some late and some lost, into smooth movement. */
export class Smooth {
  private readonly list: Point[] = []; private seq: number | null = null;
  /** Sender's clock to ours, judged from the packets that travelled fastest. */
  private offset = Infinity; private heard = -Infinity;
  add(seq: number, time: number, p: Vector3, q: Quaternion, now: number) {
    // Quiet for a while, or a clock that jumped: begin again.
    if (now - this.heard > 2000 || Math.abs(now - time - this.offset) > 3000) this.clear();
    if (this.seq !== null && !newer(seq, this.seq)) return;
    const last = this.list[this.list.length - 1]; if (last && time <= last.t) return;
    this.seq = seq; this.heard = now; this.offset = Math.min(this.offset + 0.5, now - time);
    // Further than anything flies in that time: put back at the start, so do not glide across the map.
    if (last && last.p.distanceTo(p) > 4 + ((time - last.t) / 1000) * 70) this.list.length = 0;
    this.list.push({ t: time, p: p.clone(), q: q.clone() }); if (this.list.length > 40) this.list.shift();
  }
  clear() { this.list.length = 0; this.seq = null; this.offset = Infinity; }
  quiet(now: number) { return now - this.heard; }
  /** False when there is nothing worth drawing. */
  at(now: number, p: Vector3, q: Quaternion): boolean {
    const l = this.list; if (!l.length || now - this.heard > 4000) return false;
    const t = now - this.offset - DELAY; let i = l.length - 1; while (i > 0 && l[i - 1].t > t) i--;
    const b = l[i], a = l[i - 1];
    if (!a || t >= b.t) {
      p.copy(b.p); q.copy(b.q);
      // A short gap: carry on the same way for a moment, then stop.
      const c = t >= b.t ? l[i - 1] : null; if (c && b.t > c.t) p.addScaledVector(new Vector3().subVectors(b.p, c.p), Math.min(150, t - b.t) / (b.t - c.t));
      return true;
    }
    const k = Math.max(0, (t - a.t) / (b.t - a.t)); p.lerpVectors(a.p, b.p, k); q.slerpQuaternions(a.q, b.q, k); return true;
  }
}
