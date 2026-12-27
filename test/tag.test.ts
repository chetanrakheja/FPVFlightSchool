import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { COUNT, GuestRoom, HostRoom, type Link, type Room, type RoomEvent } from '../src/friends/room';
import { TAG, TagGame, tagPlaces } from '../src/friends/tag';
import { MOST, planText, readDown, readUp, stateText, type Person, type Plan } from '../src/friends/wire';

const plan: Plan = { mode: 'tag', map: 'field', course: null, laps: 1 }, free: Plan = { mode: 'free', map: 'field', course: null, laps: 1 }, q = new Quaternion();
const person = (id: number, o: Partial<Person> = {}): Person => ({ id, name: `P${id}`, drone: 'trainer', ready: false, flying: true, weak: false, passes: 0, at: 0, ...o });

describe('the rules of tag', () => {
  const people = [0, 1, 2].map((i) => person(i)), at = (...x: (number | null)[]) => (id: number, out: Vector3) => (x[id] === null || x[id] === undefined ? null : (out.set(x[id]!, 5, 0), 0));
  const game = (r = 0) => new TagGame([0, 1, 2], 0, r, 60000);
  it('picks the first one by chance', () => expect([0, 0.4, 0.99, 1].map((r) => game(r).it)).toEqual([0, 1, 2, 2]));
  it('gives time to get away, then passes on to the nearest pilot in reach', () => {
    const g = game(), w = at(0, 2, 1.2); expect(g.judge(TAG.start - 1, people, w)).toBe(false); expect(g.judge(TAG.start + 1000, people, at(0, 9, 9))).toBe(false); expect(g.judge(TAG.start + 1100, people, w)).toBe(true); expect(g.it).toBe(2); expect(g.times.get(0)).toBe(1100);
    expect(g.judge(TAG.start + 1100 + TAG.safe - 1, people, w)).toBe(false); expect(g.judge(TAG.start + 1100 + TAG.safe, people, w)).toBe(true); expect(g.it).toBe(1); expect(g.times.get(2)).toBe(TAG.safe);
  });
  it('nobody without a fresh place, and nobody on the ground of the room, can be tagged', () => { const g = game(); expect(g.judge(20000, people, at(0, null, 9))).toBe(false); expect(g.judge(20000, people, at(null, 0, 0))).toBe(false); expect(g.judge(20000, people, (_id, out) => { out.set(0, 0, 0); return TAG.fresh + 1; })).toBe(false); expect(g.judge(20000, people.map((p) => ({ ...p, flying: p.id === 0 })), at(0, 0, 0))).toBe(false); });
  it('time never runs past the end, and all of it belongs to somebody', () => { const g = game(); g.count(30000); g.count(20000); g.count(99999); expect(g.times.get(0)).toBe(60000 - TAG.start); expect(g.judge(60001, people, at(0, 0, 0))).toBe(false); });
  it('when "it" leaves, whoever was "it" least takes over', () => { const g = game(); g.judge(TAG.start + 5000, people, at(0, 1, 9)); g.leave(1, 20000, true); expect(g.it).toBe(2); expect([...g.times.keys()]).toEqual([0, 2]); expect(g.safeUntil).toBe(20000 + TAG.safe); g.leave(2, 21000, false); expect(g.it).toBe(0); expect(tagPlaces(people, g.state(22000)).map((p) => p.id)).toEqual([0, 2]); g.leave(0, 30000, true); expect(g.playing.length).toBe(0); expect(g.state(30000).times.some(([i]) => i === g.it)).toBe(true); });
});

describe('messages about tag', () => {
  const state = { phase: 'fly' as const, round: 1, closes: 5000, people: [person(0), person(1)], tag: { it: 1, safe: 200, times: [[0, 10], [1, 20]] as [number, number][], out: [0] } };
  it('are read as they were sent', () => { expect(readDown(stateText(state))).toEqual({ t: 'state', state }); expect(readDown(planText(plan))).toEqual({ t: 'plan', plan }); expect(readUp('{"t":"hi","v":1,"name":"a","drone":"whoop","tag":1}')).toHaveProperty('tag', true); expect(readUp('{"t":"hi","v":1,"name":"a","drone":"whoop","tag":"x"}')).not.toHaveProperty('tag'); });
  it.each([5, null, {}, [], [1, 0, [[0, 1]], []], [4, 0, [[4, 1]], []], [0, -1, [[0, 1]], []], [0, 1e9, [[0, 1]], []], [0, 0, [[0, 1], [0, 2]], []], [0, 0, [[0, 1.5]], []], [0, 0, [[0]], []], [0, 0, 'x', []], [0, 0, [[0, 1]], [9]], [0, 0, [[0, 1]], Array(9).fill(0)], ['0', 0, [[0, 1]], []]])('refuses %j', (tag) => expect(readDown(JSON.stringify({ ...JSON.parse(stateText(state)), tag }))).toBeNull());
});

