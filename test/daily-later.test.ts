import { expect, it } from 'vitest';
import { bareWorld } from '../src/race/course';
import { dailyCourse, roomy, STRICT } from '../src/race/daily';

const dayAfter = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
it('from the middle of January 2027, every course starts on level ground and has room round each gate', () => {
  const maps: string[] = [];
  for (let i = 0; i < 120; i++) { const c = dailyCourse(dayAfter(STRICT, i)); expect(roomy(c, bareWorld(c.map)), `${c.id} ${c.map}`).toBe(true); if (i) expect(c.map).not.toBe(maps[i - 1]); maps.push(c.map); }
  for (const m of ['stadium', 'fort', 'railway']) expect(maps.filter((x) => x === m).length, m).toBeGreaterThan(5);
});
