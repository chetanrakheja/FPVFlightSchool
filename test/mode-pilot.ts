import { Vector3 } from 'three';
import type { LessonRunner } from '../src/lessons/runner';
import type { Step } from '../src/lessons/types';
import type { ModeFlight } from '../src/modes/types';
import { Drone, STEP } from '../src/sim/drone';
import { DemoPilot } from '../src/sim/pilot';
import type { V3, World } from '../src/sim/world';

export const idle = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
export const battery = () => { const d = new Drone(); d.batteryOn = true; return d; };
/** Would a ball of this size touch something here? */
export const hits = (w: World, p: Vector3, r: number) => { let hit = p.y - r < w.heightAt(p.x, p.z); if (!hit) w.collide(p, r, () => { hit = true; }); return hit; };

/** Flies a challenge with the sticks of the demo pilot: to a place, or down on to a pad. */
export class ModePilot {
  private readonly pilot = new DemoPilot(); private readonly run;
  constructor(readonly f: ModeFlight) { this.run = { drone: f.drone, world: f.world, index: 0, crashes: 0, retries: 0, lesson: {}, step: { kind: 'arm', text: '' } as Step }; }
  private tick(step: Step) {
    const d = this.f.drone; if (step.kind !== this.run.step.kind) this.run.index++; this.run.step = step;
    const s = this.pilot.fly(this.run as unknown as LessonRunner, STEP); if (this.pilot.wantArm === false) d.disarm();
    this.f.tick(s);
  }
  /** One step of flight towards a point. */
  go(at: V3, pace = 5, look?: V3) { const d = this.f.drone; if (!d.armed && !d.crashed) d.arm(0); this.tick({ kind: 'hover', text: '', at, r: 1, tall: 1, hold: 1, pace, look: look && { at: look, within: 180 } as never }); }
  /** One step of a landing that ends with the motors off. */
  land(x: number, z: number, pace = 5) { this.tick({ kind: 'charge', text: '', at: [x, z], r: 1.3, to: 1, pace }); }
  /** Fly to a point and stop when it is near. Returns false when time is up. */
  reach(at: V3, near = 0.3, pace = 5, seconds = 60) {
    const to = new Vector3(...at);
    for (let t = 0; t < seconds && !this.f.result; t += STEP) { this.go(at, pace); if (this.f.drone.pos.distanceTo(to) < near) return true; }
    return false;
  }
}
