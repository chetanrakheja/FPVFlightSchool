import { MathUtils, Vector3 } from 'three';
import { G, type Drone } from './drone';
import type { World } from './world';

export type CargoKind = 'crate' | 'medicine' | 'parcel' | 'relief' | 'sandbag' | 'block' | 'jackets';
export interface Cargo { what: CargoKind; name: string; grams: number; /** Half the height, when it is not the usual size. */ size?: number; color?: string }

/** Something carried on a short line under the drone. The line can only pull, so the load swings and goes slack like a real one. */
export class Load {
  static readonly LINE = 1.2;
  static readonly R = 0.18;
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  held = false;
  resting = true;
  /** Hardest vertical knock since it was let go, in m/s. */
  impact = 0;
  /** The part of the load's weight the drone is holding up now, as a fraction of the drone's own weight. */
  share = 0;
  private readonly n = new Vector3();

  /** Half the height of this load. */
  readonly r: number;

  constructor(readonly cargo: Cargo) { this.r = cargo.size ?? Load.R; }

  place(x: number, y: number, z: number) { this.pos.set(x, y + this.r, z); this.vel.set(0, 0, 0); this.held = false; this.resting = true; this.share = this.impact = 0; }
  hang(d: Drone) { this.pos.copy(d.pos); this.pos.y -= Load.LINE; this.vel.copy(d.vel); this.held = true; this.resting = false; this.impact = 0; this.share = this.cargo.grams / d.spec.grams; }
  release() { this.held = false; this.impact = 0; }

  step(dt: number, d: Drone, world: World) {
    const kg = this.cargo.grams / 1000, own = d.spec.grams / 1000, n = this.n;
    this.vel.y -= G * dt;
    this.vel.x -= (this.vel.x - d.wind.x) * 0.45 * dt; this.vel.z -= (this.vel.z - d.wind.z) * 0.45 * dt; this.vel.y -= this.vel.y * 0.1 * dt;
    let up = 0;
    if (this.held) {
      n.copy(this.pos).sub(d.pos);
      const len = n.length();
      if (len > Load.LINE) {
        n.divideScalar(len);
        const rate = this.vel.dot(n) - d.vel.dot(n), pull = MathUtils.clamp(150 * (len - Load.LINE) + 6 * rate, 0, 8 * kg * G);
        this.vel.addScaledVector(n, (-pull / kg) * dt); d.vel.addScaledVector(n, (pull / own) * dt);
        up = (-n.y * pull) / (own * G);
      }
    }
    this.share += (Math.max(0, up) - this.share) * Math.min(1, dt * 12);
    this.pos.addScaledVector(this.vel, dt);
    this.resting = false;
    const floor = world.heightAt(this.pos.x, this.pos.z) + this.r;
    if (this.pos.y <= floor) { this.pos.y = floor; this.land(dt); }
    world.collide(this.pos, this.r, ({ normal, depth }) => {
      this.pos.addScaledVector(normal, depth);
      if (normal.y > 0.7) return this.land(dt);
      const v = this.vel.dot(normal); if (v < 0) this.vel.addScaledVector(normal, -v * 1.2);
    });
  }

  private land(dt: number) {
    this.impact = Math.max(this.impact, -this.vel.y);
    if (this.vel.y < 0) this.vel.y = 0;
    const grip = Math.exp(-8 * dt); this.vel.x *= grip; this.vel.z *= grip;
    this.resting = true;
  }
}
