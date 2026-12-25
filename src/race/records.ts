import { save, store } from '../store';
import type { Course } from './course';
import { dailyCourse, dayText, daysInRow, flown, isDaily } from './daily';
import { dropGhosts, loadGhost, saveGhost, type Ghost } from './ghost';

export interface LapResult { best: boolean; before?: number; /** The ghost to fly against from now on. */ ghost: Ghost | null }
/** Best laps are kept for each course by its id. The race track still uses the name it always had. */
export function recordLap(c: Course, time: number, lap: Ghost, rival: Ghost | null = loadGhost(c.id)): LapResult {
  const before = store.laps[c.id], best = !before || time < before;
  if (best) { store.laps[c.id] = time; save(); }
  // A best lap from before ghosts existed has none, so the first lap flown now becomes the ghost.
  if (rival && rival.time <= time) return { best, before, ghost: rival };
  saveGhost(c.id, lap); return { best, before, ghost: lap };
}
/** Keep a finished score. True when it is a new best. */
export function recordTricks(of: string[], score: number): boolean {
  const best = score > store.tricks.best; if (best) { store.tricks.best = score; store.tricks.of = [...of]; } save(); return best;
}
/** Count one trick. True the first time ever. */
export function countTrick(id: string): boolean { const c = store.tricks.count; c[id] = (c[id] ?? 0) + 1; save(); return c[id] === 1; }
let made: { day: string; course: Course } | null = null;
export function today(): Course { const day = dayText(); if (made?.day !== day) made = { day, course: dailyCourse(day) }; return made.course; }
export const streak = () => daysInRow(store.streak, dayText());
/** A finished lap of a day's course. Returns the days in a row when this is the first one that day. */
export function countDay(c: Course): number | null {
  if (!isDaily(c.id)) return null;
  const s = flown(store.streak, c.id.slice(4)); if (s === store.streak) return null;
  store.streak = s; save(); return s.run;
}
/** Laps and ghosts of earlier days are of no more use. */
export function tidy() {
  const now = today().id, old = (id: string) => isDaily(id) && id !== now, gone = Object.keys(store.laps).filter(old);
  if (gone.length) { for (const id of gone) delete store.laps[id]; save(); }
  dropGhosts(old);
}
export const bestLap = (c: Course): number | undefined => store.laps[c.id];
/** "0.42 s ahead", as pilots say it. */
export const versus = (a: number) => (Math.abs(a) < 0.005 ? 'level' : `${Math.abs(a).toFixed(2)} s ${a > 0 ? 'ahead' : 'behind'}`);
export const seconds = (t: number) => (t < 60 ? `${t.toFixed(2)} s` : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);
