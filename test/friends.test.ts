import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { candidates, cleanNick, encode, fromSdp, inviteLink, pathOf, read, replyCode, toSdp } from '../src/friends/code';
import { FriendFlight, lineUp } from '../src/friends/flight';
import { COUNT, FINISH, GONE, GuestRoom, HostRoom, places, total, WEAK, type Link, type RoomEvent } from '../src/friends/room';
import { DELAY, Smooth } from '../src/friends/smooth';
import { Allowance, BYTES, newer, planText, readDown, readSpot, readUp, spotBytes, stateText, VERSION, type Person, type Plan } from '../src/friends/wire';
import { LapPilot } from '../src/race/autopilot';
import { builtIn, cleanCourse } from '../src/race/course';
import type { FreeEvent } from '../src/race/free';
import { courseFrom, courseText } from '../src/race/share';
import { Drone } from '../src/sim/drone';

const print = Array.from({ length: 32 }, (_, i) => (i * 7 + 3).toString(16).padStart(2, '0').toUpperCase().slice(-2)).join(':');
const sdp = (more: string[] = []) => ['v=0', 'o=- 46 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:1 1 udp 2113937151 0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d.local 54321 typ host generation 0 network-cost 999', 'a=candidate:2 1 udp 1677729535 203.0.113.7 40001 typ srflx raddr 0.0.0.0 rport 0', 'a=candidate:3 1 udp 1677729535 2001:db8::1:2f 40002 typ srflx raddr :: rport 0', 'a=candidate:4 1 tcp 1518280447 192.168.1.4 9 typ host tcptype active',
  ...more, 'a=ice-ufrag:aB3+', 'a=ice-pwd:abcdefghijklmnopqrstuv/+', `a=fingerprint:sha-256 ${print}`, 'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', ''].join('\r\n');
const invite = fromSdp(sdp(), 'invite', 513, 'Asha');

describe('invite and reply codes', () => {
  it('carry everything that matters in a short text', () => {
    const link = inviteLink(invite, 'https://example.org/sim/?test#x'); expect(link.startsWith('https://example.org/sim/#join=')).toBe(true); expect(encode(invite).length).toBeLessThan(220);
    const s = read(link)!; expect(s).toEqual({ ...invite, paths: s.paths }); expect(s.paths.map((p) => p.kind).sort()).toEqual(['mdns', 'v4', 'v6']); expect(s.paths.find((p) => p.kind === 'v6')!.address).toBe('2001:db8:0:0:0:0:1:2f');
    const text = toSdp(s); expect(text).toContain('a=ice-pwd:abcdefghijklmnopqrstuv/+\r\n'); expect(text).toContain(`a=fingerprint:sha-256 ${print}\r\n`); for (const c of candidates(s)) expect(pathOf(c)).not.toBeNull();
  });
  it('are found inside a chat message', () => { const r = { ...invite, kind: 'reply' as const }; for (const t of [`Hi! ${replyCode(r)} see you`, `"${replyCode(r)}"`, `\n ${replyCode(r)}\n`]) expect(read(t)?.kind).toBe('reply'); expect(read(`Fly with me! ${inviteLink(invite, 'https://e.org/')}`)?.name).toBe('Asha'); });
  it('a cut, changed or foreign text is refused', () => {
    const c = replyCode({ ...invite, kind: 'reply' }); for (let i = 0; i < c.length; i += 3) { expect(read(c.slice(0, i))).toBeNull(); const x = c[i] === 'A' ? 'B' : 'A'; if (i > 4) expect(read(c.slice(0, i) + x + c.slice(i + 1))).toBeNull(); }
    for (const t of ['', 'hello', '#join=', 'FPV-' + 'A'.repeat(300), 'x'.repeat(30000), '#join=%3Cscript%3E']) expect(read(t)).toBeNull();
  });
  it('cannot smuggle a line into the description', () => { for (const pwd of ['abcdefghijklmnopqrstuv\r\na=x', 'short', 'abcdefghijklmnopqrst uvw']) expect(read(encode({ ...invite, pwd }))).toBeNull(); expect(read(encode({ ...invite, ufrag: 'a\nb=c' }))).toBeNull(); });
  it('keeps names short and plain', () => { expect(cleanNick('  A\u202e\nsha  ')).toBe('A sha'); expect(cleanNick('x'.repeat(50)).length).toBe(12); expect(cleanNick(5)).toBe('Pilot'); expect(read(encode({ ...invite, name: 'क्षितिज' }))?.name).toBe('क्षितिज'); });
  it('takes few addresses even from a computer with many', () => { const many = Array.from({ length: 30 }, (_, i) => `a=candidate:${i + 9} 1 udp 1 10.0.0.${i} 500${i % 10} typ host`), s = fromSdp(sdp(many), 'invite', 1, 'A'); expect(s.paths.length).toBe(6); expect(s.paths.some((p) => p.seen)).toBe(true); });
});

