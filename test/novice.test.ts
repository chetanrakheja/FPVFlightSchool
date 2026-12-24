import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import type { Lesson } from '../src/lessons/types';
import { speak, type Hands } from '../src/lessons/words';
import { Drone, holdThrottle, STEP, type Sticks } from '../src/sim/drone';

/** Somebody who has never flown: reads the coaching line every quarter second and does exactly that, nothing else. */
function novice(lesson: Lesson, seed: number, seconds = 150) {
  const d = new Drone(), run = new LessonRunner(lesson, d); run.restThrottle = 0.4; run.reach = 0.6;
  const s: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, said = new Set<string>();
  let push = 0, wait = 0;
  while (!run.done && run.time < seconds) {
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
      // Real beginners also bump the sticks.
      if (seed && Math.sin(run.time * 7.3 + seed) > 0.97) s.roll += 0.4;
    }
    const h = lesson.bench ? 0.4 : holdThrottle(d);
    s.throttle = d.onGround && push <= 0 ? 0 : push >= 0 ? h + push * (1 - h) : h * (1 + push);
    d.step(STEP, s, run.world); run.update(STEP, s);
  }
  return { run, said: [...said] };
}

describe('a complete beginner can finish by following the coaching', () => {
  const ids = ['sticks', 'takeoff', 'hover', 'ladder', 'slide', 'nosein'];
  it.each(ids.flatMap((id) => [0, 1, 2].map((n) => [id, n] as const)))('%s (person %i)', (id, n) => {
    const { run, said } = novice(LESSONS.find((l) => l.id === id)!, n);
    expect(run.done, `stuck at step ${run.index} saying "${run.coach}"\nheard: ${said.join(' | ')}`).toBe(true);
    expect(run.crashes).toBe(0);
  });
});

describe('words match what the pilot is holding', () => {
  const hands = (o: Partial<Hands>): Hands => ({ source: 'controller', radio: true, mode: 2, armSwitch: true, ...o });
  it('names the right stick or key', () => {
    expect(speak('{T+}.', hands({}))).toBe('Push the left stick up.'); expect(speak('{T+}.', hands({ mode: 1 }))).toBe('Push the right stick up.');
    expect(speak('{p+}', hands({}))).toBe('push the right stick up'); expect(speak('{p+}', hands({ mode: 1 }))).toBe('push the left stick up');
    for (const mode of [1, 2] as const) { expect(speak('{y-}', hands({ mode }))).toBe('push the left stick left'); expect(speak('{r+}', hands({ mode }))).toBe('push the right stick right'); }
    expect(speak('{T+}', hands({ source: 'keyboard' }))).toBe('Hold W'); expect(speak('{Arm}', hands({ source: 'touch' }))).toBe('Tap Start motors');
  });
  it('leaves no unfinished token in any lesson, on any device', () => {
    for (const l of LESSONS) for (const s of l.steps) for (const t of [s.text, s.tip ?? '', ...Object.values(s.tipIn ?? {})])
      for (const source of ['controller', 'keyboard', 'touch'] as const) for (const mode of [1, 2] as const) for (const armSwitch of [true, false])
        expect(speak(t, hands({ source, mode, armSwitch })), l.id).not.toMatch(/[{}]|undefined/);
  });
});