/** Rooms on pretend lines. `old` pilots speak and read like version 1 before tag. */
function table(names: string[], o: { old?: string[]; r?: number; late?: number } = {}) {
  let now = 1000; const clock = () => now, log: Record<string, RoomEvent[]> = {}, raw: Record<string, string[]> = {}, on = (n: string) => (e: RoomEvent) => void (log[n] ??= []).push(e), queue: { at: number; go: () => void }[] = [];
  const host = new HostRoom('Asha', 'trainer', free, on('Asha'), clock, () => o.r ?? 0), guests: { name: string; room: GuestRoom; up: Link; cut: boolean }[] = [];
  const later = (g: { cut: boolean }, go: () => void) => { if (!o.late) { if (!g.cut) go(); } else queue.push({ at: now + o.late, go: () => { if (!g.cut) go(); } }); };
  const join = (name: string) => {
    const g = { name, cut: false } as (typeof guests)[number], first: (() => void)[] = []; let room: GuestRoom | null = null; const down = (f: () => void) => (room ? f() : void first.push(f)), old = o.old?.includes(name);
    g.up = { text: (t) => { (raw[name] ??= []).push(t); later(g, () => down(() => room!.text(t))); }, fast: (b) => later(g, () => down(() => room!.fast(b.buffer))), close: () => {} }; host.add(g.up);
    room = new GuestRoom({ text: (t) => later(g, () => host.text(g.up, old ? t.replace(',"tag":1', '') : t)), fast: (b) => later(g, () => host.fast(g.up, b.buffer)), close: () => {} }, name, 'trainer', free, on(name), clock); for (const f of first) f(); g.room = room; guests.push(g); return g;
  };
  names.forEach(join); const spots = new Map<Room, [number, number, number]>();
  const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) { now += 50; for (const e of queue.filter((x) => x.at <= now)) { queue.splice(queue.indexOf(e), 1); e.go(); } if (t % 400 === 0) { host.tick(); for (const g of guests) g.room.tick(); } for (const [r, p] of spots) r.here(new Vector3(...p), q, false); } };
  pass(400); return { host, guests, log, raw, join, pass, spots, all: () => [host, ...guests.filter((g) => !g.cut && !g.room.over).map((g) => g.room)] as Room[], tags: (n: string) => (log[n] ?? []).filter((e) => e.t === 'tag') };
}
const begin = (names = ['A', 'B'], o: Parameters<typeof table>[1] = {}) => { const t = table(names, o); t.host.setPlan(plan); t.pass(400); for (const g of t.guests) g.room.mine({ ready: true }); t.pass(400); t.all().forEach((r, i) => t.spots.set(r, [i * 40, 5, 0])); expect(t.host.start()).toBe(true); return t; };