const square = cleanCourse({ map: 'field', name: 'x', gates: [[0, -20, 0], [12, -34, 90], [24, -22, 180], [12, -8, 270]].map(([x, z, heading]) => ({ at: [x, 2, z], heading, w: 3.2, h: 3 })) })!;
const raceOf = (laps = 1): Plan => ({ mode: 'race', map: 'field', course: square, laps }), free: Plan = { mode: 'free', map: 'field', course: null, laps: 1 };
const person = (o: Partial<Person> = {}): Person => ({ id: 1, name: 'Ravi', drone: 'trainer', ready: false, flying: true, weak: false, passes: 0, at: 0, ...o });

describe('checking what arrives', () => {
  it('reads what was sent', () => {
    expect(readDown(planText(raceOf(3)))).toEqual({ t: 'plan', plan: raceOf(3) }); const state = { phase: 'fly' as const, round: 2, closes: 500, people: [person({ id: 0, ready: true }), person({ weak: true, passes: 3, at: 900 })] }; expect(readDown(stateText(state))).toEqual({ t: 'state', state });
    expect(readUp('{"t":"hi","v":1,"name":"<b>Ravi</b> and a long tail","drone":"whoop"}')).toEqual({ t: 'hi', v: 1, name: '<b>Ravi</b>', drone: 'whoop' });
  });
  const st = (f: (v: any) => void) => { const v = JSON.parse(stateText({ phase: 'fly', round: 1, closes: null, people: [person()] })); f(v); return JSON.stringify(v); }, pl = (f: (v: any) => void) => { const v = JSON.parse(planText(raceOf())); f(v); return JSON.stringify(v); };
  it.each([null, undefined, 5, new ArrayBuffer(8), '', '{', '[]', 'null', '"hi"', '{}', '{"t":"__proto__"}', '{"t":"hi","v":1,"name":"a","drone":"constructor"}', '{"t":"me","round":0,"ready":1,"flying":true,"drone":"whoop"}', '{"t":"pass","round":1,"n":1.5,"at":3}', '{"t":"pass","round":1,"n":1,"at":-3}', '{"t":"pass","round":1,"n":1,"at":1e99}', '{"t":"pong","k":"1"}', 'x'.repeat(9999)])('a friend cannot send %s', (t) => expect(readUp(t)).toBeNull());
  it.each([null, '{"t":"welcome","v":1,"id":9}', '{"t":"go","round":1,"wait":1e9}', '{"t":"note","what":"boo","name":"x"}', '{"t":"bye","why":"<b>"}', st((v) => { v.phase = 'x'; }), st((v) => { v.people = []; }), st((v) => { v.people = Array(5).fill(v.people[0]); }), st((v) => { v.people.push(v.people[0]); }), st((v) => { v.people[0][2] = 'tank'; }), st((v) => { v.people[0][4] = -1; }), st((v) => { v.people[0].push(1); }), pl((v) => { v.map = 'moon'; }), pl((v) => { v.map = 'farm'; }), pl((v) => { v.laps = 999; }), pl((v) => { v.course = 'AAAA'; }), pl((v) => { v.mode = 'war'; })])('a host cannot send %s', (t) => expect(readDown(t)).toBeNull());
  it('places: 18 bytes, on the map, or nothing', () => {
    const p = new Vector3(12.34, 5.6, -78.9), q = new Quaternion(0.1, 0.2, 0.3, 0.9).normalize(), b = spotBytes({ id: 2, seq: 70000, time: 123456, crashed: true }, p, q), p2 = new Vector3(), q2 = new Quaternion();
    expect(b.length).toBe(BYTES); expect(readSpot(b.buffer, 'field', p2, q2)).toEqual({ id: 2, seq: 70000 & 0xffff, time: 123456, crashed: true }); expect(p2.distanceTo(p)).toBeLessThan(0.02); expect(q2.angleTo(q)).toBeLessThan(0.01);
    for (const bad of [null, 'text', new Uint8Array(17), new Uint8Array(19), new Uint8Array(1e6), Uint8Array.from(b, (x, i) => (i === 0 ? 7 : x)), Uint8Array.from(b, (x, i) => (i === 1 ? 9 : x)), spotBytes({ id: 1, seq: 1, time: 1, crashed: false }, new Vector3(600, 5, 0), q)]) expect(readSpot(bad, 'field', p2, q2)).toBeNull();
    const n = new Uint8Array(BYTES); for (let i = 0; i < 3000; i++) { for (let k = 0; k < BYTES; k++) n[k] = (Math.sin(i * 31 + k * 17) * 9999) & 255; n[0] &= 3; n[1] = 1; if (readSpot(n, 'valley', p2, q2)) expect(Number.isFinite(p2.length() + q2.length())).toBe(true); }
  });
  it('an older packet is known, also when the counter starts again', () => { expect(newer(5, 4)).toBe(true); expect(newer(4, 5)).toBe(false); expect(newer(3, 3)).toBe(false); expect(newer(2, 65530)).toBe(true); expect(newer(65530, 2)).toBe(false); });
  it('allows a burst, then only the steady rate', () => { const a = new Allowance(20, 30); let n = 0; for (let i = 0; i < 100; i++) if (a.take(0)) n++; expect(n).toBe(30); for (let t = 1; t <= 1000; t++) if (a.take(t)) n++; expect(n).toBeGreaterThan(47); expect(n).toBeLessThan(52); });
});

