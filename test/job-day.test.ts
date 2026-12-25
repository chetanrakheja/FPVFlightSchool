import { expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { jobOfDay } from '../src/progress/day';

it('keeps a stable rotation across 90 days, skipping missing jobs', () => {
  for (const jobs of [ACTIVITIES, [{ id: 'pickup' }, { id: 'coins' }, { id: 'orbit' }]]) {
    let last = '';
    const seen = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const day = new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10);
      const job = jobOfDay(day, jobs)!;
      expect(jobs).toContain(job); expect(job.id).not.toBe(last);
      expect(jobOfDay(day, [...jobs].reverse())).toBe(job);
      seen.add(job.id); last = job.id;
    }
    expect(seen.size).toBeGreaterThan(1);
  }
  expect(jobOfDay('2026-12-25', [{ id: 'missing' }])).toBeUndefined();
});
