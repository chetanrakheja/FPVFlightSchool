import { Vector3 } from 'three';
import { ROOFTOPS } from './sites';
import { seeded, type V3 } from './world';

/** Parts of a string. Enough for a soft curve. */
export const PARTS = 8;
export interface Kite {
  /** Where the string is held. */ readonly hand: V3; readonly long: number; readonly color: number;
  readonly pos: Vector3;
  /** Points of the string from the hand to the kite. */ readonly line: Vector3[];
}
interface Way { turn: number; lift: number; a: number; b: number }
/** Half the width of a kite, for touching it. */
export const WIDE = 0.9;

/** Kites over the roofs. They lean with the wind, swing slowly from side to side, and each one hangs on a real string. */
export class Kites {
  readonly all: Kite[] = [];
  private readonly ways: Way[] = [];
  private time = 0;
  /** `wind` is the compass direction the wind blows to. */
  constructor(count: number, readonly wind: number, seed = 5) {
    const r = seeded(seed), hands = ROOFTOPS.flyers;
    for (let i = 0; i < count; i++) {
      // The second kite of a roof stands beside the first one and higher.
      const [x, y, z] = hands[i % hands.length], second = i >= hands.length;
      this.all.push({ hand: [x + (second ? 1.4 : 0), y + 1.5, z], long: (second ? 27 : 17) + r() * 8, color: i, pos: new Vector3(), line: Array.from({ length: PARTS + 1 }, () => new Vector3()) });
      this.ways.push({ turn: (second ? (i % 2 ? 34 : -34) : 0) + (r() - 0.5) * 22, lift: 50 + r() * 10, a: r() * 6.28, b: r() * 6.28 });
    }
    this.update(0);
  }
  update(dt: number) {
    const t = (this.time += dt);
    this.all.forEach((k, i) => {
      const w = this.ways[i], side = ((this.wind + w.turn + 11 * Math.sin(t * 0.42 + w.a) + 4 * Math.sin(t * 1.1 + w.b)) * Math.PI) / 180, up = ((w.lift + 5 * Math.sin(t * 0.55 + w.b)) * Math.PI) / 180;
      const [x, y, z] = k.hand, flat = Math.cos(up) * k.long; k.pos.set(x + Math.sin(side) * flat, y + Math.sin(up) * k.long, z - Math.cos(side) * flat);
      for (let n = 0; n <= PARTS; n++) { const s = n / PARTS; k.line[n].set(x, y, z).lerp(k.pos, s); k.line[n].y -= k.long * 0.05 * 4 * s * (1 - s); }
    });
  }
  private readonly u = new Vector3(); private readonly v = new Vector3();
  /** The nearest point of the string of one kite. Returns the distance. */
  toLine(k: Kite, p: Vector3, out = new Vector3()) {
    let best = Infinity;
    for (let n = 0; n < PARTS; n++) {
      const a = k.line[n]; this.u.subVectors(k.line[n + 1], a); this.v.subVectors(p, a);
      const s = Math.max(0, Math.min(1, this.v.dot(this.u) / this.u.lengthSq())), d = this.v.addScaledVector(this.u, -s).length();
      if (d < best) { best = d; out.copy(a).addScaledVector(this.u, s); }
    }
    return best;
  }
  /** The nearest string or kite: which one, how far, and where. */
  nearest(p: Vector3, at = new Vector3()) {
    let far = Infinity, i = -1; const q = this.w;
    this.all.forEach((k, n) => {
      // The string is never further away than its two ends allow, so most kites are ruled out at once.
      if (p.distanceTo(k.pos) - k.long > far) return;
      const d = Math.min(this.toLine(k, p, q), p.distanceTo(k.pos) - WIDE); if (d < far) { far = d; i = n; at.copy(q); }
    });
    return { i, far };
  }
  private readonly w = new Vector3();
}
