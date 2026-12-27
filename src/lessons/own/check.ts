import { Vector3 } from 'three';
import { blocked } from '../../race/course';
import { DRONES } from '../../sim/drone';
import { getMap, RIVER_Y, type MapId } from '../../sim/maps';
import { rad, type V3, type World } from '../../sim/world';
import { coinsOf, missionWorld, stand, tiny, type Task } from './mission';

/** `part` is 1 for the target of a parcel. */
export interface Trouble { task: number; part: 0 | 1; kind: 'solid' | 'ground' | 'water' | 'uneven' | 'roof' | 'view' | 'stand' | 'reach' }

const probe = new Vector3();
const touch = (w: World, x: number, y: number, z: number, r: number) => { let hit = false; w.collide(probe.set(x, y, z), r, () => { hit = true; }); return hit; };
/** Is the ground here the top of some water? */
export function wet(w: World, x: number, z: number): boolean {
  const y = w.heightAt(x, z); if (w.map.ground === 'mountain') return y <= RIVER_Y + 0.05;
  return w.map.props.some((p) => {
    if (p.t !== 'box' || (p.m !== 'lake' && p.m !== 'sea' && p.m !== 'flood') || p.p[1] + p.s[1] / 2 < y - 0.3) return false;
    const a = rad(p.yaw ?? 0), dx = x - p.p[0], dz = z - p.p[2]; return Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) <= p.s[0] / 2 && Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) <= p.s[2] / 2;
  });
}
/** What is wrong with a place on the ground of this radius, with this much air needed above it. */
function floor(w: World, [x, , z]: V3, r: number, tall: number): Trouble['kind'] | null {
  const y = w.heightAt(x, z), k = Math.min(r, 1.5);
  if (wet(w, x, z)) return 'water';
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 2, d = i === 8 ? 0 : k * 0.8, u = x + Math.sin(a) * d, v = z + Math.cos(a) * d;
    if (Math.abs(w.heightAt(u, v) - y) > 0.35) return 'uneven';
    // Things lower than a hand are painted on the ground or hardly stand out of it.
    for (let h = 0.45; h < 1.2; h += 0.25) if (touch(w, u, y + h, v, 0.22)) return 'solid';
  }
  for (let h = 1.2; h <= tall; h += 0.3) if (touch(w, x, y + h, z, 0.25)) return 'roof';
  return null;
}
function air(w: World, [x, y, z]: V3, r: number): Trouble['kind'] | null { return y - r < w.heightAt(x, z) ? 'ground' : touch(w, x, y, z, r) ? 'solid' : null; }

/** Quick checks of one task: is it inside something, in the ground, in water? */
export function faults(map: MapId, t: Task): Omit<Trouble, 'task'>[] {
  const w = missionWorld(map), body = DRONES[tiny(map) ? 'whoop' : 'trainer'].radius + 0.15, out: Omit<Trouble, 'task'>[] = [], add = (kind: Trouble['kind'] | null, part: 0 | 1 = 0) => { if (kind) out.push({ part, kind }); };
  if (t.kind === 'fly') add(air(w, t.at, body));
  if (t.kind === 'land') add(floor(w, t.at, t.size, 2));
  if (t.kind === 'parcel') { add(floor(w, t.at, 0.8, 2.6)); add(floor(w, t.to, t.size, 2.6), 1); }
  if (t.kind === 'coins') add(coinsOf(t).map((c) => air(w, c, body)).find(Boolean) ?? null);
  if (t.kind === 'photo') {
    const s = stand(t), bad = air(w, s, body), n = Math.ceil((t.size - 0.8) / 0.2);
    // The thing to photograph may be a wall. But the drone must have room, and must see it.
    if (bad) add(bad === 'ground' ? 'ground' : 'stand'); else if (Array.from({ length: Math.max(0, n) }, (_, i) => i / n).some((k) => blocked(w, s[0] + ((t.at[0] - s[0]) * k * (t.size - 0.8)) / t.size, s[1], s[2] + ((t.at[2] - s[2]) * k * (t.size - 0.8)) / t.size, 0.03))) add('view');
  }
  return out;
}

