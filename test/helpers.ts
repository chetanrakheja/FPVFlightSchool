import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/lessons/curriculum';
import { Drone, STEP } from '../src/sim/drone';
import { RATE_PRESETS } from '../src/sim/rates';
import { DemoPilot } from '../src/sim/pilot';
import { LessonRunner } from '../src/lessons/runner';
import type { Lesson } from '../src/lessons/types';

/** Fly a lesson with the demo pilot, using only sticks and the arm switch. */
export function flyLesson(lesson: Lesson, rates: keyof typeof RATE_PRESETS = 'gentle', maxSeconds = 240) {
  const drone = new Drone(); drone.rates = structuredClone(RATE_PRESETS[rates].rates);
  const log: string[] = [];
  const run: LessonRunner = new LessonRunner(lesson, drone, (e) =>
    log.push(`${run?.time.toFixed(1)}s ${e} step=${run?.index} gate=${run?.gateIndex} at=${drone.pos.toArray().map((v) => v.toFixed(1))} v=${drone.speed.toFixed(1)}`));
  const pilot = new DemoPilot();
  while (!run.done && run.time < maxSeconds) {
    const s = pilot.fly(run, STEP);
    if (pilot.wantArm === true && !drone.armed) drone.arm(s.throttle);
    if (pilot.wantArm === false) drone.disarm();
    drone.step(STEP, s, run.world);
    run.update(STEP, s);
  }
  return { run, drone, log };
}

/** The lesson suite is split over two files so they run at the same time. */
export function lessonSuite(half: 0 | 1) {
  describe('every lesson can be finished with sticks alone', () => {
    it.each(LESSONS.filter((_, i) => i % 2 === half).map((l) => [l.id, l] as const))('%s', (_id, lesson) => {
      const { run, log } = flyLesson(lesson);
      expect(run.done, log.join('\n') + `\ncoach: ${run.coach}`).toBe(true);
      expect(run.crashes, log.join('\n')).toBe(0);
      expect(run.retries, log.join('\n')).toBe(0);
      expect(run.time, 'par time must be reachable').toBeLessThan(lesson.par * 0.8);
    }, 60000);
  });
}
