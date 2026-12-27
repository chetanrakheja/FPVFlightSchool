import type { Drone } from '../sim/drone';
import type { Rect } from '../sim/sites';
import type { V3 } from '../sim/world';

/** Seconds a scare costs. */
export const SCARE = 10;
const SPEED = 9, RUN = 3;
interface Flight { x: number; z: number; left: number }

/** Animals in groups. A drone that comes too near makes a group run, and then it must be counted again. */
export class Herds {
  readonly runs: (Flight | null)[];
  scares = 0;
  constructor(readonly sizes: number[], readonly calm: number, private readonly area: Rect) { this.runs = sizes.map(() => null); }
  counted(found: boolean[]) { return this.sizes.reduce((n, k, i) => n + (found[i] ? k : 0), 0); }
  /** Moves the groups. Returns true when one was scared just now. */
  update(dt: number, d: Drone, at: V3[], found: boolean[]) {
    let scared = false; const a = this.area, p = d.pos;
    at.forEach((t, i) => {
      const r = this.runs[i];
      if (r) {
        // At the edge of the fields they turn along it.
        t[0] = Math.min(a.x1, Math.max(a.x0, t[0] + r.x * SPEED * dt)); t[2] = Math.min(a.z1, Math.max(a.z0, t[2] + r.z * SPEED * dt));
        if ((r.left -= dt) <= 0) this.runs[i] = null;
        return;
      }
      const x = t[0] - p.x, z = t[2] - p.z, flat = Math.hypot(x, z);
      if (d.onGround || Math.hypot(flat, t[1] - p.y) > this.calm) return;
      this.runs[i] = { x: flat > 0.5 ? x / flat : 1, z: flat > 0.5 ? z / flat : 0, left: RUN };
      found[i] = false; this.scares++; scared = true;
    });
    return scared;
  }
}
