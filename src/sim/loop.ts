import { Vector3 } from 'three';
import type { V3 } from './world';

/** A closed loop that something drives round. Corners are rounded by averaging two points on the line. */
export class Loop {
  readonly length: number;
  private readonly at: number[] = [0];
  constructor(private readonly p: V3[], private readonly ease = 5) { p.forEach((a, i) => { const b = p[(i + 1) % p.length]; this.at.push(this.at[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }); this.length = this.at[p.length]; }
  private raw(s: number, out: Vector3) {
    s = ((s % this.length) + this.length) % this.length; let i = 0; while (this.at[i + 1] < s) i++;
    const a = this.p[i], b = this.p[(i + 1) % this.p.length], t = (s - this.at[i]) / (this.at[i + 1] - this.at[i] || 1);
    return out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  }
  private readonly u = new Vector3();
  point(s: number, out = new Vector3()) { this.raw(s + this.ease / 2, out); return out.add(this.raw(s - this.ease / 2, this.u)).multiplyScalar(0.5); }
}
