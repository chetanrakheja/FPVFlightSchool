import type { Quaternion, Vector3 } from 'three';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { DRONES } from '../sim/drone';
import type { Course } from '../race/course';
import { pack, unpack } from '../race/ghost';
import { courseFrom, courseText } from '../race/share';
import { cleanNick } from './code';

/* Everything two computers say to each other. What arrives is checked here, and nowhere trusted before that. */
export const VERSION = 2, MOST = 4, MAX_TEXT = 6000;
export const LAPS = [1, 2, 3, 5];

/** What to fly together. In tag, `laps` is the number of minutes. */
export interface Plan { mode: 'free' | 'race' | 'tag'; map: MapId; course: Course | null; laps: number }
export type Phase = 'room' | 'fly' | 'results';
export interface Person {
  id: number; name: string; drone: string;
  ready: boolean; flying: boolean;
  /** Nothing heard for a moment. */
  weak: boolean;
  /** Gates passed in this race, and the milliseconds since the start at the last one. */
  passes: number; at: number;
}
/** The game of tag as the host sees it: who is it, milliseconds until that pilot can tag, how long each pilot was it, and who left the game early. */
export interface Tag { it: number; safe: number; times: [number, number][]; out: number[] }
export interface State { /** Only in a game of tag. Older versions do not know it and skip it. */ tag?: Tag; phase: Phase; round: number; /** Milliseconds until the race is closed, once somebody has finished. */ closes: number | null; people: Person[] }

export type Up = { t: 'hi'; v: number; name: string; drone: string; /** This version can play tag. Older ones do not say so. */ tag?: true } | { t: 'me'; round: number; ready: boolean; flying: boolean; drone: string } | { t: 'pass'; round: number; n: number; at: number } | { t: 'pong'; k: number } | { t: 'bye' };
export type Down = { t: 'welcome'; v: number; id: number } | { t: 'plan'; plan: Plan } | { t: 'state'; state: State } | { t: 'go'; round: number; wait: number } | { t: 'note'; what: 'joined' | 'left' | 'lost'; name: string } | { t: 'ping'; k: number } | { t: 'bye'; why: 'full' | 'version' | 'end' | 'noise' };

const int = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b;
const bool = (v: unknown): v is boolean => typeof v === 'boolean';
const drone = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(DRONES, v);
const HOUR = 36e5;
type Raw = Record<string, unknown>;
function open(text: unknown): Raw | null { if (typeof text !== 'string' || text.length > MAX_TEXT) return null; try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } }

