import { Vector3 } from 'three';
import type { V3, World } from '../sim/world';

/** Metres of solid things that leave about a third of the signal. */
const SOFT = 3.2, STEP = 0.5;
/** Below this the picture is as good as gone. */
export const LOST = 0.2, WEAK = 0.45;
/** Seconds without a picture before the flight is given up. */
export const PATIENCE = 6;

/** Video signal, worked out from what really stands between the pilot and the drone. */
export class Signal {
  /** 0..1, following the real strength a little late, so the picture never jumps. */
  value = 1;
  /** Seconds in a row without a usable picture. */
  gone = 0;
  private aim = 1; private clock = 1;
  private readonly p = new Vector3();
  constructor(private readonly world: World, readonly from: V3) {}

  /** Strength at a place, 0..1. */
  at(x: number, y: number, z: number) {
    const [a, b, c] = this.from, n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b, z - c) / STEP)); let solid = 0;
    for (let i = 1; i < n; i++) {
      const t = i / n, p = this.p.set(a + (x - a) * t, b + (y - b) * t, c + (z - c) * t); let hit = p.y < this.world.heightAt(p.x, p.z);
      // The ball is half a step wide, so a thin wall cannot slip between two samples.
      if (!hit) this.world.collide(p, STEP / 2, () => { hit = true; });
      if (hit) solid += STEP;
    }
    return Math.exp(-solid / SOFT);
  }
  reset() { this.value = this.aim = 1; this.gone = 0; this.clock = 1; }
  update(dt: number, p: Vector3) {
    if ((this.clock += dt) >= 0.1) { this.clock = 0; this.aim = this.at(p.x, p.y, p.z); }
    this.value += (this.aim - this.value) * Math.min(1, dt / 0.5);
    this.gone = this.value < LOST ? this.gone + dt : 0;
  }
}
