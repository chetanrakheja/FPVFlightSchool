/** What High graphics add. Each one can be shown alone, for pictures that compare them: `?test&fx=light,water`. */
export const EFFECTS = ['light', 'water', 'haze', 'grade', 'surface', 'mountain', 'clouds'] as const;
export type Effect = (typeof EFFECTS)[number];
/** Low keeps only what costs next to nothing: a few sums for each dot, and no extra drawing. */
const CHEAP: Effect[] = ['haze', 'grade'];

/** The effects for a quality. `only` is the list from the address, for tests: names with commas, or 'none'. */
export function effectsFor(high: boolean, only: string | null = null): Set<Effect> {
  const wanted = only === null ? null : only.split(',');
  return new Set((high ? [...EFFECTS] : CHEAP).filter((e) => !wanted || wanted.includes(e)));
}
