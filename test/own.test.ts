import { describe, expect, it } from 'vitest';
import { reachable, troubles, wet } from '../src/lessons/own/check';
import { MissionEditor, type MissionDraft } from '../src/lessons/own/edit';
import { cleanMission, cleanTasks, isOwn, KINDS, missionWorld, MOST_TASKS, pads, SPEC, toLesson, type Kind, type Mission, type Task } from '../src/lessons/own/mission';
import { MISSION, missionFrom, missionLink, missionText } from '../src/lessons/own/share';
import { reach } from '../src/race/course';
import { Drone } from '../src/sim/drone';
import { LessonRunner } from '../src/lessons/runner';
import { MAP_IDS, type MapId } from '../src/sim/maps';
import { flyLesson } from './helpers';

const start = (map: MapId = 'field') => new MissionEditor({ map, name: 'x', par: 0, tasks: [] } as MissionDraft);
const make = (kinds: readonly Kind[], map: MapId = 'field') => { const e = start(map); for (const k of kinds) e.add(k); return e; };

describe('building a mission', () => {
  it.each(MAP_IDS)('%s: every kind of task finds a free place that can be reached', (map) => {
    const e = make(KINDS, map); expect(e.troubles(), JSON.stringify([e.troubles(), e.tasks])).toEqual([]);
    expect(cleanTasks(map, e.tasks)).toEqual(e.tasks); expect(e.mission()!.tasks).toEqual(e.tasks);
  });
  it.each(['field', 'valley', 'house', 'village', 'rooftops'] as MapId[])('%s: a mission from six taps starts in the ordinary engine', (map) => {
    const m = make(KINDS, map).mission()!, r = new LessonRunner(toLesson(m), new Drone()); expect(isOwn(r.lesson)).toBe(true); for (let i = 0; i < 500; i++) { r.drone.step(1 / 500, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, r.world); r.update(1 / 500, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }); } expect(r.crashes).toBe(0);
  });
  it.each<[string, MapId, Kind[]]>([['all kinds', 'field', [...KINDS]], ['parcels', 'farm', ['parcel', 'land', 'parcel']], ['in the hills', 'valley', ['fly', 'coins', 'land', 'fly']], ['photos and coins', 'arena', ['photo', 'coins', 'photo', 'charge', 'fly']], ['tiny drone', 'house', ['fly', 'land', 'coins']]])('%s: the demo pilot finishes it with three stars', (_n, map, kinds) => {
    const { run, log } = flyLesson(toLesson(make(kinds, map).mission()!), 'gentle', 600); expect(run.done, `${log.join('\n')}\n${run.coach}`).toBe(true); expect(run.stars, log.join('\n')).toBe(3); expect(run.time).toBeLessThan(run.lesson.par * 0.8);
  }, 60000);
  it('every change can be undone, back to the beginning', () => {
    const e = make(['fly', 'coins', 'parcel']), now = () => JSON.stringify([e.tasks, e.draft.par]), seen = [now()], acts = [() => { e.mark(); e.move(9, -30); }, () => e.pick(1), () => e.raise(1), () => e.resize(1), () => e.count(1), () => e.turn(15), () => e.reorder(-1), () => e.time(1), () => e.remove(), () => e.add('photo')].filter((_, i) => i !== 1);
    for (const [i, a] of acts.entries()) { if (i === 1) e.pick(1); a(); seen.push(now()); } expect(new Set(seen).size).toBe(seen.length);
    for (let i = seen.length - 2; i >= 0; i--) { e.undo(); expect(now()).toBe(seen[i]); } while (e.canUndo) e.undo(); expect(e.tasks).toEqual([]);
  });
  it('keeps everything inside the limits', () => {
    const e = make(['coins'], 'valley'); e.move(9999, 50); expect(Math.hypot(e.task!.at[0], e.task!.at[2])).toBeLessThanOrEqual(reach('valley') + 0.15);
    for (let i = 0; i < 300; i++) { e.raise(-1); e.resize(-1); e.count(-1); } expect([e.task!.size, e.task!.n]).toEqual([1, 2]); expect(e.height(e.task!)).toBeCloseTo(0.4, 1); for (let i = 0; i < 300; i++) { e.raise(1); e.resize(1); e.count(1); e.time(1); } expect([e.task!.size, e.task!.n, e.par]).toEqual([20, 12, 1800]); expect(e.height(e.task!)).toBeLessThanOrEqual(100.1);
    for (let i = 0; i < 20; i++) e.add('fly'); expect(e.tasks.length).toBe(MOST_TASKS); expect(e.add('fly')).toBe(false); expect(e.mission()).not.toBeNull();
  });
  it('the two ends of a parcel move alone, and a charging task jumps from pad to pad', () => {
    const e = make(['parcel', 'charge']); e.choose(1); const at = [...e.task!.at]; e.move(20, 20); expect(e.task!.to).toEqual([20, 0, 20]); expect(e.task!.at).toEqual(at);
    e.choose(2); const p = pads('field')[1].at; e.move(p[0] + 9, p[2] - 6); expect(e.task!.at).toEqual(p); e.count(1); expect(e.task!.at).not.toEqual(p);
  });
});

