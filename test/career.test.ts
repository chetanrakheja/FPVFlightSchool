import { describe, expect, it } from 'vitest';
import { CONTRACTS, contract, droneOf, lessonOf, missionOf, terms } from '../src/career/contracts';
import { begin, buy, canFly, canRepair, COSTS, crash, finish, giveUp, ITEMS, LEVELS, levelOf, missing, next, payOf, repair, REPAIR, repairCost, restore, SHOP, type Career } from '../src/career/rules';
import { ACTIVITIES } from '../src/lessons/activities';
import { DRONES } from '../src/sim/drone';

/** Random numbers that are the same in every run. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
interface Hand { /** Chance to give up, to crash, and to be late. */ quits: number; crashes: number; late: number; /** Buys everything it can, and keeps no money for repairs. */ greedy?: boolean; easiest?: boolean }
const GOOD: Hand = { quits: 0.02, crashes: 0.1, late: 0.1 }, POOR: Hand = { quits: 0.4, crashes: 0.7, late: 0.6 }, HOPELESS: Hand = { quits: 1, crashes: 1, late: 1 };

function live(seed: number, flights: number, hand: Hand, each: (s: Career) => void = () => {}) {
  const s = begin(seed), r = dice(seed);
  while (s.flights < flights) {
    // Everything that is not a flight must come to an end.
    let n = next(s);
    for (let i = 0; n.do !== 'fly'; i++) { expect(i, 'a way on').toBeLessThan(9); expect(n.do === 'buy' ? buy(s, n.id) : repair(s, n.id)).toBe(true); n = next(s); }
    if (hand.greedy) for (const i of ITEMS) buy(s, i);
    let c = contract(n.id)!; if (hand.easiest) c = s.offers.map((o) => contract(o)!).filter((o) => canFly(s, o)).sort((a, b) => a.level - b.level || payOf(s, a) - payOf(s, b))[0];
    expect(canFly(s, c)).toBe(true);
    const crashes = r() < hand.crashes ? 1 + Math.floor(r() * 3) : 0; for (let i = 0; i < crashes; i++) crash(s, c);
    if (r() < hand.quits) giveUp(s, c); else finish(s, c, { time: r() < hand.late ? 999 : 10, crashes, restarts: 0 });
    expect(s.money).toBeGreaterThanOrEqual(0); expect(s.rep).toBeGreaterThanOrEqual(0); expect(s.rep).toBeLessThanOrEqual(100); expect(Number.isInteger(s.money)).toBe(true);
    each(s);
  }
  return s;
}

describe('contracts', () => {
  it('use missions and drones that exist, and ask for nothing twice', () => {
    expect(new Set(CONTRACTS.map((c) => c.id)).size).toBe(CONTRACTS.length);
    for (const c of CONTRACTS) { expect(ACTIVITIES, c.id).toContain(missionOf(c)); expect(DRONES[droneOf(c)], c.id).toBeDefined(); const l = missionOf(c); if (c.sky && l.wind) expect(lessonOf(c).wind, c.id).toEqual(l.wind); if (c.long) expect(l.battery, c.id).toBeUndefined(); }
  });
  it('never change the mission itself', () => { const was = JSON.stringify(ACTIVITIES); CONTRACTS.forEach(lessonOf); expect(JSON.stringify(ACTIVITIES)).toBe(was); expect(lessonOf(contract('village-map')!)).not.toBe(missionOf(contract('village-map')!)); });
  it('every thing in the shop is needed, and not before it is on sale', () => { for (const i of ITEMS) { const need = CONTRACTS.filter((c) => (i === 'battery' ? c.long : droneOf(c) === i)); expect(need.length, i).toBeGreaterThan(1); expect(Math.min(...need.map((c) => c.level)), i).toBe(SHOP[i].from); } });
  it('better customers pay better', () => { const mean = (n: number) => { const l = CONTRACTS.filter((c) => c.level === n); return l.reduce((a, c) => a + c.pay, 0) / l.length; }; for (let n = 2; n <= 5; n++) expect(mean(n)).toBeGreaterThan(mean(n - 1) * 1.3); });
  it('say what the customer wants', () => { expect(terms(contract('medicine-night')!)).toEqual(['Night', 'No crash or restart']); expect(terms(contract('spot-show')!)).toEqual([]); });
});

describe('one contract', () => {
  const s0 = () => begin(3), c = contract('medicine-fast')!, fine = { time: 60, crashes: 0, restarts: 0 };
  it('pays, costs a little, and lifts the reputation', () => { const s = s0(), r = finish(s, c, fine); expect(r.rows).toEqual([['Pay', 640], ['Charging and travel', -COSTS]]); expect(s.money).toBe(500 + 600); expect(r.rep).toBe(3); expect(s.offers).not.toContain(c.id); });
  it('pays half when it was late, and the reputation falls a little', () => { const s = s0(); s.rep = 10; const r = finish(s, c, { ...fine, time: 95.2 }); expect(r.missed).toEqual(['It took 96 seconds, not 90.']); expect(r.money).toBe(320 - COSTS); expect(s.rep).toBe(9); expect(s.slump).toBe(true); });
  it('a crash costs a repair, and pay only when the customer asked for none', () => {
    const s = s0(); crash(s, c); expect(repairCost(s, 'trainer')).toBe(REPAIR.trainer); expect(finish(s, c, { ...fine, crashes: 1 }).missed).toEqual([]); expect(s.rep).toBe(1); expect(next(s)).toEqual({ do: 'repair', id: 'trainer' });
    const clean = contract('coin-show')!; expect(finish(s0(), clean, { ...fine, restarts: 1 }).missed).toHaveLength(1);
  });
  it('giving up pays nothing and brings an easy offer', () => { const s = s0(); s.rep = 50; expect(giveUp(s, c)).toEqual({ money: 0, rep: -2 }); expect(contract(s.offers[0])!.level).toBe(1); });
  it('many crashes in one flight cost no more than three', () => { const s = s0(); for (let i = 0; i < 9; i++) crash(s, c); expect(repairCost(s, 'trainer')).toBe(3 * REPAIR.trainer); });
  it('no money: the workshop still repairs the trainer, but nothing else', () => { const s = s0(); s.money = 30; s.owned.push('lifter'); s.damage = { trainer: 2, lifter: 1 }; expect(canRepair(s, 'lifter')).toBe(false); expect(repair(s, 'lifter')).toBe(false); expect(repair(s, 'trainer')).toBe(true); expect(s.money).toBe(0); expect(next(s).do).toBe('fly'); });
  it('buying needs the money and happens once', () => { const s = s0(); expect(buy(s, 'whoop')).toBe(false); s.money = 4000; expect(buy(s, 'whoop')).toBe(true); expect(buy(s, 'whoop')).toBe(false); expect(s.money).toBe(4000 - SHOP.whoop.price); });
});

