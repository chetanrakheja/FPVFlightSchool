import type { Load } from '../sim/load';
import type { Prop, V3 } from '../sim/world';
import type { LessonRunner } from './runner';
import type { Step } from './types';

type DropStep = Extract<Step, { kind: 'drop' }>;
/** Half the width of a crate for the tower. A crate stays up when its middle is over the crate below. */
export const HALF = 0.7;

/** The next crate goes on top of the last one, where that one really stands. A crooked crate does not make the next one unfair. */
export function onTop(run: LessonRunner, s: DropStep): DropStep {
  const l = run.placed.at(-1);
  if (!s.stack || !l) return s;
  const at: V3 = [l.pos.x, l.pos.y + l.r, l.pos.z];
  return { ...s, at, high: Math.max(s.high ?? 0, at[1] + 3.4) };
}
const solid = (l: Load): Prop => ({ t: 'box', p: l.pos.toArray(), s: [2 * HALF, 2 * l.r, 2 * HALF], m: 'wood' });
/** Crates in the tower are solid and stay where they are, for the next crate and for the drone. */
export const settle = (run: LessonRunner) => run.world.setLoose(run.placed.map(solid));
/** Why a crate did not stay up. */
export const slipped = (off: number, first: boolean) => first
  ? `It landed ${off.toFixed(1)} m from the middle, outside the ring. The crate is back on your line.`
  : `It slid off the tower. The tower still stands, and the crate is back on your line.`;
