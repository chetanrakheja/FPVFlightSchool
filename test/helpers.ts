import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/lessons/curriculum';
import { Drone, holdThrottle, STEP, type Sticks } from '../src/sim/drone';
import { RATE_PRESETS } from '../src/sim/rates';
import { DemoPilot } from '../src/sim/pilot';
import { LessonRunner } from '../src/lessons/runner';
import type { Lesson } from '../src/lessons/types';

/** Fly a lesson with the demo pilot, using only sticks, the arm switch and the release control. */
export function flyLesson(lesson: Lesson, rates: keyof typeof RATE_PRESETS = 'gentle', maxSeconds = 240) {
  const drone = new Drone(); drone.rates = structuredClone(RATE_PRESETS[rates].rates);
  const log: string[] = [];
  const run: LessonRunner = new LessonRunner(lesson, drone, (e) =>
    log.push(`${run?.time.toFixed(1)}s ${e} step=${run?.index} gate=${run?.gateIndex} at=${drone.pos.toArray().map((v) => v.toFixed(1))} v=${drone.speed.toFixed(1)}`));
  const pilot = new DemoPilot();
  while (!run.done && run.time < maxSeconds && run.crashes < 9) {
    const s = pilot.fly(run, STEP);
    if (pilot.wantArm === true && !drone.armed) drone.arm(s.throttle);
    if (pilot.wantArm === false) drone.disarm();
    if (pilot.wantRelease) run.release();
    drone.step(STEP, s, run.world);
    run.update(STEP, s);
  }
  return { run, drone, log };
}

/** The suite is split over several files so they run at the same time. */
export function lessonSuite(half: 0 | 1, all: Lesson[] = LESSONS) {
  describe('every lesson can be finished with sticks alone', () => {
    it.each(all.filter((_, i) => i % 2 === half).map((l) => [l.id, l] as const))('%s', (_id, lesson) => {
      const { run, log } = flyLesson(lesson);
      expect(run.done, log.join('\n') + `\ncoach: ${run.coach}`).toBe(true);
      expect(run.crashes, log.join('\n')).toBe(0);
      expect(run.retries, log.join('\n')).toBe(0);
      expect(run.time, 'par time must be reachable').toBeLessThan(lesson.par * 0.8);
    }, 60000);
  });
}

/** Somebody who has never flown: reads the coaching line every quarter second and does exactly that, nothing else. */
export function novice(lesson: Lesson, seed: number, seconds = 150) {
  const d = new Drone(), run = new LessonRunner(lesson, d); run.restThrottle = 0.4; run.reach = 0.6;
  const s: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, said = new Set<string>();
  let push = 0, wait = 0;
  while (!run.done && run.time < seconds && run.crashes < 9) {
    if ((wait -= STEP) <= 0) {
      wait = 0.25;
      const st = run.step, line = st.kind === 'stick' || st.kind === 'arm' ? st.text : run.coach;
      said.add(line);
      const t = [...line.matchAll(/\{(\w+[+-]?)\}/g)].map((m) => m[1].toLowerCase());
      const on = (k: string) => (t.includes(`${k}+`) ? 1 : t.includes(`${k}-`) ? -1 : 0);
      const big = st.kind === 'stick' ? 1 : 0.3;
      s.roll = on('r') * big; s.pitch = on('p') * big; s.yaw = on('y') * (st.kind === 'stick' ? 1 : 0.35); push = on('t') * (st.kind === 'stick' ? 1 : 0.22);
      if (t.includes('arm') && !d.armed) d.arm(0);
      if (t.includes('disarm')) d.disarm();
      if (t.includes('release')) run.release();
      // Real beginners also bump the sticks.
      if (seed && Math.sin(run.time * 7.3 + seed) > 0.97) s.roll += 0.4;
    }
    const h = lesson.bench ? 0.4 : holdThrottle(d);
    s.throttle = d.onGround && push <= 0 ? 0 : push >= 0 ? h + push * (1 - h) : h * (1 + push);
    d.step(STEP, s, run.world); run.update(STEP, s);
  }
  return { run, said: [...said] };
}
