import { expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { builtIn, builtIns } from '../src/race/course';
import { CupFlight, firstRound, laps, LEVELS, nextRound, order, prepare, type Cup, type Place } from '../src/race/cup';
import { dailyCourse } from '../src/race/daily';
import { Drone, STEP } from '../src/sim/drone';

function ready(c: Cup) {
  const g = prepare(c); let r = g.next(); expect(r.done).toBe(false);
  while (!r.done) r = g.next();
  expect(r.value, c.course.id + c.level).toBeTruthy();
  return r.value!;
}
const start = firstRound(builtIn('race')!, 'Easy');
const row = (id: number, passes: number, distance: number, time: number | null = null): Place => ({ id, passes, distance, time });
it('sorts by finish, gates, distance, then start number and drops just the last', () => {
  const list = order([row(2, 1, 3), row(3, 0, 1), row(1, 1, 3), row(0, 1, 2)]);
  expect(list.map((p) => p.id)).toEqual([0, 1, 2, 3]);
  const second = nextRound(start, list)!; expect(second.rivals).toEqual([1, 2]);
  const final = nextRound(second, list.slice(0, 3))!; expect(final.rivals).toEqual([1]); expect(laps(final)).toBe(2);
  expect(nextRound(final, list.slice(0, 2))).toBeNull(); expect(nextRound(start, list.reverse())).toBeNull();
  expect(order([row(1, 11, 0, 9), row(0, 11, 0, 9), row(2, 11, 0, 8)]).map((p) => p.id)).toEqual([2, 0, 1]);
});
it('repeats the same flights and eliminates an idle pilot at the last finish', () => {
  const a = ready(start); expect(ready(start)).toEqual(a);
  const d = new Drone(), f = new CupFlight(start, a, d), idle = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  while (f.waiting) f.tick(idle);
  expect(d.time).toBe(0); expect(f.time).toBe(0);
  for (let i = 0; i < 300 / STEP && !f.result; i++) f.tick(idle);
  expect(f.result!.at(-1)!.id).toBe(0); expect(f.time).toBe(Math.max(...a.map((r) => r.flight.time)));
});
it('returns to the last gate after a crash and keeps the clock running', () => {
  const d = new Drone(), f = new CupFlight(start, ready(start), d), p = new LapPilot(f.map, d);
  while (f.passes < 3 && !f.result) f.tick(p.fly(f.laps!.gate));
  const before = f.time; d.crashed = true;
  for (let i = 0; i < 2 / STEP; i++) f.tick(p.fly(f.laps!.gate));
  expect(f.time - before).toBeCloseTo(2); expect(f.passes).toBe(3); expect(f.crashes).toBe(1); expect(d.pos.toArray()).toEqual(f.laps!.gates[2].at);
});
const tracks = [...builtIns(), ...Array.from({ length: 10 }, (_, i) => dailyCourse('2026-12-2' + i))];
it.each(tracks)('flies every round at every level on $id', (course) => {
  for (const level of LEVELS) {
    let c: Cup | null = firstRound(course, level);
    while (c) {
      const rivals = ready(c);
      for (const r of rivals) expect(r.flight.splits).toHaveLength(course.gates.length * laps(c) + 1);
      const byTime = order(rivals.map((r) => row(r.id, r.flight.splits.length, 0, r.flight.time)));
      c = nextRound(c, [row(0, 0, 0), ...byTime]);
    }
  }
}, 60000);
