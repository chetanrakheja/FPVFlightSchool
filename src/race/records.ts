import { save, store } from '../store';
import type { Course } from './course';

export interface LapResult { best: boolean; before?: number }
/** Best laps are kept for each course by its id. The race track still uses the name it always had. */
export function recordLap(c: Course, time: number): LapResult {
  const before = store.laps[c.id], best = !before || time < before;
  if (best) { store.laps[c.id] = time; save(); }
  return { best, before };
}
export const bestLap = (c: Course): number | undefined => store.laps[c.id];
export const seconds = (t: number) => (t < 60 ? `${t.toFixed(2)} s` : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);
