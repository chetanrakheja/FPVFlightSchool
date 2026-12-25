import { expect, it } from 'vitest';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { deliveries, drops, pilotLog } from '../src/progress/log';
import { TRICKS } from '../src/race/tricks';
import { store } from '../src/store';

it('counts earlier stars, laps, tricks and deliveries without changing the save', () => {
  const s = { ...store, stars: { takeoff: 2, roof: 3 }, laps: { race: 25 }, tricks: { ...store.tricks, count: { roll: 3 } } };
  const before = structuredClone(s), l = pilotLog(s);
  expect(l.badges.filter((b) => b.earned).map((b) => b.id)).toEqual(['solo', 'work', 'lap', 'silver', 'trick']);
  expect(l.medals.race).toBe('Gold'); expect(l.tricks).toBe(1); expect(deliveries(s)).toBe(2);
  expect(drops(ACTIVITIES.find((a) => a.id === 'roof')!)).toBe(2); expect(s).toEqual(before);
});
it('keeps a badge even after a new job is added', () => {
  const b = pilotLog({ ...store, badges: ['jobs'] }).badges.find((b) => b.id === 'jobs')!;
  expect(b.earned).toBe(true); expect(b.goal).toBe(ACTIVITIES.length);
});
it('has a reachable top rank, unique badges and distinct days', () => {
  expect(pilotLog(store).rank).toBe('New pilot');
  const all = { ...store, deliveries: 10, medals: { a: 'Gold', b: 'Gold', c: 'Gold' }, stars: Object.fromEntries([...LESSONS, ...ACTIVITIES].map((l) => [l.id, 3])),
    tricks: { ...store.tricks, count: Object.fromEntries(TRICKS.map((t) => [t.id, 1])) }, streak: { ...store.streak, best: 3 },
    cup: { Easy: 1, Medium: 1, Hard: 1 }, jobDays: ['2026-01-01', '2026-01-01', '2026-01-02'] };
  const l = pilotLog(all); expect(l.earned).toBe(l.badges.length - 1); expect(l.next).toContain('1 more badge');
  all.jobDays.push('2026-01-05'); const master = pilotLog(all);
  expect(master.rank).toBe('Master pilot'); expect(master.earned).toBe(new Set(master.badges.map((b) => b.id)).size);
});
