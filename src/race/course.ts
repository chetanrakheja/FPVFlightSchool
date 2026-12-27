import { Vector3 } from 'three';
import { DRONES } from '../sim/drone';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { headingVec, World, type Gate, type MapDef, type V3 } from '../sim/world';

/** Gates to fly in order, again and again. A lap starts and ends at the first one. Plain data, so it can be saved, shared and sent. */
export interface Course { id: string; name: string; map: MapId; gates: Gate[]; drone?: string }

export const LIMITS = { gates: 30, least: 2, name: 30, w: [1, 8], h: [1, 6], high: 100 } as const;

/** The drone a map suits best, if it names one. */
export function suits(map: MapDef): string | undefined {
  const id = map.drone;
  return id && Object.hasOwn(DRONES, id) ? id : undefined;
}

/** The course that belongs to a map. It keeps the id of the map, which is also where its laps have always been saved. */
export function builtIn(id: MapId): Course | null {
  const m = getMap(id);
  return m.circuit?.length ? { id, name: m.name, map: id, gates: m.circuit, drone: suits(m) } : null;
}
export const builtIns = () => MAP_IDS.map(builtIn).filter((c): c is Course => !!c);

/** A short name for a text, the same on every computer. */
export function hashText(text: string): string {
  let a = 0x811c9dc5, b = 0x1b873593;
  for (const ch of text) { a = Math.imul(a ^ ch.charCodeAt(0), 0x01000193) >>> 0; b = Math.imul(b ^ ch.charCodeAt(0), 0x85ebca6b) >>> 0; b ^= b >>> 13; }
  return `${a.toString(36)}${(b >>> 0).toString(36)}`;
}
/** Courses with the same gates in the same place get the same id, on every computer. Moving a gate makes a new course with new lap times. */
export const courseId = (map: string, gates: Gate[]) => `c-${hashText(map + JSON.stringify(gates.map((g) => [...g.at, g.heading, g.w, g.h, g.ghost ? 1 : 0].map((v) => Math.round(v * 10)))))}`;

/** A map without its own gates, and without the marks on the ground that show the way round them. */
export function bareMap(id: MapId): MapDef {
  const m = getMap(id);
  return m.circuit ? { ...m, circuit: undefined, props: m.props.filter((p) => !(p.t === 'cyl' && p.ghost && p.r < 0.4 && p.h < 0.3)) } : m;
}

const bare = new Map<MapId, World>();
/** The solid things of a map, for checking where gates can go. */
export function bareWorld(id: MapId): World { let w = bare.get(id); if (!w) bare.set(id, (w = new World(bareMap(id)))); return w; }

const probe = new Vector3();
export function blocked(w: World, x: number, y: number, z: number, r = 0.35): boolean {
  let hit = false; w.collide(probe.set(x, y, z), r, () => { hit = true; });
  return hit || y - r < w.heightAt(x, z) - 0.02;
}

/** Open, fairly level ground a short way in front of the first gate. Falls back to where the map starts. */
export function courseStart(c: Course, w = bareWorld(c.map)): MapDef['start'] {
  const [g] = c.gates, f = headingVec(g.heading);
  for (const back of [9, 7, 11, 5, 14, 3.5]) {
    const x = g.at[0] - f.x * back, z = g.at[2] - f.z * back, y = w.heightAt(x, z);
    if (Math.abs(w.heightAt(x + 1, z) - y) > 0.45 || Math.abs(w.heightAt(x, z + 1) - y) > 0.45) continue;
    let ok = true;
    for (let k = 0; ok && k <= 8; k++) ok = !blocked(w, x, y + 0.4 + (Math.max(0.6, g.at[1] - y) * k) / 8, z);
    for (let k = 0; ok && k <= 12; k++) ok = !blocked(w, x + (f.x * back * k) / 12, Math.max(g.at[1], y + 0.6), z + (f.z * back * k) / 12);
    if (ok) return { at: [x, y, z], heading: g.heading };
  }
  return getMap(c.map).start;
}

/** The map as this course needs it: its gates, and a start and a pilot close to the first one. */
export function courseMap(c: Course): MapDef {
  const own = getMap(c.map);
  if (c.id === c.map) return own;
  const m = bareMap(c.map), w = bareWorld(c.map), start = courseStart(c, w);
  let pilot = own.pilot;
  if (start !== own.start) for (const turn of [150, 210, 180, 120, 240, 90, 270]) {
    const f = headingVec(start.heading + turn), x = start.at[0] + f.x * 4, z = start.at[2] + f.z * 4, y = w.heightAt(x, z);
    if (Math.abs(y - start.at[1]) < 1.5 && !blocked(w, x, y + 1.7, z, 0.5) && !blocked(w, x, y + 0.7, z, 0.5)) { pilot = [x, y + 1.7, z]; break; }
  }
  return { ...m, circuit: c.gates, start, pilot };
}

