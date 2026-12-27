import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ACTIVITIES } from '../src/lessons/activities';
import { LESSONS } from '../src/lessons/curriculum';
import { EFFECTS, effectsFor } from '../src/render/effects';
import { readModel } from '../src/render/models';
import { peaks } from '../src/render/mountains';
import { getMap, TERRAIN } from '../src/sim/maps';
import { MODELS, modelSolids, type ModelId } from '../src/sim/models';
import { archTop, World } from '../src/sim/world';

const ids = Object.keys(MODELS) as ModelId[], file = (id: string) => new URL(`../public/props/${id}.glb`, import.meta.url);
describe('effects', () => {
  it('Low keeps only the cheap ones', () => { expect([...effectsFor(false)]).toEqual(['haze', 'grade']); expect([...effectsFor(true)]).toEqual([...EFFECTS]); });
  it('tests can choose some of them', () => { expect([...effectsFor(true, 'water,light')]).toEqual(['light', 'water']); expect(effectsFor(true, 'none').size).toBe(0); });
});
describe('models made by others', () => {
  it.each(ids)('%s: small, credited in the file and in the README, and its boxes fit it', (id) => {
    const raw = readFileSync(file(id)), g = readModel(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer), head = raw.subarray(20, 20 + raw.readUInt32LE(12)).toString(); g.computeBoundingBox();
    expect(statSync(file(id)).size).toBeLessThan(80000); expect(head).toContain(MODELS[id].page); expect(head).toContain('CC BY 4.0'); expect(head).toContain('Changed'); expect(readFileSync(new URL('../README.md', import.meta.url), 'utf8')).toContain(MODELS[id].page);
    const { min, max } = g.boundingBox!, lo = new Vector3(9, 9, 9), hi = new Vector3(-9, -9, -9); for (const [[x, y, z], [a, b, c]] of modelSolids(id)) { lo.min(new Vector3(x - a / 2, y - b / 2, z - c / 2)); hi.max(new Vector3(x + a / 2, y + b / 2, z + c / 2)); }
    expect(lo.distanceTo(min)).toBeLessThan(0.2); expect(hi.distanceTo(max)).toBeLessThan(0.2);
  });
  it('are solid where they stand, turned too', () => {
    const m = getMap('railway'), w = new World(m); let n = 0;
    for (const p of m.props) if (p.t === 'model') { n++; let hit = false; w.collide(new Vector3(p.p[0], p.p[1] + 0.6, p.p[2]), 0.1, () => { hit = true; }); expect(hit, p.id).toBe(true); }
    expect(n).toBe(6);
  });
});
it('the peaks behind the valley start at the edge of the real ground and stay outside it', () => {
  const m = getMap('valley'), g = peaks(m.heightAt), p = g.attributes.position, half = (TERRAIN.cell * TERRAIN.n) / 2; let top = 0;
  for (let i = 0; i < p.count; i++) { const far = Math.max(Math.abs(p.getX(i) - TERRAIN.x0 - half), Math.abs(p.getZ(i) - TERRAIN.z0 - half)); expect(far).toBeGreaterThan(half - 0.1); top = Math.max(top, p.getY(i)); if (far < half + 0.1 && p.getY(i) > -6.9) expect(Math.abs(p.getY(i) - m.heightAt(p.getX(i), p.getZ(i)))).toBeLessThan(0.5); }
  expect(top).toBeGreaterThan(180); expect(m.size / 2 - 20).toBeLessThan(half);
});
it('an arch is open to its point and closed at its sides', () => { expect(archTop([4, 9, 15], 0)).toBe(15); expect(archTop([4, 9, 15], 4)).toBe(9); });
it('no lesson or job flies as high as the clouds', () => {
  const heights = [...LESSONS, ...ACTIVITIES].flatMap((l) => JSON.stringify(l).match(/"at":\[[^\]]*\]/g) ?? []).map((t) => (JSON.parse(t.slice(5)) as number[]).at(1)!).filter((y) => Number.isFinite(y));
  expect(Math.max(...heights)).toBeLessThan(75);
});
