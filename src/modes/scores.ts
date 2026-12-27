import { save, store } from '../store';

/** Best scores of the modes, under a name such as `roulette`. */
export const bestScore = (id: string): number | null => store.scores[id] ?? null;
/** Keep a score if it is better. Returns true for a new best. */
export function recordScore(id: string, value: number, lower = false): boolean {
  const b = bestScore(id), better = b === null || (lower ? value < b : value > b);
  if (better) { store.scores[id] = value; save(); }
  return better;
}
