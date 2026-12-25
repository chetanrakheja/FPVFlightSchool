import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { GateWatch } from '../src/lessons/runner';
import { beam } from '../src/sim/build';
import { Drone, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { ARENA, ENERGY, FARM, HOUSE, QUAKE, STADIUM, VILLAGE, WAREHOUSE, type Rect } from '../src/sim/sites';
import { headingVec, World, type V3 } from '../src/sim/world';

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
  for (const id of ['farm', 'village', 'energy', 'warehouse', 'quake', 'arena', 'stadium'] as const) {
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

function fly(w: World, route: V3[]) {
  const pos = new Vector3(), blocked = () => { throw Error('Blocked at ' + pos.toArray()); };
  for (let i = 1; i < route.length; i++) {
    const a = new Vector3(...route[i - 1]), b = new Vector3(...route[i]), n = Math.ceil(a.distanceTo(b) / 0.03);
    for (let j = 0; j <= n; j++) w.collide(pos.lerpVectors(a, b, j / n), 0.06, blocked);
  }
}

it('flies a whoop from the garden through every opening and around the course', () => {
  const map = getMap('house'), w = new World(map);
  expect(map.start).toEqual({ at: [0, 0, 0], heading: 0 });
  clear(w, square(map.start.at, 3), 0, 3);
  for (const g of [...HOUSE.doors, ...HOUSE.windows]) {
    const direction = headingVec(g.heading), centre = new Vector3(...g.at);
    expect(g.w).toBeGreaterThanOrEqual(HOUSE.doors.includes(g) ? 0.9 : 1.1);
    expect(g.h).toBeGreaterThanOrEqual(HOUSE.doors.includes(g) ? 2.1 : 1.1);
    fly(w, [-0.6, 0.6].map(t => centre.clone().addScaledVector(direction, t).toArray()));
  }
  fly(w, [[0, 1.1, 0], ...HOUSE.loop, HOUSE.loop[0]]);
  const gates = map.circuit!, watch = new GateWatch(), drone = new Drone();
  let passed = 0;
  for (const [i, point] of HOUSE.loop.entries()) {
    const a = new Vector3(...HOUSE.loop[(i + HOUSE.loop.length - 1) % HOUSE.loop.length]), b = new Vector3(...point);
    for (let j = 0; j <= 100 && passed < gates.length; j++) {
      drone.pos.lerpVectors(a, b, j / 100);
      if (watch.update(gates[passed], drone) === 'pass') { passed++; watch.reset(); }
    }
  }
  expect(passed).toBe(8);
  fly(w, [[-6.2, 1, -6.2], [-6.2, 4.3, -11.5], [-5, 4.3, -13], [-5, 4.5, -3], [-5, 1, -1]]);
});

it('keeps furniture solid with space below the table and chairs', () => {
  const w = new World(getMap('house'));
  solid(w, -1.9, 0.4, -9.8); solid(w, 0, 2.55, -9); solid(w, 4.5, 0.75, -8);
  solid(w, 3.72, 0.44, -8.48); solid(w, 4.07, 0.3, -8.88); solid(w, 4, 0.6, -15.5);
  solid(w, -5.6, 0.5, -14.5); solid(w, 1.46, 0.5, -14.5); solid(w, 5, 4.4, -13);
  fly(w, [[4.5, 0.35, -9.6], [4.5, 0.35, -6.5]]);
  fly(w, [[3, 0.2, -8.48], [6, 0.2, -8.48]]);
});

it('leaves room under each bar and on both sides of the slalom poles', () => {
  const w = new World(getMap('stadium'));
  for (const [x, z] of STADIUM.poles) {
    solid(w, x, 2, z);
    for (const s of [-1, 1]) clear(w, square([x + s * 2.6, 0, z], 1.5), 0.5, 3.5);
  }
  for (const [x, h, z] of STADIUM.bars) {
    solid(w, x, h, z);
    clear(w, square([x, 0, z], 2), 0.45, h - 0.5);
  }
});
