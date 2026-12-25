import { save, store } from '../store';
import type { Course } from './course';
import { loadGhost, saveGhost, type Ghost } from './ghost';

export interface LapResult { best: boolean; before?: number; /** The ghost to fly against from now on. */ ghost: Ghost | null }
/** Best laps are kept for each course by its id. The race track still uses the name it always had. */
export function recordLap(c: Course, time: number, lap: Ghost, rival: Ghost | null = loadGhost(c.id)): LapResult {
  const before = store.laps[c.id], best = !before || time < before;
  if (best) { store.laps[c.id] = time; save(); }
  // A best lap from before ghosts existed has none, so the first lap flown now becomes the ghost.
  if (rival && rival.time <= time) return { best, before, ghost: rival };
  saveGhost(c.id, lap); return { best, before, ghost: lap };
}
export const bestLap = (c: Course): number | undefined => store.laps[c.id];
/** "0.42 s ahead", as pilots say it. */
export const versus = (a: number) => (Math.abs(a) < 0.005 ? 'level' : `${Math.abs(a).toFixed(2)} s ${a > 0 ? 'ahead' : 'behind'}`);
export const seconds = (t: number) => (t < 60 ? `${t.toFixed(2)} s` : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);
