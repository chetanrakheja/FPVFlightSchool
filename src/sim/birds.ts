import { Vector3 } from 'three';
import { seeded, type V3 } from './world';

/** Where birds circle: the middle, how wide, and how many. */
export interface FlockSpot { at: V3; r: number; n: number; /** Wing span in metres, larger than life, or nobody would see them on a phone. */ span: number; color: string }
/** Birds start to move away at SHY metres from the drone, and never come nearer than KEEP. */
export const SHY = 18, KEEP = 7;

/** Birds that circle and keep away from the drone. They are only a picture: nothing can hit them. */
export class Flock {
  readonly pos: Vector3[] = [];
  /** Direction of flight round the circle, in radians for `rotation.y`. */
  readonly turn: number[] = [];
  private readonly own: { r: number; y: number; phase: number; speed: number }[] = [];
  private readonly away = new Vector3();
  constructor(readonly spot: FlockSpot, private readonly floor: (x: number, z: number) => number) {
    const r = seeded(77 + spot.n);
    for (let i = 0; i < spot.n; i++) { this.own.push({ r: spot.r * (0.55 + r() * 0.45), y: (r() - 0.5) * 9, phase: i * 0.32 + r() * 0.5, speed: (6 + r() * 1.5) / spot.r }); this.pos.push(new Vector3()); this.turn.push(0); }
  }
  update(time: number, drone: Vector3) {
    const { at } = this.spot;
    this.own.forEach((b, i) => {
      const a = b.phase + time * b.speed, p = this.pos[i].set(at[0] + Math.cos(a) * b.r, at[1] + b.y + Math.sin(time * 0.4 + i) * 1.2, at[2] + Math.sin(a) * b.r);
      // The nearer the drone, the further they are pushed out: 0..SHY becomes KEEP..SHY, so there is never a jump at the edge.
      const d = this.away.copy(p).sub(drone).length();
      // They would rather climb than dive.
      if (d < SHY) { this.away.y += 8 * (1 - d / SHY); if (this.away.lengthSq() < 0.01) this.away.set(0, 1, 0); p.copy(drone).addScaledVector(this.away.normalize(), KEEP + (d * (SHY - KEEP)) / SHY); }
      // Over a hill they go up, never through it.
      p.y = Math.max(p.y, this.floor(p.x, p.z) + 3); this.turn[i] = Math.PI - a;
    });
  }
}
