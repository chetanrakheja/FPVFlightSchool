import { describe, expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { bareWorld, cleanCourse, courseMap, courseStart, problems } from '../src/race/course';
import { dailyCourse, dayNumber, dayText, daysInRow, flown, roomy, STRICT, turn } from '../src/race/daily';
import { FreeFlight } from '../src/race/free';
import { Drone } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';

const dayAfter = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const days = Array.from({ length: 90 }, (_, i) => dayAfter('2026-12-20', i));

describe('the course of the day', () => {
  it.each(days)('%s can be flown by the demo pilot without a crash or a missed gate', (day) => {
    const c = dailyCourse(day), m = courseMap(c), d = new Drone(), log: string[] = [], f = new FreeFlight(m, c, d, (e) => log.push(e.t)), p = new LapPilot(m, d);
    while (d.time < 150 && !log.includes('lap') && !log.includes('crash')) f.tick(p.fly(f.laps!.gate));
    expect(log.filter((t) => t !== 'gate' && t !== 'start'), `${c.map} ${c.name}`).toEqual(['lap']);
    expect(c.gates.length).toBeGreaterThanOrEqual(7); expect(c.gates.length).toBeLessThanOrEqual(10); expect(problems(bareWorld(c.map), c.gates)).toEqual([]);
    c.gates.forEach((g, i) => { const o = c.gates[(i + 1) % c.gates.length], far = Math.hypot(o.at[0] - g.at[0], o.at[2] - g.at[2]); expect(far).toBeGreaterThan(9); expect(far).toBeLessThan(40); expect(Math.abs(turn(g.heading, o.heading))).toBeLessThanOrEqual(80); });
    expect(courseStart(c)).not.toBe(getMap(c.map).start); expect(cleanCourse(c)?.gates).toEqual(c.gates);
  });
  it('is the same every time, and different every day', () => {
    expect(dailyCourse(days[7])).toEqual(dailyCourse(days[7])); expect(new Set(days.map((d) => JSON.stringify(dailyCourse(d).gates))).size).toBe(days.length);
    for (let i = 1; i < days.length; i++) expect(dailyCourse(days[i]).map).not.toBe(dailyCourse(days[i - 1]).map);
  });
  it('is the course everybody else has: these must never change', () => {
    const c = dailyCourse('2026-12-25'); expect([c.id, c.name, c.map, c.gates.length]).toMatchInlineSnapshot(`
      [
        "day-2026-12-25",
        "Morning Peacock",
        "valley",
        9,
      ]
    `); expect(c.gates.map((g) => [...g.at, g.heading])).toMatchInlineSnapshot(`
      [
        [
          -9.1,
          2,
          -17.3,
          323,
        ],
        [
          -12.2,
          -0.5,
          -31.6,
          18,
        ],
        [
          -1.1,
          -1,
          -41.5,
          74,
        ],
        [
          13.8,
          0.1,
          -40.4,
          114,
        ],
        [
          23.5,
          0.8,
          -29,
          165,
        ],
        [
          25.6,
          0.2,
          -14,
          174,
        ],
        [
          22.5,
          2.4,
          0.6,
          218,
        ],
        [
          9.4,
          5.8,
          5.2,
          285,
        ],
        [
          -1.4,
          5.4,
          -4.8,
          334,
        ],
      ]
    `);
  });
  it('from the middle of January 2027, every course starts on level ground and has room round each gate', () => {
    for (let i = 0; i < 120; i++) { const c = dailyCourse(dayAfter(STRICT, i)); expect(roomy(c, bareWorld(c.map)), `${c.id} ${c.map}`).toBe(true); }
  });
  it('works in any year', () => { for (const d of ['2024-02-29', '2027-06-01', '2031-08-15', '2040-01-26', '2099-12-31']) expect(dailyCourse(d).gates.length).toBeGreaterThan(6); });
});

describe('days in a row', () => {
  const fly = (...l: string[]) => l.reduce(flown, { last: '', run: 0, best: 0 });
  it('uses the date on the wall', () => { expect(dayText(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05'); expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1); });
  it('counts days, not laps', () => { expect(fly('2026-12-30', '2026-12-30', '2026-12-31', '2027-01-01')).toEqual({ last: '2027-01-01', run: 3, best: 3 }); });
  it('a missed day starts again, and the best run is kept', () => { expect(fly('2026-03-01', '2026-03-02', '2026-03-04')).toEqual({ last: '2026-03-04', run: 1, best: 2 }); });
  it('is still alive the day after, and gone the day after that', () => { const s = fly('2026-03-01', '2026-03-02'); expect(['2026-03-02', '2026-03-03', '2026-03-04'].map((d) => daysInRow(s, d))).toEqual([2, 2, 0]); });
  it('turning the clock back changes nothing', () => { const s = fly('2026-03-05'); expect(flown(s, '2026-03-04')).toBe(s); });
});