describe('telling the builder what is wrong', () => {
  const at = (kind: Kind, x: number, z: number, map: MapId = 'field', o: object = {}) => troubles(map, cleanTasks(map, [{ kind, at: [x, 3, z], to: [0, 0, -20], turn: 0, size: SPEC[kind].size[2], n: SPEC[kind].n[2], ...o }])!).map((t) => t.kind);
  it('sees tasks in walls, in the ground, in water and on slopes', () => {
    for (const k of ['fly', 'land', 'parcel'] as Kind[]) expect(at(k, 0, 62), k).toEqual(['solid']); expect(at('fly', 0, -20)).toEqual([]); expect(at('fly', 0, -20, 'field', { at: [0, 0.1, -20] })).toEqual(['ground']);
    expect(at('land', 0, -80, 'harbour')).toEqual(['water']); expect(at('parcel', 0, -20, 'harbour', { at: [0, 0, 0], to: [0, 0, -120] })).toContain('water'); expect(at('coins', 0, 62)).toEqual(['solid']);
    expect(wet(missionWorld('field'), 0, 0)).toBe(false); let slope = 0; for (let x = -200; x < 200; x += 20) if (at('land', x, -100, 'valley').includes('uneven')) slope++; expect(slope).toBeGreaterThan(3);
  });
  it('a photo needs room for the drone and a clear view, but its subject may be a wall', () => {
    // Looking north: at the back wall of the school, from inside the school, and through the shed.
    expect(at('photo', 0, 68)).toEqual([]); expect(at('photo', 0, 61)).toEqual(['stand']); expect(at('photo', -48, 30.5, 'field', { size: 12 })).toEqual(['view']); expect(at('photo', 0, -20, 'field', { at: [0, 0.1, -20] })).toEqual(['ground']);
  });
  it('looks for a way in the closed hall without a long wait', () => { const t = performance.now(); for (let i = 0; i < 6; i++) reachable('warehouse', [i * 2 - 5, 2, -8 - i * 5]); expect(performance.now() - t).toBeLessThan(3000); });
  it('never works on one mission for long, whatever a link holds', () => {
    const tasks = Array.from({ length: MOST_TASKS }, (_, i): Task => ({ kind: 'coins', at: [40 + i * 2.3, 9, 20 - i], to: [40 + i * 2.3, 9, 20 - i], turn: i * 7, size: 12, n: 12 })), t = performance.now();
    troubles('harbour', tasks); expect(performance.now() - t).toBeLessThan(2500);
  });
  it('sees a place that no way leads to', () => {
    const w = missionWorld('field'); expect(reachable('field', [0, 3, -20])).toBe(true); expect(reachable('warehouse', [0, 2, -10])).toBe(true); expect(reachable('bando', [0, 6, -40])).toBe(true);
    w.setLoose([[0, 5], [0, -5]].flatMap(([, d]) => [{ t: 'box', p: [100 + d, 3, -100], s: [0.4, 6, 10.4], m: 'brick' }, { t: 'box', p: [100, 3, -100 + d], s: [10.4, 6, 0.4], m: 'brick' }] as never[]).concat([{ t: 'box', p: [100, 6, -100], s: [10.4, 0.4, 10.4], m: 'brick' }] as never[]));
    try { expect(at('fly', 100, -100)).toEqual(['reach']); expect(at('coins', 100, -100, 'field', { size: 2 })).toEqual(['reach']); } finally { w.setLoose([]); }
  });
});

