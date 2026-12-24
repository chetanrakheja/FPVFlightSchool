import { expect, it } from 'vitest';
import { LESSONS } from '../src/lessons/curriculum';
import { flyLesson } from './helpers';

// The pilot may choose any rates in Settings, so the acro lessons must work with all of them.
const acro = LESSONS.filter((l) => l.mode === 'acro');
it.each(acro.flatMap((l) => (['betaflight', 'freestyle'] as const).map((r) => [l.id, r, l] as const)))('%s with %s rates', (_id, r, l) => {
  const { run, log } = flyLesson(l, r);
  expect(run.done && run.crashes === 0, log.join('\n') + run.coach).toBe(true);
}, 60000);
