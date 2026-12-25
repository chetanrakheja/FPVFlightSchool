import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { beam } from '../src/sim/build';
import { Drone, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { ARENA, ENERGY, FARM, QUAKE, VILLAGE, WAREHOUSE, type Rect } from '../src/sim/sites';
import { World, type V3 } from '../src/sim/world';

function clear(w: World, area: Rect, bottom: number, top: number) {
  const p = new Vector3(), fail = () => { throw Error(w.map.id + ' blocked at ' + p.toArray()); };
  for (let x = area.x0; x <= area.x1; x += 0.5) for (let z = area.z0; z <= area.z1; z += 0.5) {
    if (w.heightAt(x, z) > bottom) throw Error('Raised ground');
    for (let y = bottom; y <= top; y += 0.5) w.collide(p.set(x, y, z), 0.44, fail);
  }
}
const square = ([x, , z]: V3, r: number) => ({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
function solid(w: World, x: number, y: number, z: number) {
  let hit = false;
  w.collide(new Vector3(x, y, z), 0.1, () => { hit = true; });
  expect(hit, [x, y, z].join(',')).toBe(true);
}

it('tilts a thin beam across grid cells and rotates its contact normal back', () => {
  const w = new World({ ...getMap('farm'), props: [beam([0, 0, 0], [18, 30, 24], 0.08, 'dark')] });
  solid(w, 17.1, 28.5, 22.8);
  const n = new Vector3(-0.6, 1, -0.8).normalize(), p = new Vector3(9, 15, 12).addScaledVector(n, 0.09);
  let hits = 0;
  w.collide(p, 0.1, ({ normal, depth }) => { hits++; expect(depth).toBeCloseTo(0.05); expect(normal.dot(n)).toBeCloseTo(1); });
  w.collide(p.addScaledVector(n, 0.1), 0.1, () => hits++);
  expect(hits).toBe(1);
});

it('keeps the first six metres clear', () => {
  for (const id of ['farm', 'village', 'energy', 'warehouse', 'quake', 'arena'] as const) {
    const map = getMap(id);
    expect(map.start.at).toEqual([0, 0, 0]);
    clear(new World(map), square(map.start.at, 6), 0, 6);
  }
});

it('leaves both crops open with a solid line to the north', () => {
  const w = new World(getMap('farm'));
  for (const area of [FARM.spray, FARM.survey]) clear(w, area, 1, 15);
  solid(w, 15, FARM.wireY, FARM.wireZ);
});

it('keeps the village road, post and survey air clear', () => {
  const w = new World(getMap('village'));
  clear(w, VILLAGE.survey, 9.45, 22);
  clear(w, square(VILLAGE.post, 4), 0, 15);
  VILLAGE.road.forEach(([x, z], i, road) => {
    const [a, b] = road[(i + 1) % road.length];
    clear(w, { x0: Math.min(x, a) - 3, x1: Math.max(x, a) + 3, z0: Math.min(z, b) - 3, z1: Math.max(z, b) + 3 }, 0, 8.5);
  });
});

it('lands on the open school roof and still hits the wall', () => {
  const w = new World(getMap('village')), [x, y, z] = VILLAGE.roof;
  clear(w, square(VILLAGE.roof, 4.5), y + 0.45, 20);
  for (const a of [-4.5, 4.5]) for (const b of [-4.5, 4.5]) expect(w.heightAt(x + a, z + b)).toBe(y);
  solid(w, x + 12, y - 2, z);
  const d = new Drone();
  d.spawn({ at: [x, y + 0.3, z], air: true, heading: 0 }, w);
  d.freeze = 0;
  for (let i = 0; i < 500; i++) d.step(STEP, { pitch: 0, yaw: 0, roll: 0, throttle: 0 }, w);
  expect(d.onGround).toBe(true); expect(d.crashed).toBe(false); expect(d.pos.y - y).toBeGreaterThanOrEqual(0.049); expect(d.pos.y - y).toBeLessThan(0.071);
});

it('places the rotor, insulators, wires and solar rows', () => {
  const w = new World(getMap('energy'));
  for (const a of [0, 2 * Math.PI / 3, -2 * Math.PI / 3]) solid(w, Math.sin(a) * 17, ENERGY.hubY + Math.cos(a) * 17, ENERGY.rotorZ);
  for (const [x, z] of ENERGY.pylons) for (const s of [-1, 1]) solid(w, x + s * ENERGY.insX, ENERGY.insY, z);
  solid(w, -65, 16.9, -60);
  clear(w, ENERGY.solar, 2.65, 10);
  for (let z = ENERGY.solar.z0 + 3; z < ENERGY.solar.z1; z += ENERGY.solarPitch) solid(w, 33, 1.4, z);
});

it('keeps the warehouse aisles open along their full length', () => {
  const w = new World(getMap('warehouse')), { racks, rackW, rackZ0, rackZ1, ceiling } = WAREHOUSE;
  for (let i = 1; i < racks.length; i++) {
    const l = racks[i - 1] + rackW / 2, r = racks[i] - rackW / 2;
    expect(r - l).toBeCloseTo(6.4);
    clear(w, { x0: l + 0.45, x1: r - 0.45, z0: rackZ0, z1: rackZ1 }, 0, ceiling - 0.5);
  }
  solid(w, 0, ceiling, 0);
});

it('leaves room to approach each rescue point and the drop', () => {
  const w = new World(getMap('quake'));
  for (const at of [...QUAKE.people, QUAKE.drop]) clear(w, square(at, 4), 0, 30);
});

it('keeps the fairground clear for games', () => clear(new World(getMap('arena')), ARENA.clear, 0, 25));
