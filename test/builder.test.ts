import { describe, expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { bareWorld, cleanCourse, cleanName, courseMap, problems, reach } from '../src/race/course';
import { Editor, SIZES, type Draft } from '../src/race/edit';
import { FreeFlight } from '../src/race/free';
import { courseFrom, courseLink, courseText, MARK } from '../src/race/share';
import { Drone } from '../src/sim/drone';
import { getMap, MAP_IDS, type MapId } from '../src/sim/maps';

const start = (map: MapId = 'field'): Editor => new Editor({ map, name: 'x', gates: [] } as Draft);
const loop = (map: MapId = 'field', n = 8) => { const e = start(map); while (e.gates.length < n) e.add(); return e; };

describe('building a course', () => {
  it.each(MAP_IDS)('%s: tapping Add gives good gates inside the limits', (map) => {
    const e = loop(map); expect(e.gates.length).toBe(8); expect(e.problems().length, JSON.stringify(e.problems())).toBeLessThanOrEqual(map === 'house' || map === 'warehouse' || map === 'bando' || map === 'quake' ? 4 : 0);
    expect(cleanCourse({ map, name: 'x', gates: e.gates })?.gates).toEqual(e.gates);
  });
  it('eight taps on open ground make a loop that can be flown', () => {
    const c = cleanCourse({ map: 'field', name: 'x', gates: loop().gates })!, m = courseMap(c), d = new Drone(), log: string[] = [], f = new FreeFlight(m, c, d, (e) => log.push(e.t)), p = new LapPilot(m, d);
    while (d.time < 120 && !log.includes('lap') && !log.includes('crash')) f.tick(p.fly(f.laps!.gate)); expect(log).toContain('lap'); expect(log).not.toContain('crash');
  });
  it('every change can be undone, back to the beginning', () => {
    const e = loop('field', 4), seen: string[] = [JSON.stringify(e.gates)], acts = [() => e.turn(15), () => e.raise(1), () => e.resize(1), () => e.reorder(-1), () => { e.mark(); e.move(5, -40); }, () => e.remove(), () => e.add()];
    for (const a of acts) { a(); seen.push(JSON.stringify(e.gates)); } expect(new Set(seen).size).toBe(seen.length);
    for (let i = seen.length - 2; i >= 0; i--) { e.undo(); expect(JSON.parse(JSON.stringify(e.gates))).toEqual(JSON.parse(seen[i])); }
    while (e.canUndo) e.undo(); expect(e.gates.length).toBe(1);
  });
  it('keeps gates on the map, above the ground and below the limit', () => {
    const e = loop('valley', 2), w = bareWorld('valley'); e.move(9999, 50); expect(Math.hypot(e.gate!.at[0], e.gate!.at[2])).toBeLessThanOrEqual(reach('valley') + 0.15);
    for (const [x, z] of [[60, -80], [-90, 40]]) { const up = e.height(e.gate!); e.move(x, z); expect(e.gate!.at[1] - w.heightAt(x, z)).toBeCloseTo(up, 0); }
    for (let i = 0; i < 300; i++) e.raise(-0.5); expect(e.height(e.gate!)).toBeGreaterThanOrEqual(e.gate!.h / 2); for (let i = 0; i < 300; i++) e.raise(0.5); expect(e.height(e.gate!)).toBeLessThanOrEqual(100.1);
  });
  it('grows and shrinks between the smallest and the biggest size, standing on the ground', () => { const e = start(); for (let i = 0; i < 12; i++) e.resize(1); expect(e.gate!.w).toBe(SIZES[SIZES.length - 1][0]); for (let i = 0; i < 12; i++) e.resize(-1); expect(e.gate!.w).toBe(SIZES[0][0]); expect(e.height(e.gate!) - e.gate!.h / 2).toBeLessThan(0.3); });
  it('a new gate between two others goes between them', () => { const e = loop('field', 3); e.choose(0); const [a, b] = e.gates; e.add(); expect(e.chosen).toBe(1); const m = e.gates[1].at; expect(Math.hypot(m[0] - (a.at[0] + b.at[0]) / 2, m[2] - (a.at[2] + b.at[2]) / 2)).toBeLessThan(5); });
  it('stops at the most gates allowed', () => { const e = loop('valley', 30); expect(e.add()).toBe(false); expect(e.gates.length).toBe(30); });
  it('sees a gate moved into a wall', () => { const e = loop('field', 2); e.move(0, 62); expect(problems(e.world, e.gates).some((p) => p.gate === 1 && p.kind === 'solid')).toBe(true); });
});

const pack = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const good = [1, 'field', 'Loop', '', [[0, 20, -200, 0, 32, 30, 0], [120, 20, -340, 90, 32, 30, 0]]];
const change = (f: (v: any) => void) => { const v = structuredClone(good); f(v); return courseFrom(pack(v)); };
describe('sharing', () => {
  it('a link gives back the same course, with names in any language', () => {
    for (const name of ['Loop', 'मेरा रास्ता', 'क्‍ष track', '🚁 fast', '<b>x</b>']) { const c = cleanCourse({ map: 'field', name, gates: loop('field', 30).gates, drone: 'whoop' })!, url = courseLink(c, 'https://example.org/sim/?test#old'); expect(url.startsWith(`https://example.org/sim/${MARK}`)).toBe(true); expect(url.length).toBeLessThan(2000); expect(courseFrom(url)).toEqual(c); expect(courseFrom(courseText(c))).toEqual(c); }
  });
  it('accepts the plain example the tests below break', () => expect(change(() => {})?.gates.length).toBe(2));
  it.each<[string, (v: any) => void]>([
    ['another version', (v) => { v[0] = 2; }], ['an unknown map', (v) => { v[1] = 'moon'; }], ['a map name from the language', (v) => { v[1] = 'constructor'; }], ['a map that is not text', (v) => { v[1] = ['field']; }],
    ['one gate', (v) => { v[4].pop(); }], ['too many gates', (v) => { v[4] = Array(31).fill(v[4][0]); }], ['no list', (v) => { v[4] = 'gates'; }], ['a gate that is not a list', (v) => { v[4][0] = {}; }], ['a short gate', (v) => { v[4][0].pop(); }],
    ['text for a number', (v) => { v[4][0][0] = '5'; }], ['null for a number', (v) => { v[4][0][1] = null; }], ['a gate far away', (v) => { v[4][0][0] = 1e6; }], ['a huge number', (v) => { v[4][0][2] = 1e300; }], ['a giant gate', (v) => { v[4][0][4] = 9000; }], ['a gate of no size', (v) => { v[4][0][5] = 0; }], ['a gate deep in the ground', (v) => { v[4][0][1] = -900; }], ['more fields', (v) => { v.push(1); }],
  ])('refuses %s', (_n, f) => expect(change(f)).toBeNull());
  it.each(['', '%%%', 'abc', pack('text'), pack(null), pack({}), 'A'.repeat(5000), `${MARK}<script>`])('refuses %s', (t) => expect(courseFrom(t)).toBeNull());
  it('ignores a drone it does not know, and cleans the name', () => {
    expect(change((v) => { v[3] = '__proto__'; })?.drone).toBeUndefined(); expect(change((v) => { v[2] = { a: 1 }; })?.name).toBe('My course'); expect(change((v) => { v[2] = 'a\u0000\u202e\n b'.padEnd(300, 'x'); })?.name).toMatch(/^a bx{27}$/); expect(cleanName('  \u200b ')).toBe('My course');
  });
  it('every built-in course can be shared too', () => { for (const id of MAP_IDS) { const g = getMap(id).circuit; if (g) expect(courseFrom(courseText({ id, name: 'x', map: id, gates: g }))?.gates.length, id).toBe(g.length); } });
});
