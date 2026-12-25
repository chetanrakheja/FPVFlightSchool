import { expect, it } from 'vitest';
import { medal, targets } from '../src/race/medals';
import { LapPilot } from '../src/race/autopilot';
import { builtIns, courseMap, type Course } from '../src/race/course';
import { dailyCourse } from '../src/race/daily';
import { FreeFlight } from '../src/race/free';
import { Drone, DRONES } from '../src/sim/drone';

function lap(c: Course, pace: number) {
  const map = courseMap(c), d = new Drone(DRONES[c.drone ?? 'trainer']), f = new FreeFlight(map, c, d), pilot = new LapPilot(map, d, pace);
  while (!f.laps!.last && !d.crashed && d.time < 180) f.tick(pilot.fly(f.laps!.gate));
  return f.laps!.last ?? Infinity;
}

it.each(builtIns())('calm, steady and quick laps on $name', (c) => {
  const times = (c.drone === 'whoop' ? [1.6, 2, 3] : [3, 5, 8]).map((v) => lap(c, v));
  if (process.env.MEASURE) console.log(c.name, times, targets(c));
  expect(times.map((t) => medal(c, t))).toEqual(['Bronze', 'Silver', 'Gold']);
  const t = targets(c);
  expect(medal(c, t.Gold)).toBe('Gold'); expect(medal(c, t.Silver)).toBe('Silver');
  expect(medal(c, t.Bronze)).toBe('Bronze'); expect(medal(c, t.Bronze + 0.01)).toBeUndefined();
  expect(medal(c)).toBeUndefined(); expect(targets(structuredClone(c))).toEqual(t);
});

it('quick clean laps can win gold on most daily courses', () => {
  let gold = 0, silver = 0;
  for (let i = 1; i <= 30; i++) {
    const c = dailyCourse('2026-12-' + String(i).padStart(2, '0'));
    if (medal(c, lap(c, 8)) === 'Gold') gold++;
    if (medal(c, lap(c, 5.5)) === 'Silver') silver++;
  }
  if (process.env.MEASURE) console.log({ gold, silver });
  expect(gold).toBeGreaterThanOrEqual(24); expect(silver).toBeGreaterThanOrEqual(27);
}, 60000);
