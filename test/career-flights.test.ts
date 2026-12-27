import { expect, it } from 'vitest';
import { CONTRACTS, lessonOf } from '../src/career/contracts';
import { flyLesson } from './helpers';

/** The customer gets all that was agreed, with room to spare, so a person can do it too. */
it.each(CONTRACTS.map((c) => [c.id, c] as const))('the demo pilot can finish %s', (_id, c) => {
  const lesson = lessonOf(c), { run, drone, log } = flyLesson(lesson);
  expect(run.done, log.join('\n') + `\ncoach: ${run.coach}`).toBe(true);
  expect([run.crashes, run.retries], log.join('\n')).toEqual([0, 0]);
  expect(run.time).toBeLessThan(Math.min(c.within ?? Infinity, lesson.par) * 0.8);
  expect(drone.charge, 'battery left').toBeGreaterThan(0.15);
}, 60000);
