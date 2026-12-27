import { describe, expect, it } from 'vitest';
import { bestKey, canChoose, CHOICE, inAcro, modeFor } from '../src/lessons/acro';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { LessonRunner } from '../src/lessons/runner';
import { DemoPilot } from '../src/sim/pilot';
import { Drone, STEP } from '../src/sim/drone';
import type { Lesson } from '../src/lessons/types';

const by = (id: string) => ACTIVITIES.find((l) => l.id === id)!;
/** The demo pilot flies, and every line of coaching is written down. */
function said(l: Lesson, push = 0) {
  const d = new Drone(), r = new LessonRunner(l, d), p = new DemoPilot(), lines = new Set<string>();
  while (!r.done && r.time < 200) { const s = { ...p.fly(r, STEP) }; if (push) s.roll += push * Math.sin(r.time * 3); if (p.wantArm === true && !d.armed) d.arm(s.throttle); if (p.wantArm === false) d.disarm(); d.step(STEP, s, r.world); r.update(STEP, s); lines.add(r.coach); }
  return { r, lines: [...lines] };
}

describe('choosing the flight mode of a game', () => {
  it('is only for the five games, and self-level is the usual one', () => {
    expect(CHOICE.map((id) => by(id).title)).toEqual(['Coin rush', 'Pop the balloons', 'River gold', 'Slalom', 'Limbo']);
    for (const l of [...LESSONS, ...ACTIVITIES]) { expect(modeFor(l, {})).toBe(l.mode); expect(modeFor(l, { [l.id]: 'acro' })).toBe(canChoose(l) ? 'acro' : l.mode); expect(modeFor(l, { [l.id]: 'nonsense' })).toBe(l.mode); }
  });
  it('keeps best times apart, and old ones where they were', () => { const l = by('coins'); expect([bestKey(l, 'angle'), bestKey(l, 'horizon'), bestKey(l, 'acro')]).toEqual(['coins', 'coins:horizon', 'coins:acro']); });
  it.each(CHOICE.flatMap((id) => (['horizon', 'acro'] as const).map((m) => [id, m] as const)))('%s can be won in %s with sticks alone', (id, mode) => {
    const { r } = said({ ...by(id), mode }); expect([r.done, r.crashes, r.retries]).toEqual([true, 0, 0]); expect(r.time).toBeLessThan(by(id).par * 0.8);
  }, 30000);
});

describe('coaching in acro', () => {
  it.each(CHOICE)('%s: never says to push the right stick, as in self-level', (id) => {
    const tokens = /\{[pr][+-]\}/i, acro = said({ ...by(id), mode: 'acro' }, 0.25).lines;
    expect(acro.filter((t) => tokens.test(t))).toEqual([]); expect(acro.some((t) => /lean/.test(t)), acro.join('|')).toBe(true);
    expect(said(by(id), 0.25).lines.some((t) => tokens.test(t))).toBe(true);
  }, 30000);
  it('says which way to lean, then to hold it, and warns about too much', () => {
    const d = new Drone(), lean = (roll: number) => d.pose(0, 0, (-roll * Math.PI) / 180);
    lean(0); expect(inAcro('The coin is to the drone\'s right. {R+} gently.', d)).toBe('The coin is to the drone\'s right. Lean a little right.'); expect(inAcro('Slow down: {p-} for a moment.', d)).toBe('Slow down: lean a little back.');
    lean(20); expect(inAcro('{R+} gently.', d)).toBe('Hold this lean.'); expect(inAcro('{R-} gently.', d)).toBe('Lean a little left.');
    lean(60); expect(inAcro('{R+} gently.', d)).toMatch(/back to level/); expect(inAcro('Too low. {T+} a little.', d)).toBe('Too low. {T+} a little.');
  });
  it('acro lessons follow the same rule', () => { for (const id of ['acrohover', 'acroforward']) expect(said(LESSONS.find((l) => l.id === id)!, 0.2).lines.join()).not.toMatch(/\{[pr][+-]\}/i); }, 30000);
});
