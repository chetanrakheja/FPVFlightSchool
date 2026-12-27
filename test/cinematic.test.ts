import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Cinematic, CRASH } from '../src/modes/cinematic';
import { FILMS } from '../src/modes/films';
import { LABEL, PARTS, WORTH } from '../src/modes/reel';
import { STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { World } from '../src/sim/world';
import { FilmPilot } from './film-pilot';
import { hits, idle } from './mode-pilot';

const make = (i: number) => new Cinematic(FILMS[i], FilmPilot.drone());
describe('films', () => {
  it('are shot on at least three maps, along lines with free air', () => {
    expect(new Set(FILMS.map((f) => f.map)).size).toBeGreaterThanOrEqual(3); expect(new Set(FILMS.map((f) => f.id)).size).toBe(FILMS.length);
    for (const f of FILMS) { const w = new World(getMap(f.map)); for (const s of f.shots) for (const p of s.path) expect(hits(w, new Vector3(...p), 1.8), `${f.id}, ${s.name}, ${p}`).toBe(false); }
  });
  it('a fly-past keeps one height', () => { for (const f of FILMS) for (const s of f.shots.filter((x) => x.name.startsWith('Fly past'))) expect(new Set(s.path.map((p) => p[1])).size).toBe(1); });
});
describe('the score', () => {
  it('is worth 100 points in all', () => expect(PARTS.reduce((n, p) => n + WORTH[p], 0)).toBe(100));
  it.each(FILMS.map((f, i) => [f.id, i] as const))('%s: a smooth flight is a very good film', (_id, i) => {
    const f = new FilmPilot(make(i)).run(); expect(f.result, f.text).not.toBeNull(); expect(f.crashes).toBe(0); expect(f.takes).toBe(1);
    expect(f.reels).toHaveLength(3); expect(f.score).toBeGreaterThan(90); expect(f.result!.notes!.join()).toMatch(/clean film/); expect(f.result!.rows.map(([a]) => a)).toEqual([...PARTS.map((p) => LABEL[p]), 'Takes']);
  }, 60000);
  it.each(FILMS.map((f, i) => [f.id, i] as const))('%s: a jerky flight along the same lines costs many points, and says why', (_id, i) => {
    const f = new FilmPilot(make(i), { jerky: true }).run(); expect(f.result, f.text).not.toBeNull();
    expect(f.score).toBeLessThan(65); for (const r of f.reels) { expect(r.points.hands).toBeLessThan(WORTH.hands * 0.3); expect(r.points.movement).toBeLessThan(WORTH.movement * 0.75); expect(r.points.picture).toBeGreaterThan(WORTH.picture * 0.8); }
    expect(f.result!.notes!.join()).toMatch(/sticks moved in jerks/);
  }, 60000);
  it('a subject outside the picture, a changing speed and a wrong height cost their own points', () => {
    const fly = (o: ConstructorParameters<typeof FilmPilot>[1]) => new FilmPilot(make(0), o).run(), blind = fly({ look: false }), surge = fly({ surge: true }), high = fly({ high: 4.5 });
    expect(blind.reels[1].points.picture).toBeLessThan(WORTH.picture * 0.5); expect(blind.reels[1].points.hands).toBeGreaterThan(WORTH.hands * 0.8); expect(blind.result!.notes!.join()).toMatch(/water tower was out of the picture for \d+%/);
    expect(surge.reels[1].points.speed).toBeLessThan(WORTH.speed * 0.6); expect(surge.reels[1].points.picture).toBeGreaterThan(WORTH.picture * 0.8); expect(surge.result!.notes!.join()).toMatch(/speed changed between/);
    expect(high.reels[1].points.line).toBeLessThan(WORTH.line * 0.6); expect(high.reels[1].why('line')).toMatch(/left the line by up to [45] m/);
  }, 60000);
});
describe('takes', () => {
  /** Fly until the camera has run for some seconds. */
  const rolling = (sec: number) => { const f = make(0), p = new FilmPilot(f); for (let t = 0; t < 200 && (f.reel?.time ?? 0) < sec; t += STEP) p.step(); expect(f.stage).toBe('film'); return { f, p }; };
  it('the camera waits for a still drone with the subject in the picture', () => {
    const f = make(0); for (let i = 0; i < 1000; i++) f.tick(idle); expect(f.stage).toBe('go'); expect(f.text).toMatch(/\{Arm\}/);
    const at = f.shot.path[0]; f.started = true; f.reset(); f.drone.spawn({ at, heading: 180, air: true }, f.world); f.drone.freeze = 0;
    for (let i = 0; i < 1500; i++) f.tick({ ...idle, throttle: 0.5 }); expect(f.stage).toBe('go'); expect(f.text).toMatch(/temple is to the .*\{Y[+-]\}/);
  });
  it('a restart is a new take for free, and a crash costs points', () => {
    const { f } = rolling(3); f.reset(); expect(f.stage).toBe('go'); expect(f.takes).toBe(2); expect(f.spoiled).toBe(0); expect(f.drone.pos.distanceTo(new Vector3(...f.shot.path[0]))).toBeLessThan(0.01);
    const b = rolling(3); b.f.drone.crashed = true; for (let i = 0; i < 2 / STEP; i++) b.f.tick(idle); expect(b.f.spoiled).toBe(1); expect(b.f.takes).toBe(2);
    b.p.run(); expect(b.f.result!.notes!.join()).toMatch(/ended in a crash/); expect(b.f.score).toBeLessThanOrEqual(100 - CRASH);
  }, 60000);
});
