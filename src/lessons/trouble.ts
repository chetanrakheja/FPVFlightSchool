import { MathUtils } from 'three';
import type { Drone } from '../sim/drone';
import { headingVec } from '../sim/world';
import type { LessonRunner } from './runner';

/** Something that goes wrong during a step. Used by the emergency drills. */
export interface Trouble {
  /** Seconds into the step before it starts. Without this it is there from the beginning. */
  after?: number;
  /** A motor loses power: 1 is on the left, -1 on the right. The drone pulls to that side. */
  motor?: 1 | -1;
  /** A sudden gust, in m/s, for some seconds. */
  gust?: { x: number; z: number; lasts: number };
  /** Seconds without a picture from the camera. */
  blind?: number;
  /** Said at the moment it starts. */
  say?: string;
}

/** Sets the drone and the picture for this moment of the step. Only drills call it, so other flights stay exactly as they are. */
export function trouble(run: LessonRunner, dt = 0) {
  const s = run.step.trouble, d = run.drone, w = run.lesson.wind, t = run.stepTime - (s?.after ?? 0);
  d.weak = s?.motor ? s.motor * (s.after ? MathUtils.clamp(t / 0.6, 0, 1) : 1) : 0;
  const g = s?.gust, k = g ? MathUtils.smoothstep(t, 0, 0.4) * (1 - MathUtils.smoothstep(t, g.lasts, g.lasts + 0.8)) : 0;
  d.wind.set((w?.x ?? 0) + (g?.x ?? 0) * k, 0, (w?.z ?? 0) + (g?.z ?? 0) * k);
  run.blind = !!s?.blind && t > 0 && t < s.blind;
  if (s?.say && t > 0 && t - dt <= 0) run.tell(s.say);
}

/** With a weak motor, hands off the sticks is never right in the air: ask for the small push that holds the drone still over `at`. */
export function against(text: string, d: Drone, at: { x: number; z: number }): string {
  if (d.onGround || /\{[tp][+-]\}/i.test(text)) return text;
  // Measured to the side away from the pull: how far the target is, and how fast the drone goes there.
  const side = headingVec(d.heading + 90), way = Math.sign(d.weak), far = ((at.x - d.pos.x) * side.x + (at.z - d.pos.z) * side.z) * way, speed = (d.vel.x * side.x + d.vel.z * side.z) * way;
  if (speed > MathUtils.clamp(far * 0.5, -0.6, 0.8)) return 'Take a little of the push off. It drifts back by itself.';
  return `It pulls to the ${way > 0 ? 'left. {R+}' : 'right. {R-}'} a little.`;
}