/** Gates stand on posts where there is room for posts. Over a roof, a room or a slope they float, with nothing to hit. */
export function stand(w: World, g: Gate): Gate {
  const { ghost: _, ...bare } = g, r = headingVec(g.heading + 90), bottom = g.at[1] - g.h / 2; let free = true;
  if (bottom > 0.5) for (const s of [-1, 1]) {
    const x = g.at[0] + (r.x * s * (g.w + 0.14)) / 2, z = g.at[2] + (r.z * s * (g.w + 0.14)) / 2, floor = w.heightAt(x, z);
    if (floor < -0.5) free = false;
    for (let y = Math.max(0, floor) + 0.2; free && y < bottom; y += 0.25) w.collide(probe.set(x, y, z), 0.07, () => { free = false; });
  }
  return free ? bare : { ...bare, ghost: true };
}

export interface Problem { gate: number; other?: number; kind: 'solid' | 'ground' | 'close' }
/** What is wrong with these gates, in simple terms a builder can act on. */
export function problems(w: World, gates: Gate[]): Problem[] {
  const out: Problem[] = [];
  gates.forEach((g, i) => {
    const f = headingVec(g.heading), r = headingVec(g.heading + 90), base = g.at[1] - g.h / 2;
    const at = (side: number, up: number, on: number): V3 => [g.at[0] + r.x * side + f.x * on, g.at[1] + up, g.at[2] + r.z * side + f.z * on];
    let solid = false, low = false;
    for (let a = -1; a <= 1.001; a += 0.25) {
      const [x, , z] = at((a * g.w) / 2, 0, 0); if (w.heightAt(x, z) > base + 0.4) low = true;
      for (let b = -1; b <= 1.001; b += 0.25) { const p = at((a * (g.w + 0.14)) / 2, (b * g.h) / 2, 0); w.collide(probe.set(...p), 0.12, () => { solid = true; }); }
    }
    // Room to fly in and out through the middle.
    for (let on = -2.5; on <= 2.5; on += 0.5) { const p = at(0, 0, on); w.collide(probe.set(...p), 0.3, () => { solid = true; }); if (p[1] - 0.2 < w.heightAt(p[0], p[2])) low = true; }
    if (low) out.push({ gate: i, kind: 'ground' }); else if (solid) out.push({ gate: i, kind: 'solid' });
    for (let k = i + 1; k < gates.length; k++) {
      const o = gates[k], next = k === i + 1 || (i === 0 && k === gates.length - 1 && gates.length > 2), d = Math.hypot(o.at[0] - g.at[0], o.at[1] - g.at[1], o.at[2] - g.at[2]);
      if (d < (next ? Math.max(2.5, (g.w + o.w) * 0.8) : (g.w + o.w) * 0.35)) out.push({ gate: i, other: k, kind: 'close' });
    }
  });
  return out;
}

/** Hidden characters go, except the two joiners that Indian scripts need. */
export const plainText = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').replace(/(?![\u200c\u200d])[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim() : '');
/** A name of a course or a mission from anywhere, made safe to show and to store. */
export const cleanName = (v: unknown, or = 'My course') => [...plainText(v)].slice(0, LIMITS.name).join('').trim() || or;

/** Check and round gates that came from outside. Null if any part of any gate is not right. */
export function cleanGates(map: MapId, list: unknown): Gate[] | null {
  if (!Array.isArray(list) || list.length > LIMITS.gates) return null;
  const far = reach(map), gates: Gate[] = [];
  for (const g of list as unknown[]) {
    if (!g || typeof g !== 'object') return null;
    const { at, heading, w, h, ghost } = g as Record<string, unknown>;
    if (!Array.isArray(at) || at.length !== 3) return null;
    const n = [...(at as unknown[]), heading, w, h];
    if (!n.every((x): x is number => typeof x === 'number' && Number.isFinite(x))) return null;
    const [x, y, z, a, b, k] = n.map((q) => Math.round(q * 10) / 10 + 0);
    if (Math.hypot(x, z) > far + 0.2 || y < -20 || y > 250 || b < LIMITS.w[0] || b > LIMITS.w[1] || k < LIMITS.h[0] || k > LIMITS.h[1]) return null;
    gates.push({ at: [x, y, z], heading: ((Math.round(a) % 360) + 360) % 360, w: b, h: k, ...(ghost === true ? { ghost: true } : {}) });
  }
  return gates;
}
/** How far from the middle of a map a gate may be. Free flight turns back a little further out. */
export const reach = (map: MapId) => getMap(map).size / 2 - 25;

/** Check every field of a course that came from outside. */
export function cleanCourse(v: unknown): Course | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  if (typeof c.map !== 'string' || !(MAP_IDS as string[]).includes(c.map)) return null;
  const map = c.map as MapId, gates = cleanGates(map, c.gates); if (!gates || gates.length < LIMITS.least) return null;
  const drone = typeof c.drone === 'string' && Object.hasOwn(DRONES, c.drone) ? c.drone : undefined;
  return { id: courseId(map, gates), name: cleanName(c.name), map, gates, ...(drone ? { drone } : {}) };
}
