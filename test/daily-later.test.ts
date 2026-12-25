import { describe, expect, it } from 'vitest';
import { bareWorld } from '../src/race/course';
import { dailyCourse, roomy, STRICT } from '../src/race/daily';

const dayAfter = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const made = new Map<number, ReturnType<typeof dailyCourse>>();
const course = (i: number) => { let c = made.get(i); if (!c) made.set(i, (c = dailyCourse(dayAfter(STRICT, i)))); return c; };

// Ten days at a time, so that a slow computer has time for each part.
describe('from the middle of January 2027', () => {
  it.each(Array.from({ length: 12 }, (_, k) => k * 10))('every course starts on level ground, has room round each gate and moves to another map: days %i and on', (from) => {
    for (let i = from; i < from + 10; i++) { const c = course(i); expect(roomy(c, bareWorld(c.map)), `${c.id} ${c.map}`).toBe(true); if (i) expect(c.map).not.toBe(course(i - 1).map); }
  }, 30000);
  it('the later maps take their turn', () => {
    const maps = Array.from({ length: 120 }, (_, i) => course(i).map);
    for (const m of ['stadium', 'fort', 'railway']) expect(maps.filter((x) => x === m).length, m).toBeGreaterThan(5);
  }, 60000);
});