/** Rooms joined by pretend lines, with a clock that moves by hand. */
function table(names = ['Ravi'], plan: Plan = free) {
  let now = 1000; const clock = () => now, log: Record<string, RoomEvent[]> = {}, on = (n: string) => (e: RoomEvent) => void (log[n] ??= []).push(e), host = new HostRoom('Asha', 'trainer', plan, on('Asha'), clock), guests: { room: GuestRoom; up: Link; cut: boolean; say(t: string): void }[] = [];
  const join = (name: string) => {
    const g = { cut: false } as (typeof guests)[number], late: (() => void)[] = []; let room: GuestRoom | null = null; const down = (f: () => void) => { if (!g.cut) { if (room) f(); else late.push(f); } };
    g.up = { text: (t) => down(() => room!.text(t)), fast: (b) => down(() => room!.fast(b.buffer)), close: () => {} }; const ok = host.add(g.up); g.say = (t) => host.text(g.up, t);
    room = new GuestRoom({ text: (t) => { if (!g.cut) host.text(g.up, t); }, fast: (b) => { if (!g.cut) host.fast(g.up, b.buffer); }, close: () => {} }, name, 'trainer', free, on(name), clock); for (const f of late) f(); g.room = room; if (ok) guests.push(g); return g;
  };
  names.forEach(join);
  return { host, guests, log, join, pass: (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; host.tick(); for (const g of guests) g.room.tick(); } }, kinds: (n: string) => (log[n] ?? []).map((e) => e.t).filter((t) => t !== 'change'), now: () => now };
}
const readyAll = (t: ReturnType<typeof table>) => t.guests.forEach((g) => g.room.mine({ ready: true }));

