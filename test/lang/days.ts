import { dailyCourse } from '../../src/race/daily';
/** The names of the courses of some days. */
export const FIRST_WORDS = Array.from({ length: 8 }, (_, i) => dailyCourse(`2026-12-${10 + i}`).name);