/** A message from a friend to the host. Null when any part is wrong. */
export function readUp(text: unknown): Up | null {
  const m = open(text); if (!m) return null;
  switch (m.t) {
    case 'hi': return int(m.v, 0, 999) && drone(m.drone) ? { t: 'hi', v: m.v, name: cleanNick(m.name), drone: m.drone, ...(m.tag === 1 ? { tag: true as const } : {}) } : null;
    case 'me': return int(m.round, 0, 1e6) && bool(m.ready) && bool(m.flying) && drone(m.drone) ? { t: 'me', round: m.round, ready: m.ready, flying: m.flying, drone: m.drone } : null;
    case 'pass': return int(m.round, 1, 1e6) && int(m.n, 1, 1000) && int(m.at, 0, HOUR) ? { t: 'pass', round: m.round, n: m.n, at: m.at } : null;
    case 'pong': return int(m.k, 0, 1e9) ? { t: 'pong', k: m.k } : null;
    case 'bye': return { t: 'bye' };
    default: return null;
  }
}
const WHAT = ['joined', 'left', 'lost'] as const, WHY = ['full', 'version', 'end', 'noise'] as const, PHASES = ['room', 'fly', 'results'] as const;
/** A message from the host to a friend. */
export function readDown(text: unknown): Down | null {
  const m = open(text); if (!m) return null;
  switch (m.t) {
    case 'welcome': return int(m.v, 0, 999) && int(m.id, 1, MOST - 1) ? { t: 'welcome', v: m.v, id: m.id } : null;
    case 'plan': { const plan = readPlan(m); return plan && { t: 'plan', plan }; }
    case 'state': {
      const phase = PHASES.find((p) => p === m.phase); if (!phase || !int(m.round, 0, 1e6) || !(m.closes === null || int(m.closes, 0, HOUR)) || !Array.isArray(m.people) || m.people.length < 1 || m.people.length > MOST) return null;
      const people: Person[] = [];
      for (const p of m.people as unknown[]) {
        if (!Array.isArray(p) || p.length !== 6) return null; const [id, name, d, bits, passes, at] = p as unknown[];
        if (!int(id, 0, MOST - 1) || people.some((q) => q.id === id) || !drone(d) || !int(bits, 0, 7) || !int(passes, 0, 1000) || !int(at, 0, HOUR)) return null;
        people.push({ id, name: cleanNick(name), drone: d, ready: !!(bits & 1), flying: !!(bits & 2), weak: !!(bits & 4), passes, at });
      }
      const tag = m.tag === undefined ? undefined : readTag(m.tag); if (tag === null) return null;
      return { t: 'state', state: { phase, round: m.round, closes: m.closes as number | null, people, ...(tag ? { tag } : {}) } };
    }
    case 'go': return int(m.round, 1, 1e6) && int(m.wait, 0, 10000) ? { t: 'go', round: m.round, wait: m.wait } : null;
    case 'note': { const what = WHAT.find((w) => w === m.what); return what ? { t: 'note', what, name: cleanNick(m.name) } : null; }
    case 'ping': return int(m.k, 0, 1e9) ? { t: 'ping', k: m.k } : null;
    case 'bye': { const why = WHY.find((w) => w === m.why); return why ? { t: 'bye', why } : null; }
    default: return null;
  }
}
function readTag(v: unknown): Tag | null {
  if (!Array.isArray(v) || v.length !== 4) return null; const [it, safe, times, out] = v as unknown[], id = (x: unknown): x is number => int(x, 0, MOST - 1);
  if (!id(it) || !int(safe, 0, 60000) || !Array.isArray(times) || times.length > MOST || !Array.isArray(out) || out.length > MOST || !(out as unknown[]).every(id)) return null;
  const list: [number, number][] = []; for (const t of times as unknown[]) { if (!Array.isArray(t) || t.length !== 2 || !id(t[0]) || !int(t[1], 0, HOUR) || list.some(([i]) => i === t[0])) return null; list.push([t[0], t[1]]); }
  return list.some(([i]) => i === it) ? { it, safe, times: list, out: [...out] as number[] } : null;
}
export const planText = (p: Plan) => JSON.stringify({ t: 'plan', mode: p.mode, map: p.map, laps: p.laps, course: p.course ? courseText(p.course) : '' });
function readPlan(m: Raw): Plan | null {
  if (!(m.mode === 'free' || m.mode === 'race' || m.mode === 'tag') || typeof m.map !== 'string' || !(MAP_IDS as string[]).includes(m.map) || !LAPS.includes(m.laps as number) || typeof m.course !== 'string') return null;
  if (m.mode !== 'race') return { mode: m.mode, map: m.map as MapId, course: null, laps: m.laps as number };
  const course = courseFrom(m.course); return course && course.map === m.map ? { mode: 'race', map: course.map, course, laps: m.laps as number } : null;
}
export const stateText = (s: State) => JSON.stringify({ t: 'state', phase: s.phase, round: s.round, closes: s.closes, ...(s.tag ? { tag: [s.tag.it, s.tag.safe, s.tag.times, s.tag.out] } : {}), people: s.people.map((p) => [p.id, p.name, p.drone, (p.ready ? 1 : 0) + (p.flying ? 2 : 0) + (p.weak ? 4 : 0), p.passes, p.at]) });

/* Where a drone is, about 20 times a second: 18 bytes. A lost one does not matter, the next is already on its way. */
export const BYTES = 18;
export interface Spot { id: number; seq: number; /** Milliseconds on the sender's clock. */ time: number; crashed: boolean }
export function spotBytes(s: Spot, p: Vector3, q: Quaternion): Uint8Array<ArrayBuffer> { const b = new Uint8Array(BYTES), v = new DataView(b.buffer); v.setUint8(0, s.id + (s.crashed ? 16 : 0)); v.setUint8(1, VERSION); v.setUint16(2, s.seq & 0xffff); v.setUint32(4, s.time >>> 0); pack(v, 8, p, q); return b; }
export function readSpot(d: unknown, map: MapId, p: Vector3, q: Quaternion): Spot | null {
  const b = d instanceof ArrayBuffer ? new Uint8Array(d) : d instanceof Uint8Array ? d : null; if (!b || b.length !== BYTES || b[1] !== VERSION || (b[0] & 15) >= MOST || b[0] > 31) return null;
  const v = new DataView(b.buffer, b.byteOffset, BYTES); unpack(v, 8, p, q);
  if (Math.hypot(p.x, p.z) > getMap(map).size / 2 + 20 || p.y < -30 || p.y > 640 || !Number.isFinite(q.x + q.y + q.z + q.w)) return null;
  return { id: b[0] & 15, seq: v.getUint16(2), time: v.getUint32(4), crashed: b[0] > 15 };
}
/** True when `a` was sent after `b`. The counter starts again at 65536. */
export const newer = (a: number, b: number) => a !== b && ((a - b) & 0xffff) < 0x8000;

/** Allows so many a second, with some to spare for a burst. */
export class Allowance {
  private left: number; private at = 0; /** How many were refused lately. */ refused = 0;
  constructor(private readonly rate: number, private readonly burst: number) { this.left = burst; }
  take(now: number): boolean {
    const dt = Math.max(0, now - this.at) / 1000; this.at = now; this.left = Math.min(this.burst, this.left + dt * this.rate); this.refused = Math.max(0, this.refused - dt * this.rate);
    if (this.left < 1) { this.refused++; return false; } this.left--; return true;
  }
}