const tops = new Map<MapId, number>(), known = new Map<string, boolean>();
const topOf = (id: MapId) => { let y = tops.get(id); if (y === undefined) tops.set(id, (y = getMap(id).props.reduce((m, p) => Math.max(m, p.t === 'box' ? p.p[1] + Math.hypot(...p.s) / 2 : p.p[1] + p.h), 5) + 1)); return y; };
/** Enough for a closed room. When a search gets longer than this nobody knows, and then the builder is not told off. */
const CELLS = 25000;
/** Can the start of a map see the open sky? In a big hall it cannot. */
const skies = new Map<MapId, boolean>();
/**
 * Can a drone get from here to the start? Walks through the free air in small steps, up to the open sky or to the start itself.
 * Above every roof everything is joined, so reaching the sky is enough when the start can reach it too.
 */
export function reachable(map: MapId, p: V3, until = Infinity): boolean {
  const key = `${map}|${p.map((v) => v.toFixed(1))}`, old = known.get(key); if (old !== undefined) return old;
  if (known.size > 2000) known.clear();
  const s = getMap(map).start.at, home: V3 = [s[0], s[1] + 1.2, s[2]]; let sky = skies.get(map); if (sky === undefined) skies.set(map, (sky = walk(map, home, null) === true));
  const found = walk(map, p, sky ? null : home, until); if (found !== null || until === Infinity || performance.now() < until) known.set(key, found !== false); return found !== false;
}
/** Null when the search was given up. */
function walk(map: MapId, p: V3, goal: V3 | null, until = Infinity): boolean | null {
  const w = missionWorld(map), body = DRONES[tiny(map) ? 'whoop' : 'trainer'].radius + 0.06, k = body * 1.9, top = topOf(map);
  if (blocked(w, ...p, body)) return false;
  const seen = new Set<number>([0]), todo: [number, number, number][] = [[0, 0, 0]], N = 4096, ways = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]];
  const far = (i: number, j: number, l: number) => (goal ? Math.hypot(p[0] + i * k - goal[0], p[1] + j * k - goal[1], p[2] + l * k - goal[2]) : -j);
  let steps = 0;
  for (let c; (c = todo.pop()); ) {
    const [i, j, l] = c; if (goal ? far(i, j, l) < k * 1.5 : p[1] + j * k > top) return true;
    if (seen.size > CELLS || (++steps % 128 === 0 && performance.now() > until)) return null;
    const next: [number, [number, number, number]][] = [];
    for (const [a, b, d] of ways) {
      const u = i + a, v = j + b, x = l + d, id = u + v * N + x * N * N; if (seen.has(id)) continue; seen.add(id);
      if (!blocked(w, p[0] + u * k, p[1] + v * k, p[2] + x * k, body)) next.push([far(u, v, x), [u, v, x]]);
    }
    // The best one last, so it is taken first.
    for (const [, n] of next.sort((a, b) => b[0] - a[0])) todo.push(n);
  }
  return false;
}
/** Where the drone itself has to be for a task. */
const places = (t: Task): [V3, 0 | 1][] => t.kind === 'photo' ? [[stand(t), 0]] : t.kind === 'coins' ? coinsOf(t).map((c) => [c, 0]) : t.kind === 'fly' ? [[t.at, 0]] : [[[t.at[0], t.at[1] + 0.8, t.at[2]], 0], ...(t.kind === 'parcel' ? [[[t.to[0], t.to[1] + 1.5, t.to[2]], 1] as [V3, 1]] : [])];

/** Everything wrong with these tasks. `deep` also looks for a way to each of them, which takes longer: never more than `most` ms for all of them, so that no link can freeze the page. */
export function troubles(map: MapId, tasks: Task[], deep = true, most = 350): Trouble[] {
  const until = performance.now() + most;
  return tasks.flatMap((t, task) => {
    const quick = faults(map, t); if (quick.length || !deep) return quick.map((f) => ({ ...f, task }));
    const p = places(t).find(([q]) => performance.now() < until && !reachable(map, q, until)); return p ? [{ task, part: p[1], kind: 'reach' as const }] : [];
  });
}
