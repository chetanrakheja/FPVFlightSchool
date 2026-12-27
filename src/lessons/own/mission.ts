import { bareWorld, blocked, cleanName, hashText, reach, suits } from '../../race/course';
import { getMap, MAP_IDS, type MapId } from '../../sim/maps';
import { headingVec, World, type V3 } from '../../sim/world';
import type { Lesson, Step } from '../types';

/** The kinds of task a player can put in a mission. The place in this list goes into links, so add new ones only at the end. */
export const KINDS = ['fly', 'land', 'parcel', 'coins', 'photo', 'charge'] as const;
export type Kind = (typeof KINDS)[number];
/**
 * One task. Every kind uses the same fields, so there is one check for all of them.
 * `at` is the point, the pad, the parcel, the middle of the coins, the thing to photograph, or the charging pad. `to` is where a parcel goes.
 * `size` is a radius, or the distance of a photo. `turn` is the way the camera looks. `n` is the number of coins, or which charging pad.
 */
export interface Task { kind: Kind; at: V3; to: V3; turn: number; size: number; n: number }
/** A mission somebody made. Plain data, so it can be saved, shared and sent. `par` is the time for the third star. */
export interface Mission { id: string; name: string; map: MapId; par: number; tasks: Task[] }

export const MOST_TASKS = 12, PAR = [10, 1800] as const, HIGH = 100, OWN = 'own-';
/** Sizes: smallest, biggest, usual, and usual on a map for the tiny drone. */
export const SPEC: Record<Kind, { name: string; size: [number, number, number, number]; n: [number, number, number]; /** In the air, so it has a height. */ air: boolean }> = {
  fly: { name: 'Fly to a point', size: [0.5, 5, 2, 0.7], n: [0, 0, 0], air: true },
  land: { name: 'Land on a pad', size: [0.6, 3, 1.5, 0.7], n: [0, 0, 0], air: false },
  parcel: { name: 'Bring a parcel', size: [1, 5, 2.5, 1.2], n: [0, 0, 0], air: false },
  coins: { name: 'Collect coins', size: [1, 20, 6, 1.5], n: [2, 12, 6], air: true },
  photo: { name: 'Take a photo', size: [1, 12, 5, 1.5], n: [0, 0, 0], air: true },
  charge: { name: 'Charge', size: [1, 1, 1, 1], n: [0, 9, 1], air: false },
};
export const isOwn = (l: Pick<Lesson, 'id'>) => l.id.startsWith(OWN);
/** Maps for the tiny drone get smaller tasks. */
export const tiny = (map: MapId) => suits(getMap(map)) === 'whoop';
export const pads = (map: MapId) => getMap(map).chargers ?? [];

const worlds = new Map<MapId, World>();
/** The map as a mission is flown in it, with the gates it always has. */
export function missionWorld(id: MapId): World { let w = worlds.get(id); if (!w) worlds.set(id, (w = getMap(id).circuit?.some((g) => !g.ghost) ? new World(getMap(id)) : bareWorld(id))); return w; }

const tenth = (v: number) => Math.round(v * 10) / 10 + 0;
/** Where the drone stands to take this photo. */
export function stand(t: Task): V3 { const f = headingVec(t.turn); return [t.at[0] - f.x * t.size, t.at[1], t.at[2] - f.z * t.size]; }
export const coinsOf = (t: Task): V3[] => Array.from({ length: t.n }, (_, i) => { const a = (t.turn + (i / t.n) * 360) * (Math.PI / 180); return [t.at[0] + Math.sin(a) * t.size, t.at[1], t.at[2] - Math.cos(a) * t.size]; });

/** Check and round one task that came from outside. Null if any part is not right. */
function cleanTask(map: MapId, v: unknown): Task | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>, kind = KINDS.find((k) => k === o.kind); if (!kind) return null;
  const point = (p: unknown): V3 | null => {
    if (!Array.isArray(p) || p.length !== 3 || !(p as unknown[]).every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
    const [x, y, z] = (p as number[]).map(tenth); return Math.hypot(x, z) <= reach(map) + 0.2 && y >= -20 && y <= 250 ? [x, y, z] : null;
  };
  const s = SPEC[kind], { turn, size, n } = o, num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  let at = point(o.at), to = point(o.to); if (!at || !to || !num(turn) || !num(size) || !num(n) || Math.abs(turn) > 3600) return null;
  if (size < s.size[0] || size > s.size[1] || !Number.isInteger(n) || n < s.n[0] || n > s.n[1]) return null;
  // Things on the ground stand on the ground of this map, whatever the link says.
  const down = (p: V3): V3 => [p[0], missionWorld(map).heightAt(p[0], p[2]), p[2]];
  if (kind === 'charge') { const c = pads(map)[n]; if (!c) return null; at = [...c.at]; }
  if (kind === 'land' || kind === 'parcel') at = down(at);
  to = kind === 'parcel' ? down(to) : [...at];
  return { kind, at, to, turn: ((Math.round(turn) % 360) + 360) % 360, size: tenth(size), n };
}
export function cleanTasks(map: MapId, list: unknown): Task[] | null {
  if (!Array.isArray(list) || list.length > MOST_TASKS) return null;
  const out: Task[] = []; for (const v of list as unknown[]) { const t = cleanTask(map, v); if (!t) return null; out.push(t); }
  return out;
}
export const isMap = (v: unknown): v is MapId => typeof v === 'string' && (MAP_IDS as string[]).includes(v);
/** Check every field of a mission that came from outside. */
export function cleanMission(v: unknown): Mission | null {
  if (!v || typeof v !== 'object') return null;
  const { map, name, par, tasks } = v as Record<string, unknown>;
  if (!isMap(map) || typeof par !== 'number' || !Number.isInteger(par) || par < PAR[0] || par > PAR[1]) return null;
  const list = cleanTasks(map, tasks); if (!list?.length) return null;
  // The same tasks with the same time are the same mission on every computer. The name does not count.
  const id = OWN + hashText(map + JSON.stringify([par, list.map((t) => [KINDS.indexOf(t.kind), ...t.at, ...t.to, t.turn, t.size, t.n].map((x) => Math.round(x * 10)))]));
  return { id, name: cleanName(name, 'My mission'), map, par, tasks: list };
}

