import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Explore } from '../src/modes/explore';
import { PLACES } from '../src/modes/places';
import { suits } from '../src/race/course';
import { Drone, DRONES } from '../src/sim/drone';
import { getMap, MAP_IDS, type MapId } from '../src/sim/maps';
import { World, type V3 } from '../src/sim/world';
import { hits, idle, ModePilot } from './mode-pilot';

/** Can the drone get from here to the open sky, or to the air over the helipad? Searches on a grid, towards the helipad first, and checks every move for solids. */
function wayOut(w: World, from: V3, r: number, cell: number): boolean {
  const p = new Vector3(), N = 1024, H = N / 2, key = (i: number, j: number, k: number) => ((i + H) * N + j + H) * N + k + H, seen = new Set([key(0, 0, 0)]), todo: [number, number, number][] = [[0, 0, 0]];
  const at = (i: number, j: number, k: number) => p.set(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell), [hx, hy, hz] = w.map.start.at, home = new Vector3(hx, hy + 1.2, hz), top = Math.max(from[1], ...w.map.props.map((q) => q.t === 'box' ? q.p[1] + Math.hypot(...q.s) / 2 : q.p[1] + q.h)) + 1;
  if (hits(w, at(0, 0, 0), r)) return false;
  // How far down the sky reaches in each column. Every column is looked at once, from the top.
  const open = new Map<number, number>();
  const sky = (i: number, j: number, k: number) => {
    let low = open.get(i * N + k); at(i, j, k); const y = p.y;
    if (low === undefined) { for (low = p.y = top; !hits(w, p, r); p.y -= r) low = p.y; open.set(i * N + k, low); }
    return y >= low;
  };
  while (todo.length && seen.size < 150000) {
    const [i, j, k] = todo.pop()!, next: { to: [number, number, number]; far: number }[] = [];
    if (sky(i, j, k) || at(i, j, k).distanceTo(home) < 0.8) return true;
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const id = key(i + a, j + b, k + c); if (seen.has(id)) continue;
      if (hits(w, at(i + a * 0.5, j + b * 0.5, k + c * 0.5), r) || hits(w, at(i + a, j + b, k + c), r)) continue;
      seen.add(id); next.push({ to: [i + a, j + b, k + c], far: p.distanceTo(home) });
    }
    for (const n of next.sort((x, y) => y.far - x.far)) todo.push(n.to);
  }
  return false;
}
const PAIRS = Object.entries(PLACES).flatMap(([id, list]) => list.map((p) => [id, p.id, p] as const));
describe('explore', () => {
  it('has five places on each map it offers, each with its own id and hint', () => {
    for (const [id, list] of Object.entries(PLACES)) { expect(MAP_IDS, id).toContain(id); expect(list.length, id).toBe(5); expect(new Set(list.map((p) => p.id)).size, id).toBe(5); for (const p of list) expect(p.hint.length).toBeGreaterThan(10); }
  });
  it.each(PAIRS)('%s: %s is in free air, and the drone can get there from the open sky', (id, _, place) => {
    const map = getMap(id as MapId), w = new World(map), small = suits(map) === 'whoop', r = DRONES[suits(map) ?? 'trainer'].radius + (small ? 0.06 : 0.12);
    const [x, y, z] = place.at; expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(map.size / 2 - 30); expect(y - w.heightAt(x, z)).toBeLessThan(45);
    expect(hits(w, new Vector3(x, y, z), r), 'inside something').toBe(false);
    expect(wayOut(w, place.at, r, small ? 0.3 : 0.4), 'no way out').toBe(true);
  });
  it('says no for a place inside something, and for a closed box', () => {
    const shut: V3 = [0, 1.5, 0], m = { ...getMap('field'), start: { at: [30, 0, 0] as V3, heading: 0 } }, side = (x: number, y: number, z: number, a: number, b: number, c: number) => ({ t: 'box' as const, p: [x, y, z] as V3, s: [a, b, c] as V3, m: 'wood' as const });
    const w = new World({ ...m, props: [side(0, 3, 0, 4, 0.2, 4), side(2, 1.5, 0, 0.2, 3, 4), side(-2, 1.5, 0, 0.2, 3, 4), side(0, 1.5, 2, 4, 3, 0.2), side(0, 1.5, -2, 4, 3, 0.2)] });
    expect(wayOut(w, shut, 0.28, 0.4)).toBe(false); expect(wayOut(w, [2, 1.5, 0], 0.28, 0.4)).toBe(false); expect(wayOut(w, [6, 1.5, 0], 0.28, 0.4)).toBe(true);
  });
  it('collects a thing once, saves it, not through a wall, and ends with the last', () => {
    const map = getMap('field'), saved: string[] = [], d = new Drone(), f = new Explore(map, PLACES.field, d, undefined, ['tank'], (id) => saved.push(id)); f.started = true;
    expect(f.got.filter(Boolean).length).toBe(1); const put = (at: V3) => { d.spawn({ at, heading: 0, air: true }, f.world); f.tick(idle); };
    const [x, y, z] = PLACES.field[4].at; const thin = new Explore(map, [{ id: 'x', at: [0, 2.5, -92.8], hint: '' }], new Drone()); thin.started = true; thin.drone.spawn({ at: [0, 2.5, -91.6], heading: 0, air: true }, thin.world); thin.tick(idle); expect(thin.result).toBeNull();
    put([x, y, z]); put([x, y, z]); expect(saved).toEqual(['screen']); expect(f.result).toBeNull(); for (const p of PLACES.field.slice(0, 4)) put(p.at); expect(saved.length).toBe(4); expect(f.result!.rows[0][1]).toBe('5 of 5');
  });
  it('says how close the stone in the hint is', () => {
    const f = new Explore(getMap('field'), PLACES.field, new Drone()); f.started = true; for (const [i, p] of PLACES.field.entries()) { f.drone.spawn({ at: [p.at[0], p.at[1], p.at[2] + (p.at[2] > 0 ? 3 : -3)], heading: 0, air: true }, f.world); for (let k = 0; k < 7 * 500; k++) { f.drone.freeze = 9; f.tick(idle); } expect(f.text).toBe(p.hint); expect(f.status).toContain('Very close'); expect(f.chips[i].on).toBe(true); }
  });
  it('a scripted pilot flies to a stone and collects it', () => {
    const f = new Explore(getMap('field'), PLACES.field, new Drone()), p = new ModePilot(f); for (const at of [[0, 14, 0], [-48, 14, 50], [-48, 1.5, 43]] as V3[]) p.reach(at, 1, 8); expect(f.got[3]).toBe(true); expect(f.crashes).toBe(0);
  });
});
