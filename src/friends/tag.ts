import { Vector3 } from 'three';
import type { Person, Tag } from './wire';

/** Metres that count as a touch. Milliseconds: to get away at the start, and after each change. */
export const TAG = { near: 2.5, start: 8000, safe: 3000, /** A place older than this is not used. */ fresh: 1000 };

/** Where a pilot was a moment ago, and for how long nothing new has come. */
export type Where = (id: number, out: Vector3) => number | null;

/** The rules of tag. Only the host runs them, so all screens show the same game. */
export class TagGame {
  it: number; readonly times = new Map<number, number>(); readonly out = new Set<number>();
  /** The new "it" can tag nobody before this moment. Its clock runs all the same, or two pilots side by side could swap for ever at no cost. */
  safeUntil: number;
  private at: number; private readonly a = new Vector3(); private readonly b = new Vector3();
  /** `start` is the moment the game begins. `r` from 0 to 1 picks the first one. */
  constructor(players: number[], start: number, r: number, private readonly end: number) {
    // Only the time to get away at the start is free, because chance picked the first one.
    for (const id of players) this.times.set(id, 0);
    this.it = players[Math.min(players.length - 1, Math.floor(r * players.length))]; this.at = this.safeUntil = start + TAG.start;
  }
  /** Pilots still in the game. */
  get playing() { return [...this.times.keys()].filter((id) => !this.out.has(id)); }
  /** Count the time up to now, and never past the end of the game. */
  count(now: number) {
    const to = Math.min(now, this.end); if (to <= this.at) return; this.times.set(this.it, (this.times.get(this.it) ?? 0) + to - this.at); this.at = to;
  }
  private give(id: number, now: number) { this.it = id; this.safeUntil = now + TAG.safe; }
  /** Has "it" come close to somebody? True when the tag went on. */
  judge(now: number, people: Person[], where: Where): boolean {
    this.count(now); if (now < this.safeUntil || now >= this.end) return false;
    const old = where(this.it, this.a); if (old === null || old > TAG.fresh) return false;
    let best = TAG.near, to = -1;
    for (const id of this.playing) { if (id === this.it || !people.some((p) => p.id === id && p.flying)) continue; const age = where(id, this.b); if (age === null || age > TAG.fresh) continue; const d = this.a.distanceTo(this.b); if (d < best) { best = d; to = id; } }
    if (to < 0) return false; this.give(to, now); return true;
  }
  /** Somebody gave up or lost the line. `gone` also forgets the time, because a new friend may get the same place in the room. Whoever was "it" least takes over. */
  leave(id: number, now: number, gone: boolean) {
    if (!this.times.has(id)) return; this.count(now); this.out.add(id);
    if (this.it === id) { const next = this.playing.sort((a, b) => this.times.get(a)! - this.times.get(b)! || a - b)[0]; if (next !== undefined) this.give(next, now); }
    if (gone && this.it !== id) { this.times.delete(id); this.out.delete(id); }
  }
  state(now: number): Tag { return { it: this.it, safe: Math.max(0, Math.min(60000, Math.round(this.safeUntil - now))), times: [...this.times].map(([id, t]) => [id, Math.round(t)]), out: [...this.out] }; }
}

/** What a screen shows between two messages of the host: the clock of "it" goes on by itself. */
export function timeOf(t: Tag, id: number, passed: number): number { const own = t.times.find(([i]) => i === id)?.[1] ?? 0; return id === t.it ? own + passed : own; }
/** The least time wins. Pilots who left early come last. */
export const tagPlaces = (people: Person[], t: Tag, passed = 0) => people.filter((p) => t.times.some(([i]) => i === p.id)).sort((a, b) => Number(t.out.includes(a.id)) - Number(t.out.includes(b.id)) || timeOf(t, a.id, passed) - timeOf(t, b.id, passed) || a.id - b.id);