/** Seconds that leave some room for a calm pilot. */
export function suggest(map: MapId, tasks: Task[]): number {
  const last = getMap(map).start.at; let p: V3 = [last[0], last[1] + 2, last[2]], t = 12;
  const go = (q: V3, speed = 3) => { t += Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.5, q[2] - p[2]) / speed; p = q; };
  for (const k of tasks) {
    if (k.kind === 'parcel') { go(k.at); go(k.to, 2.2); t += 26; } else if (k.kind === 'coins') { for (const c of coinsOf(k)) { go(c, 2); t += 1.5; } } else if (k.kind === 'photo') { go(stand(k)); t += 9; } else { go(k.at); t += { fly: 7, land: 16, charge: 28 }[k.kind]; }
  }
  return Math.max(PAR[0], Math.min(PAR[1], Math.ceil((t * 1.25) / 5) * 5));
}

/** A height that is safely above everything on the straight way between two places, or nothing when the way is clear or there is a roof. */
function above(w: World, a: V3, b: V3): number | undefined {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(long / 1.5), low = Math.max(a[1], b[1]) + 3, most = 60; let top = -99;
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[2] + ((b[2] - a[2]) * i) / n; let y = most; while (y > low && !blocked(w, x, y, z, 0.6)) y -= 0.5;
    // Something hangs over one of the ends: going up first would not help.
    if ((i === 0 || i === n) && y > low) return undefined;
    top = Math.max(top, y > low ? y : -99);
  }
  return top > low && top < most - 3 ? top + 2 : undefined;
}

/** The mission as the lesson engine flies it. */
export function toLesson(m: Mission): Lesson {
  const w = missionWorld(m.map), small = tiny(m.map), up = small ? 1.3 : 2.5, s = getMap(m.map).start, steps: Step[] = [
    { kind: 'arm', text: '{Arm}.', hint: { throttle: 0 }, start: { at: s.at, heading: s.heading } },
    { kind: 'hover', at: [s.at[0], s.at[1] + up, s.at[2]], r: small ? 1 : 2, tall: small ? 0.5 : 1.2, hold: 1, text: `{T+} to take off. Go up to the orange box, about ${up} m.` }];
  let from: V3 = s.at, down = false;
  for (const t of m.tasks) {
    if (down) steps.push({ kind: 'arm', text: 'Start again: {arm}.', hint: { throttle: 0 } });
    down = t.kind === 'land' || t.kind === 'charge'; const flat: [number, number] = [t.at[0], t.at[2]];
    if (t.kind === 'fly') steps.push({ kind: 'hover', at: t.at, r: t.size, tall: Math.max(0.4, t.size * 0.6), hold: 2, text: 'Fly to the orange box. Stay in it for 2 seconds.' });
    if (t.kind === 'land') steps.push({ kind: 'land', at: flat, r: t.size, high: above(w, from, t.at), text: 'Land on the pad. Then {disarm}.', tip: 'Stop above it first. Then sink slowly.' });
    if (t.kind === 'parcel') steps.push(
      { kind: 'pickup', at: t.at, cargo: { what: 'parcel', name: 'parcel', grams: small ? 8 : 150 }, text: 'Pick up the parcel. Come down over it slowly until it hooks on.' },
      { kind: 'drop', at: t.to, r: t.size, soft: 1.2, high: above(w, t.at, t.to), text: 'Bring the parcel to the target. Come down over it, then {release}.', tip: 'The parcel swings. Fly gently and stop early.' });
    if (t.kind === 'coins') steps.push({ kind: 'collect', what: 'coin', items: coinsOf(t), r: small ? 0.5 : 1.4, text: `Collect all ${t.n} coins.`, tip: 'Stop, turn to the next coin, match its height, then go.' });
    if (t.kind === 'photo') steps.push({ kind: 'inspect', parts: [{ at: t.at, name: 'photo', side: (t.turn + 180) % 360 }], near: t.size * 0.65, far: t.size * 1.35, hold: 1.5, tilt: 0, text: 'Take the photo. Keep the white ring in the middle of the picture and hold still.' });
    if (t.kind === 'charge') steps.push({ kind: 'charge', at: flat, r: pads(m.map)[t.n].r, to: 0.9, high: above(w, from, t.at), text: 'Land on the charging pad. Then {disarm} and wait for 90%.' });
    from = t.kind === 'parcel' ? t.to : t.kind === 'photo' ? stand(t) : t.at;
  }
  return { id: m.id, title: m.name, goal: '', brief: [], map: m.map, mode: 'angle', view: 'fpv', tilt: 10, par: m.par, drone: small ? 'whoop' : 'trainer', ...(m.tasks.some((t) => t.kind === 'charge') ? { battery: 0.5 } : {}), steps };
}
