import type { FlightMode, Drone } from '../sim/drone';
import { headingVec } from '../sim/world';
import type { Lesson } from './types';

/** Games in which the pilot may choose the flight mode. Everything else flies in the mode of its lesson. */
export const CHOICE = ['coins', 'balloons', 'river', 'slalom', 'limbo'];
export const canChoose = (l: Lesson) => CHOICE.includes(l.id);
export const modeFor = (l: Lesson, chosen: Record<string, string>): FlightMode => {
  const m = chosen[l.id]; return canChoose(l) && (m === 'horizon' || m === 'acro') ? m : l.mode;
};
/** Best times are kept apart for each mode. The usual mode keeps the name it always had. */
export const bestKey = (l: Lesson, mode: FlightMode) => (mode === l.mode ? l.id : `${l.id}:${mode}`);

const WAY: Record<string, string> = { 'p+': 'forward', 'p-': 'back', 'r+': 'right', 'r-': 'left' };
/**
 * In self-level mode a push on the right stick is an angle, so "push it gently" is good advice. In acro it is a turning speed:
 * the same words would tip the drone over. So say which way to lean, and stop saying it once the drone leans that way.
 */
export function inAcro(text: string, d: Drone): string {
  if (!/\{[pr][+-]\}/i.test(text)) return text;
  if (d.up.y < 0.6) return 'It leans too far. Bring the horizon back to level.';
  const f = headingVec(d.heading), lean: Record<string, number> = { forward: d.up.x * f.x + d.up.z * f.z, right: -d.up.x * f.z + d.up.z * f.x };
  lean.back = -lean.forward; lean.left = -lean.right;
  return text.replace(/\{([pr][+-])\}( slowly| gently)?( for a moment| a little)?/gi, (t, k: string) => {
    const way = WAY[k.toLowerCase()], s = lean[way] > 0.26 ? 'hold this lean' : `lean a little ${way}`;
    return t[1] === t[1].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s;
  });
}