describe('playing tag in a room', () => {
  it.each([0, 120])('all screens name the same "it" with %i ms on the line, and show the same times', (late) => {
    const t = begin(['A', 'B', 'C'], { late }); t.pass(400); expect(t.host.people.length).toBe(MOST); for (const r of t.all()) expect(r.waiting).toBe(true); t.pass(COUNT + TAG.start + 3000); for (const r of t.all()) expect(r.tag!.it).toBe(0);
    const [a, b] = t.guests.map((g) => g.room); t.spots.set(t.host, [40, 5, 1]); t.pass(1000); for (const r of t.all()) expect(r.tag!.it).toBe(1); expect(t.tags('C').at(-1)).toEqual({ t: 'tag', it: 1, from: 0 }); expect(t.tags('Asha')).toEqual([{ t: 'tag', it: 1, from: 0 }]);
    t.spots.set(t.host, [0, 5, 0]); t.pass(TAG.safe + 4000); t.spots.set(b, [40, 6, 0]); t.pass(1000); for (const r of t.all()) expect(r.tag!.it).toBe(2); t.spots.set(b, [80, 6, 0]);
    for (const r of t.all()) for (const id of [0, 1, 2, 3]) expect(Math.abs(r.itTime(id) - t.host.itTime(id))).toBeLessThan(late + 100); expect(a.itTime(0)).toBeGreaterThan(2800);
    t.pass(60000); for (const r of t.all()) { expect(r.phase).toBe('results'); expect(tagPlaces(r.people, r.tag!)[0].id).toBe(3); expect(tagPlaces(r.people, r.tag!).at(-1)!.id).toBe(2); }
    // Every moment after the first seconds belongs to exactly one pilot.
    const sum = [0, 1, 2, 3].reduce((n, i) => n + t.host.itTime(i), 0); expect(Math.abs(sum - (60000 - TAG.start))).toBeLessThan(5);
  });
  it.each([['leaves the flight', (t: ReturnType<typeof begin>) => t.guests[0].room.mine({ flying: false })], ['leaves the room', (t: ReturnType<typeof begin>) => t.guests[0].room.leave()], ['loses the line', (t: ReturnType<typeof begin>) => { t.guests[0].cut = true; t.spots.delete(t.guests[0].room); t.pass(12500); }]])('goes on when "it" %s', (_n, go) => {
    const t = begin(['A', 'B'], { r: 0.4 }); t.pass(COUNT + TAG.start + 5000); expect(t.host.tag!.it).toBe(1); go(t); t.pass(500); expect(t.host.tag!.it).toBe(0); expect(t.guests[1].room.tag!.it).toBe(0); expect(t.tags('B').at(-1)).toEqual({ t: 'tag', it: 0, from: null }); expect(t.host.phase).toBe('fly');
    t.pass(60000); expect(t.guests[1].room.phase).toBe('results'); expect(tagPlaces(t.host.people, t.host.tag!)[0].name).toBe('B');
  });
  it('two pilots who stay side by side both pay for it', () => { const t = begin(['A']); t.spots.set(t.guests[0].room, [1, 5, 0]); t.pass(COUNT + 60500); expect(t.tags('A').length).toBeGreaterThan(10); for (const id of [0, 1]) expect(t.host.itTime(id)).toBeGreaterThan(15000); });
  it('ends when only one pilot is left, also when the host gives up', () => { const t = begin(['A']); t.pass(COUNT + 1000); t.guests[0].room.leave(); expect(t.host.phase).toBe('results'); const u = begin(['A', 'B'], { r: 0 }); u.pass(COUNT + 9000); u.host.mine({ flying: false }); expect(u.host.phase).toBe('fly'); expect(u.host.tag!.it).toBe(1); u.guests[0].room.mine({ flying: false }); u.pass(400); expect(u.guests[1].room.phase).toBe('results'); });
  it('a friend who joins in the middle waits, and gets no time of somebody who left', () => { const t = begin(['A', 'B'], { r: 0.4 }); t.pass(COUNT + TAG.start + 5000); t.guests[0].room.leave(); const g = t.join('N'); t.pass(400); expect(g.room.me).toBe(1); expect(g.room.self!.flying).toBe(false); expect(t.host.tag!.times.map(([i]) => i)).toEqual([0, 2]); t.spots.set(g.room, [0, 5, 0]); t.pass(8000); expect(t.host.tag!.it).toBe(0); });
  it('can be played again, with a clean slate', () => { const t = begin(['A']); t.pass(COUNT + 61000); expect(t.host.phase).toBe('results'); t.guests[0].room.mine({ ready: true }); expect(t.host.start()).toBe(true); t.pass(400); expect(t.host.tag!.times).toEqual([[0, 0], [1, 0]]); expect(t.guests[0].room.tag!.times).toEqual([[0, 0], [1, 0]]); });
  it('a friend with an older version stays in the room: no tag for the room, but races and free flight', () => {
    const t = table(['A', 'Old'], { old: ['Old'] }); t.host.setPlan(plan); t.pass(400); for (const g of t.guests) g.room.mine({ ready: true }); t.pass(400); expect(t.host.behind).toEqual(['Old']); expect(t.host.canStart).toBe(false); expect(t.host.start()).toBe(false);
    for (const m of t.raw.Old) { const v = JSON.parse(m); if (v.t === 'plan') expect(['free', 'race']).toContain(v.mode); if (v.t === 'state') { expect(v.people.every((p: unknown[]) => p.length === 6)).toBe(true); expect(v.phase).toMatch(/^(room|fly|results)$/); } }
    t.host.setPlan(free); t.pass(400); for (const g of t.guests) g.room.mine({ ready: true }); t.pass(400); expect(t.host.behind).toEqual([]); expect(t.host.start()).toBe(true); expect(t.guests[1].room.phase).toBe('fly');
  });
  it('a friend cannot say who is "it"', () => { const t = begin(['A']); t.pass(COUNT + TAG.start + 100); t.host.text(t.guests[0].up, JSON.stringify({ t: 'state', tag: [1, 0, [[1, 0]], []] })); t.host.text(t.guests[0].up, JSON.stringify({ t: 'tag', it: 1 })); expect(t.host.tag!.it).toBe(0); });
});