const pack = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const good = [1, 'field', 'Trip', 90, [[0, 0, 40, -200, 0, 40, -200, 0, 20, 0], [2, 100, 0, -200, 200, 0, -300, 0, 25, 0], [3, 0, 40, -300, 0, 40, -300, 0, 60, 6]]];
const change = (f: (v: any) => void) => { const v = structuredClone(good); f(v); return missionFrom(pack(v)); };
describe('sharing a mission', () => {
  it('a link gives back the same mission, with names in any language', () => {
    for (const name of ['Trip', 'मेरा काम', '🚁 fast', '<img src=x>']) for (const map of ['field', 'valley', 'house'] as MapId[]) { const e = make([...KINDS, ...KINDS], map); e.draft.name = name; const m = e.mission()!, url = missionLink(m, 'https://example.org/sim/?test#old'); expect(url.startsWith(`https://example.org/sim/${MISSION}`)).toBe(true); expect(url.length).toBeLessThan(2000); expect(missionFrom(url)).toEqual(m); expect(missionFrom(missionText(m))).toEqual(m); }
  });
  it('accepts the plain example the tests below break', () => expect(change(() => {})?.tasks.length).toBe(3));
  it.each<[string, (v: any) => void]>([
    ['another version', (v) => { v[0] = 2; }], ['an unknown map', (v) => { v[1] = 'moon'; }], ['a map name from the language', (v) => { v[1] = 'constructor'; }], ['a map that is not text', (v) => { v[1] = ['field']; }],
    ['no tasks', (v) => { v[4] = []; }], ['too many tasks', (v) => { v[4] = Array(13).fill(v[4][0]); }], ['very many tasks', (v) => { v[4] = Array(300).fill([]); }], ['tasks that are no list', (v) => { v[4] = { length: 2 }; }], ['a task that is no list', (v) => { v[4][0] = {}; }], ['a short task', (v) => { v[4][0].pop(); }], ['a long task', (v) => { v[4][0].push(1); }],
    ['an unknown kind', (v) => { v[4][0][0] = 6; }], ['a negative kind', (v) => { v[4][0][0] = -1; }], ['a kind by name', (v) => { v[4][0][0] = 'fly'; }], ['text for a number', (v) => { v[4][0][1] = '5'; }], ['null for a number', (v) => { v[4][0][2] = null; }], ['half a unit', (v) => { v[4][0][2] = 1.5; }],
    ['a place far away', (v) => { v[4][0][1] = 1e6; }], ['a target far away', (v) => { v[4][1][4] = 1e6; }], ['a huge number', (v) => { v[4][0][3] = 1e300; }], ['a place deep down', (v) => { v[4][0][2] = -9000; }], ['a giant size', (v) => { v[4][0][8] = 9000; }], ['no size', (v) => { v[4][0][8] = 0; }], ['a huge turn', (v) => { v[4][0][7] = 1e9; }],
    ['too many coins', (v) => { v[4][2][9] = 1e6; }], ['one coin', (v) => { v[4][2][9] = 1; }], ['a pad that is not there', (v) => { v[4][0] = [5, 0, 0, 0, 0, 0, 0, 0, 10, 9]; }], ['no time', (v) => { v[3] = 0; }], ['endless time', (v) => { v[3] = 1e9; }], ['time as text', (v) => { v[3] = '90'; }], ['more fields', (v) => { v.push(1); }],
  ])('refuses %s', (_n, f) => expect(change(f)).toBeNull());
  it.each(['', '%%%', 'abc', pack('text'), pack(null), pack({}), pack([[[[[[]]]]]]), 'A'.repeat(5000), `${MISSION}<script>`, `${MISSION}${'W1tb'.repeat(990)}`])('refuses %s', (t) => expect(missionFrom(t)).toBeNull());
  it('cleans the name, drops what it does not know, and puts pads on the ground', () => {
    expect(change((v) => { v[2] = { a: 1 }; })?.name).toBe('My mission'); expect(change((v) => { v[2] = 'a\u0000\u202e\n b'.padEnd(300, 'x'); })?.name).toMatch(/^a bx{27}$/); expect(change((v) => { v[4][1][2] = 900; })?.tasks[1].at[1]).toBe(0);
    const m = cleanMission({ map: 'field', name: 'x', par: 60, evil: 1, tasks: [{ kind: 'fly', at: [0, 3, -9], to: [0, 0, 0], turn: 0, size: 2, n: 0, text: '<b>', __proto__: { limit: 1 } }] })!; expect(Object.keys(m).sort()).toEqual(['id', 'map', 'name', 'par', 'tasks']); expect(Object.keys(m.tasks[0]).sort()).toEqual(['at', 'kind', 'n', 'size', 'to', 'turn']);
  });
  it('always gets its own kind of id, which no built-in mission has', () => { const m = change(() => {})!; expect(m.id).toMatch(/^own-[0-9a-z]+$/); expect(change((v) => { v[2] = 'Other'; })!.id).toBe(m.id); expect(change((v) => { v[3] = 95; })!.id).not.toBe(m.id); });
  it('any numbers in the right ranges make a mission that runs', () => {
    let a = 7; const r = (n: number) => (a = (a * 48271) % 2147483647) % n; let runs = 0;
    for (let i = 0; i < 60; i++) {
      const map = MAP_IDS[i % MAP_IDS.length], far = Math.floor(reach(map) * 7), p = () => [r(2 * far) - far, r(900) - 100, r(2 * far) - far], tasks = Array.from({ length: 1 + r(4) }, () => { const k = r(6), s = SPEC[KINDS[k]]; return [k, ...p(), ...p(), r(700) - 350, s.size[0] * 10 + r((s.size[1] - s.size[0]) * 10 + 1), k === 5 ? r(2) : s.n[0] + r(s.n[1] - s.n[0] + 1)]; });
      const m = missionFrom(pack([1, map, 'x', 10 + r(500), tasks])); expect(m, JSON.stringify(tasks)).not.toBeNull(); troubles(map, m!.tasks, false); const run = new LessonRunner(toLesson(m as Mission), new Drone());
      for (let k = 0; k < run.lesson.steps.length; k++) { for (let n = 0; n < 5; n++) { run.drone.step(1 / 500, { roll: 0, pitch: 0, yaw: 0, throttle: 0.4 }, run.world); run.update(1 / 500, { roll: 0, pitch: 0, yaw: 0, throttle: 0.4 }); } expect(Number.isFinite(run.drone.pos.length())).toBe(true); (run as unknown as { next(): void }).next(); } runs++;
    }
    expect(runs).toBe(60);
  });
});
