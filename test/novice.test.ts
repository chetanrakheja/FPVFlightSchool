import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { speak, type Hands } from '../src/lessons/words';
import { novice } from './helpers';

describe('a complete beginner can finish by following the coaching', () => {
  const ids = ['sticks', 'takeoff', 'hover', 'ladder', 'slide', 'nosein'];
  it.each(ids.flatMap((id) => [0, 1, 2].map((n) => [id, n] as const)))('%s (person %i)', (id, n) => {
    const { run, said } = novice(LESSONS.find((l) => l.id === id)!, n);
    expect(run.done, `stuck at step ${run.index} saying "${run.coach}"\nheard: ${said.join(' | ')}`).toBe(true);
    expect(run.crashes).toBe(0);
  });
});

describe('a beginner can also do the jobs and games by following the coaching', () => {
  // Coin rush is a race against the clock, so it is left out on purpose.
  const ids = ACTIVITIES.map((l) => l.id).filter((id) => id !== 'coins'), gentle = ['pickup', 'medicine', 'roof', 'mapfield', 'spray', 'turbine', 'balloons', 'bullseye', 'orbit',
    'tracks', 'relay', 'trolley', 'stepwell', 'goats', 'slalom', 'limbo', 'football'];
  it.each(ids.flatMap((id) => [0, 1, 2].map((n) => [id, n] as const)))('%s (person %i)', (id, n) => {
    const { run, said } = novice(ACTIVITIES.find((l) => l.id === id)!, n, 420);
    expect(run.done, `stuck at step ${run.index} saying "${run.coach}"\nheard: ${said.join(' | ')}`).toBe(true);
    if (gentle.includes(id)) expect(run.crashes).toBe(0);
  }, 30000);
});

describe('words match what the pilot is holding', () => {
  const hands = (o: Partial<Hands>): Hands => ({ source: 'controller', radio: true, mode: 2, armSwitch: true, ...o });
  it('names the right stick or key', () => {
    expect(speak('{T+}.', hands({}))).toBe('Push the left stick up.'); expect(speak('{T+}.', hands({ mode: 1 }))).toBe('Push the right stick up.');
    expect(speak('{p+}', hands({}))).toBe('push the right stick up'); expect(speak('{p+}', hands({ mode: 1 }))).toBe('push the left stick up');
    for (const mode of [1, 2] as const) { expect(speak('{y-}', hands({ mode }))).toBe('push the left stick left'); expect(speak('{r+}', hands({ mode }))).toBe('push the right stick right'); }
    expect(speak('{T+}', hands({ source: 'keyboard' }))).toBe('Hold W'); expect(speak('{T-} slowly.', hands({ source: 'keyboard' }))).toBe('Tap S a few times.'); expect(speak('{T-} slowly.', hands({}))).toBe('Push the left stick down slowly.'); expect(speak('{Arm}', hands({ source: 'touch' }))).toBe('Tap Start motors');
    expect(speak('{release}', hands({ source: 'keyboard' }))).toBe('press E to let go'); expect(speak('{release}', hands({ source: 'touch' }))).toBe('tap Let go');
    expect(speak('{release}', hands({}))).toMatch(/by itself/); expect(speak('{release}', hands({ releaseSwitch: true }))).toMatch(/release switch/); expect(speak('{release}', hands({ radio: false, releaseSwitch: true }))).toMatch(/B or Circle/);
  });
  it('leaves no unfinished token in any lesson, on any device', () => {
    for (const l of [...LESSONS, ...ACTIVITIES]) for (const s of [...l.steps, ...l.brief.map((text) => ({ text, tip: '', tipIn: {} })), ...(l.watch ?? []).map((text) => ({ text, tip: '', tipIn: {} }))]) for (const t of [s.text, s.tip ?? '', ...Object.values((s.tipIn ?? {}) as Record<string, string>)])
      for (const source of ['controller', 'keyboard', 'touch'] as const) for (const mode of [1, 2] as const) for (const armSwitch of [true, false])
        expect(speak(t, hands({ source, mode, armSwitch })), l.id).not.toMatch(/[{}]|undefined/);
  });
});