describe('the room', () => {
  it('everybody sees everybody, and the same name twice gets a number', () => { const t = table(['Ravi', 'Ravi', 'Mei']); for (const r of [t.host, ...t.guests.map((g) => g.room)]) expect(r.people.map((p) => p.name)).toEqual(['Asha', 'Ravi', 'Ravi 2', 'Mei']); expect(t.guests.map((g) => g.room.me)).toEqual([1, 2, 3]); });
  it('a fifth pilot is told that the room is full', () => { const t = table(['A', 'B', 'C']), g = t.join('D'); expect(g.room.over).toBe(true); expect(t.log.D.at(-1)).toEqual({ t: 'end', why: 'full' }); expect(t.host.people.length).toBe(4); });
  it('starts only when everybody is ready, and a new plan asks again', () => { const t = table(['A', 'B']); expect(t.host.start()).toBe(false); t.guests[0].room.mine({ ready: true }); expect(t.host.canStart).toBe(false); t.guests[1].room.mine({ ready: true }); expect(t.host.canStart).toBe(true); t.host.setPlan(raceOf(2)); expect(t.host.canStart).toBe(false); expect(t.guests[0].room.plan).toEqual(raceOf(2)); expect(new HostRoom('x', 'trainer', free, () => {}).start()).toBe(false); });
  it('shares places in both directions and between friends', () => {
    const t = table(['A', 'B']); readyAll(t); t.host.start(); const q = new Quaternion(), out = new Vector3(), put = (r: HostRoom | GuestRoom, x: number) => r.here(new Vector3(x, 5, 0), q, false);
    for (let i = 0; i < 8; i++) { t.pass(100); put(t.host, i); put(t.guests[0].room, 20 + i); put(t.guests[1].room, 40 + i); }
    const seen = (r: HostRoom | GuestRoom, id: number) => (r.seen.get(id)!.path.at(t.now(), out, new Quaternion()), out.x);
    expect(seen(t.host, 1)).toBeCloseTo(26, 0); expect(seen(t.guests[0].room, 0)).toBeCloseTo(6, 0); expect(seen(t.guests[1].room, 1)).toBeCloseTo(26, 0); expect(t.guests[0].room.seen.has(1)).toBe(false);
  });
  it('somebody who leaves or falls silent is noticed by all, and the others stay', () => {
    const t = table(['A', 'B', 'C']); t.guests[0].room.leave(); expect(t.host.people.map((p) => p.name)).toEqual(['Asha', 'B', 'C']); expect(t.log.B.filter((e) => e.t === 'note').at(-1)).toEqual({ t: 'note', what: 'left', name: 'A' });
    t.guests[1].cut = true; t.pass(WEAK + 1500); expect(t.host.people.find((p) => p.name === 'B')!.weak).toBe(true); expect(t.guests[2].room.people.find((p) => p.name === 'B')!.weak).toBe(true); t.pass(GONE - WEAK); expect(t.log.C.filter((e) => e.t === 'note').at(-1)).toEqual({ t: 'note', what: 'lost', name: 'B' }); expect(t.log.B.at(-1)).toEqual({ t: 'end', why: 'lost' }); expect(t.guests[2].room.over).toBe(false); t.pass(60000); expect(t.host.people.length).toBe(2);
    expect(t.join('D').room.me).toBe(1);
  });
  it('when the host closes the room, friends are told why', () => { const t = table(['A']); t.host.leave(); expect(t.log.A.at(-1)).toEqual({ t: 'end', why: 'end' }); expect(t.guests[0].room.over).toBe(true); });
  it('free flight: leave and come back, and the host can call everybody', () => { const t = table(['A']); readyAll(t); t.host.start(); const g = t.guests[0].room; g.mine({ flying: false }); expect(t.host.others[0].flying).toBe(false); g.mine({ flying: true }); expect(t.host.others[0].flying).toBe(true); t.host.gather(); expect(g.phase).toBe('room'); expect(t.kinds('A').at(-1)).toBe('back'); });
  it('a person who sends far too much is put out', () => { const t = table(['A', 'B']); for (let i = 0; i < 400; i++) t.guests[0].say('{"t":"pong","k":1}'); expect(t.host.people.map((p) => p.name)).toEqual(['Asha', 'B']); expect(t.log.A.at(-1)).toEqual({ t: 'end', why: 'noise' }); });
  it('nobody can speak before saying hello, or with another version', () => { const t = table([]), l = (s: string[]) => ({ text: (x: string) => void s.push(x), fast: () => {}, close: () => void s.push('closed') }), a: string[] = [], b: string[] = [], x = l(a), y = l(b); t.host.add(x); t.host.text(x, '{"t":"me","round":0,"ready":true,"flying":true,"drone":"trainer"}'); expect(t.host.people.length).toBe(1); t.pass(11000); expect(a).toContain('closed'); t.host.add(y); t.host.text(y, `{"t":"hi","v":${VERSION + 1},"name":"x","drone":"trainer"}`); expect(b.join()).toContain('version'); expect(t.host.people.length).toBe(1); });
});