describe('offers', () => {
  it('are always three different missions, and one of them flies with the trainer', () => {
    for (const seed of [1, 2, 3]) for (const hand of [GOOD, POOR]) live(seed, 300, hand, (s) => {
      const o = s.offers.map((id) => contract(id)!); expect(new Set(o.map((c) => c.job)).size).toBe(3);
      expect(o.some((c) => droneOf(c) === 'trainer' && !missing(s, c))).toBe(true); for (const c of o) { expect(c.level).toBeLessThanOrEqual(levelOf(s)); expect(s.recent).not.toContain(c.job); }
    });
  });
  it('every contract appears sooner or later', () => { const seen = new Set<string>(); for (let seed = 1; seed < 9; seed++) live(seed, 400, GOOD, (s) => s.offers.forEach((o) => seen.add(o))); expect(CONTRACTS.filter((c) => !seen.has(c.id)).map((c) => c.id)).toEqual([]); });
});

describe('a whole career', () => {
  const seeds = [1, 7, 42, 99, 12345];
  it.each(seeds)('a good pilot reaches the top and owns everything (%i)', (seed) => {
    let top = 0, all = 0; const s = live(seed, 400, GOOD, (c) => { if (!top && levelOf(c) === LEVELS.length) top = c.flights; if (!all && c.owned.length === ITEMS.length) all = c.flights; });
    expect(top).toBeGreaterThan(15); expect(top).toBeLessThan(60); expect(all).toBeGreaterThan(15); expect(all).toBeLessThan(80); expect(s.rep).toBeGreaterThan(80);
  });
  it.each(seeds)('a poor pilot never gets stuck and still earns something (%i)', (seed) => { let most = 0; live(seed, 1000, POOR, (s) => { most = Math.max(most, s.money); }); expect(most).toBeGreaterThan(500); });
  it.each(seeds)('somebody who breaks everything and gives up every time can always go on (%i)', (seed) => { const s = live(seed, 500, HOPELESS); expect(s.money).toBe(0); expect(s.rep).toBe(0); expect(contract(s.offers[0])!.level).toBe(1); });
  it.each(seeds)('spending every rupee is no trap (%i)', (seed) => { live(seed, 1000, { ...POOR, greedy: true }); live(seed, 400, { ...GOOD, greedy: true }); });
  it('the easiest contract, again and again, stops earning', () => {
    const s = begin(1), c = contract('spot-show')!, money: number[] = []; for (let i = 0; i < 500; i++) { finish(s, c, { time: 10, crashes: 0, restarts: 0 }); money.push(s.money); }
    expect(money[499]).toBe(money[20]); expect(money[499]).toBeLessThan(1500); expect(levelOf(s)).toBe(2);
  });
  it.each(seeds)('always taking the easiest offer stops earning too (%i)', (seed) => {
    const money: number[] = []; const s = live(seed, 800, { quits: 0, crashes: 0, late: 0, easiest: true }, (c) => money.push(c.money));
    expect(money[799]).toBe(money[250]); expect(levelOf(s)).toBe(2);
  });
});

describe('saved data', () => {
  it('comes back the same', () => { const s = live(5, 40, GOOD); expect(restore(JSON.parse(JSON.stringify(s)))).toEqual(s); });
  it.each([undefined, null, 7, 'x', [], {}, { v: 2, money: 9 }, { v: 1 }, { v: 1, money: NaN, rep: 1e9, owned: 5, damage: [1], done: null, recent: {}, offers: ['no', 3] }, { v: 1, money: -5, rep: '9', owned: ['x', 'battery', 'battery', null, 'toString'], damage: { trainer: 99, ufo: 2, whoop: 'a' }, done: { spot: -4, nothing: 3, pickup: 2.7 }, offers: ['tank-roof', 'tank-roof', 'ship-box'] }])('damaged data still gives a career that goes on: %j', (raw) => {
    const s = restore(raw, 4); expect(s.v).toBe(1); expect(s.offers).toHaveLength(3); expect(s.owned.every((o) => ITEMS.includes(o as never))).toBe(true); expect(s.money).toBeGreaterThanOrEqual(0); expect(s.rep).toBeLessThanOrEqual(100); expect((s.damage.trainer ?? 0) <= 3).toBe(true);
    let n = next(s); for (let i = 0; n.do !== 'fly' && i < 5; i++) { if (n.do === 'repair') repair(s, n.id); else buy(s, n.id); n = next(s); } expect(n.do).toBe('fly');
  });
});
