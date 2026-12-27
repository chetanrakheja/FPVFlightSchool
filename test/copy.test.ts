import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Copy, SHOWS, track, type Show } from '../src/modes/copy';
import { MODES } from '../src/modes';
import { Drone, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { World, type V3 } from '../src/sim/world';
import { hits, idle, ModePilot } from './mode-pilot';

const make = (s: Show, help = false) => new Copy(getMap(s.map), new Drone(), undefined, s, help), show = (id: string) => SHOWS.find((s) => s.id === id)!;
const watch = (f: Copy) => { for (let t = 0; t < 90 && f.phase === 'watch'; t += STEP) f.tick(idle); expect(f.phase).toBe('fly'); };
/** Follows the flight with sticks, this many seconds later and this far to the side. */
const fly = (f: Copy, late = 0, side = 0) => { const p = new ModePilot(f), path = f.track.path; for (let t = 0; t < 120 && !f.result; t += STEP) { const i = Math.max(0, Math.min(path.length - 1, Math.round((f.clock + 0.75 - late) * 10))), q = path[i]; p.go([q.x + side, Math.max(1, q.y), q.z] as V3, 7); } return f; };

describe('copy the pilot', () => {
  it('has easy, medium and hard flights, each with its own name', () => { expect(new Set(SHOWS.map((s) => s.level)).size).toBe(3); expect(new Set(SHOWS.map((s) => s.id)).size).toBe(SHOWS.length); expect(MODES.some((m) => m.id === 'copy')).toBe(true); });
  it.each(SHOWS.map((s) => [s.id, s] as const))('%s: the demo pilot flies it to the end without a touch, and it is short', (_id, s) => {
    const { ghost, path, moves } = track(s), w = new World(getMap(s.map)); expect(ghost.time).toBeGreaterThan(8); expect(ghost.time).toBeLessThan(50); expect(path.at(-1)!.distanceTo(new Vector3(...s.legs.at(-1)!.at))).toBeLessThan(0.6);
    expect(path.slice(5).some((p) => hits(w, p, 0.3))).toBe(false); expect(moves.length).toBe(new Set(s.legs.map((l, i) => (l.say === s.legs[i - 1]?.say ? 'same' : i))).size - (s.legs.some((l, i) => l.say === s.legs[i - 1]?.say) ? 1 : 0)); moves.forEach((m, i) => { if (i) expect(m.from).toBeGreaterThan(moves[i - 1].from); });
  });
  it.each(SHOWS.map((s) => [s.id, s] as const))('%s: a pilot who follows it scores high', (_id, s) => { const f = make(s); watch(f); fly(f); expect(f.crashes).toBe(0); expect(f.score, JSON.stringify(f.result)).toBeGreaterThan(85); expect(f.result!.rows[0][1]).toBe(String(f.score)); }, 60000);
  it('being late costs less than being somewhere else, and both cost points', () => {
    const run = (late: number, side: number) => { const f = make(show('square')); watch(f); return fly(f, late, side); }, good = run(0, 0), late = run(1, 0), side = run(0, 3), gone = run(0, 40);
    expect(late.score).toBeLessThan(good.score - 8); expect(side.score).toBeLessThan(good.score - 25); expect(late.score).toBeGreaterThan(side.score); expect(gone.score).toBeLessThan(5); expect(late.parts[1]).toBeLessThan(0.7); expect(late.parts[0]).toBeGreaterThan(0.85);
  }, 60000);
  it('hanging over the pad is not a copy', () => { const f = make(show('out')); watch(f); const p = new ModePilot(f); for (let t = 0; t < 90 && !f.result; t += STEP) p.go([0, 3, 0], 3); expect(f.result).not.toBeNull(); expect(f.score).toBeLessThan(45); });
  it('the clock and the points wait for the first take-off', () => { const f = make(show('out')); watch(f); for (let i = 0; i < 2000; i++) f.tick(idle); expect([f.clock, f.score, f.drone.armed]).toEqual([0, 0, false]); expect(f.result).toBeNull(); });
  it('Restart skips the show, shows it again on the ground, and begins the try again in the air', () => {
    const f = make(show('out')); expect(f.phase).toBe('watch'); for (let i = 0; i < 3000; i++) f.tick(idle); expect(f.drone.pos.y).toBeGreaterThan(1); f.reset(); expect(f.phase).toBe('fly'); expect(f.drone.onGround).toBe(true); expect(f.drone.pos.y).toBeLessThan(0.1); expect(f.drone.armed).toBe(false);
    f.reset(); expect(f.phase).toBe('watch'); f.reset(); const p = new ModePilot(f); for (let i = 0; i < 3000; i++) p.go([0, 3, 0]); expect(f.score).toBeGreaterThan(0); f.reset(); expect([f.phase, f.clock, f.score, f.started]).toEqual(['fly', 0, 0, false]);
  });
  it('after a crash the try begins again at zero', () => { const f = make(show('out')); watch(f); const p = new ModePilot(f); for (let i = 0; i < 2000; i++) p.go([0, 3, 0]); f.drone.crashed = true; for (let i = 0; i < 1100; i++) f.tick(idle); expect([f.phase, f.crashes, f.clock, f.score]).toEqual(['fly', 1, 0, 0]); expect(f.result).toBeNull(); });
});