describe('racing', () => {
  const begin = (names = ['A', 'B'], laps = 1) => { const t = table(names); t.host.setPlan(raceOf(laps)); readyAll(t); expect(t.host.start()).toBe(true); return t; };
  it('counts down together, and nobody can pass a gate before the start', () => { const t = begin(); for (const r of [t.host, t.guests[0].room, t.guests[1].room]) { expect(r.waiting).toBe(true); r.pass(); expect(r.passes).toBe(0); } t.pass(COUNT + 100); for (const r of [t.host, t.guests[0].room]) expect(r.waiting).toBe(false); });
  it('shows live places, a result, and a race again', () => {
    const t = begin(), [a, b] = t.guests.map((g) => g.room), n = total(raceOf()); expect(n).toBe(5); t.pass(COUNT + 1000); a.pass(); t.pass(500); t.host.pass(); expect(places(b.people).map((p) => p.name)).toEqual(['A', 'Asha', 'B']); t.pass(500); t.host.pass(); expect(places(b.people)[0].name).toBe('Asha');
    const rest = (r: HostRoom | GuestRoom) => { while (r.passes < n) { t.pass(1000); r.pass(); } }; rest(a); expect(t.host.phase).toBe('fly'); expect(b.closesAt).not.toBeNull(); rest(t.host); rest(b); expect([t.host.phase, a.phase, b.phase]).toEqual(['results', 'results', 'results']);
    expect(places(b.people).map((p) => p.name)).toEqual(['A', 'Asha', 'B']); expect(t.kinds('B').at(-1)).toBe('results'); expect(places(a.people)[0].at).toBeGreaterThan(5000);
    expect(t.host.canStart).toBe(false); a.mine({ ready: true }); b.mine({ ready: true }); expect(t.host.start()).toBe(true); expect(a.round).toBe(2); expect(a.passes).toBe(0); expect(b.people.every((p) => p.passes === 0 && p.flying)).toBe(true);
  });
  it('ends some time after the first one finishes', () => { const t = begin(['A']); t.pass(COUNT + 100); for (let i = 0; i < 5; i++) { t.pass(500); t.host.pass(); } expect(t.host.phase).toBe('fly'); t.pass(FINISH + 200); expect(t.guests[0].room.phase).toBe('results'); expect(t.host.people[1].passes).toBe(0); });
  it('giving up, leaving and a lost line do not hold up the others', () => { const t = begin(['A', 'B', 'C']); t.pass(COUNT + 100); t.guests[0].room.mine({ flying: false }); t.guests[1].room.leave(); t.guests[2].cut = true; for (let i = 0; i < 5; i++) { t.pass(500); t.host.pass(); } expect(t.host.phase).toBe('fly'); t.pass(GONE + 1000); expect(t.host.phase).toBe('results'); expect(t.host.people.map((p) => p.name)).toEqual(['Asha', 'A']); });
  it('a friend cannot skip gates, race alone in the past, or finish early', () => {
    const t = begin(['A']), g = t.guests[0], say = (o: object) => g.say(JSON.stringify({ t: 'pass', round: 1, n: 1, at: 0, ...o })), n = () => t.host.people[1].passes; say({}); expect(n()).toBe(0); t.pass(COUNT + 20000);
    for (const o of [{ n: 5, at: 19000 }, { n: 0, at: 19000 }, { round: 2, at: 19000 }, { at: 90000 }, { at: 100 }]) say(o); expect(n()).toBe(0); say({ at: 19000 }); expect(n()).toBe(1); say({ at: 19500 }); expect(n()).toBe(1); say({ n: 2, at: 18000 }); expect(n()).toBe(1);
  });
  it('a word about being ready, sent just before the start, does not take the friend out', () => { const t = begin(['A']); t.guests[0].say('{"t":"me","round":0,"ready":true,"flying":false,"drone":"racer"}'); expect(t.host.people[1].flying).toBe(true); expect(t.host.people[1].drone).toBe('racer'); });
  it('a friend who joins during a race waits for the next one', () => { const t = begin(['A']); t.pass(COUNT + 100); const g = t.join('B'); expect(g.room.phase).toBe('fly'); expect(g.room.self!.flying).toBe(false); g.room.mine({ flying: true }); expect(t.host.people.find((p) => p.name === 'B')!.flying).toBe(false); });
});

