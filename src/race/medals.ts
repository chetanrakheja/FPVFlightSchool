import { DRONES } from '../sim/drone';
import type { Course } from './course';

export const MEDALS = ['Bronze', 'Silver', 'Gold'] as const;
export type Medal = typeof MEDALS[number];

/** One set of times per course, using its suggested drone. Changing drone cannot change an old medal.
 * A short leg between narrow gates takes longer per metre, especially indoors. */
export function targets({ gates, drone }: Pick<Course, 'gates' | 'drone'>) {
  let length = 0;
  for (let i = 0; i < gates.length; i++) {
    const a = gates[i], b = gates[(i + 1) % gates.length], [x, y, z] = a.at;
    const narrow = Math.max(0, 3 - Math.min(a.w, a.h));
    length += Math.hypot(x - b.at[0], y - b.at[1], z - b.at[2]) + narrow * (DRONES[drone ?? '']?.small ? 5 : 3);
  }
  const time = (speed: number) => Math.ceil(length / speed * 10) / 10;
  return { Bronze: time(2.8), Silver: time(4.45), Gold: time(6.2) };
}
export function medal(c: Course, lap?: number): Medal | undefined {
  if (!lap || lap <= 0) return;
  const t = targets(c);
  return lap <= t.Gold ? 'Gold' : lap <= t.Silver ? 'Silver' : lap <= t.Bronze ? 'Bronze' : undefined;
}