describe('smooth friends', () => {
  const q = new Quaternion(), p = new Vector3(), at = (x: number) => new Vector3(x, 5, 0);
  it('moves evenly although packets are late, lost and out of order', () => {
    const s = new Smooth(), late = (i: number) => 30 + ((i * 37) % 50), list = Array.from({ length: 80 }, (_, i) => ({ i, t: i * 50, at: i * 50 + 9000 + late(i) })).filter(({ i }) => i % 9 !== 4).sort((a, b) => a.at - b.at); let k = 0, before = -1, worst = 0;
    for (let now = 9000; now < 13000; now += 16) { while (k < list.length && list[k].at <= now) { s.add(list[k].i, list[k].t, at(list[k].t / 100), q, now); k++; } if (now > 9600 && s.at(now, p, q)) { if (before >= 0) { expect(p.x).toBeGreaterThanOrEqual(before - 0.02); worst = Math.max(worst, p.x - before); } before = p.x; } }
    expect(worst).toBeLessThan(0.4); expect(before).toBeGreaterThan(36);
  });
  it('jumps after a restart instead of gliding, and disappears after a silence', () => { const s = new Smooth(); s.add(1, 0, at(0), q, 1000); s.add(2, 50, at(1), q, 1050); s.add(3, 100, at(90), q, 1100); s.at(1100 + DELAY / 2, p, q); expect([0, 1, 90]).toContain(p.x); expect(s.at(1100 + 5000, p, q)).toBe(false); });
  it('stops soon when nothing more arrives', () => { const s = new Smooth(); for (let i = 0; i < 5; i++) s.add(i, i * 50, at(i), q, 1000 + i * 50); s.at(3000, p, q); expect(p.x).toBeLessThan(7.1); });
});

describe('flying a race with friends', () => {
  it('after a crash the race goes on from the last gate', () => {
    const plan = raceOf(1), m = lineUp(plan, 0), d = new Drone(), log: FreeEvent[] = [], f = new FriendFlight(m, plan.course, d, (e) => log.push(e)), pilot = new LapPilot(m, d); while (f.laps!.gate !== 3) f.tick(pilot.fly(f.laps!.gate)); const at = d.time;
    d.pos.y = 0.3; d.vel.set(0, -20, 0); while (!d.crashed) f.tick(pilot.fly(3)); while (d.crashed) f.tick(pilot.fly(3)); expect(f.laps!.gate).toBe(3); expect(d.pos.distanceTo(new Vector3(...square.gates[2].at))).toBeLessThan(0.1);
    while (!log.some((e) => e.t === 'lap') && d.time < at + 60) f.tick(pilot.fly(f.laps!.gate)); expect(log.map((e) => e.t)).toEqual(['start', 'gate', 'gate', 'crash', 'gate', 'lap', 'start']);
  });
  it('gives each pilot a place at the start', () => { const xs = [0, 1, 2, 3].map((i) => lineUp(raceOf(), i).start.at.join()); expect(new Set(xs).size).toBe(4); const c = cleanCourse(courseFrom(courseText(builtIn('house')!)))!; for (const i of [0, 1, 2, 3]) expect(lineUp({ mode: 'race', map: 'house', course: c, laps: 1 }, i).circuit!.length).toBe(8); });
});
