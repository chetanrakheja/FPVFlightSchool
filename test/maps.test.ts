import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { LapPilot } from '../src/race/autopilot';
import { builtIn } from '../src/race/course';
import { FreeFlight } from '../src/race/free';
import { GateWatch } from '../src/lessons/runner';
import { beam } from '../src/sim/build';
import { Drone, STEP } from '../src/sim/drone';
import { getMap } from '../src/sim/maps';
import { ARENA, ENERGY, FARM, FORT, HOUSE, QUAKE, RAILWAY, STADIUM, TAJ, VILLAGE, WAREHOUSE, type Rect } from '../src/sim/sites';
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
  for (const id of ['farm', 'village', 'energy', 'warehouse', 'quake', 'arena', 'stadium', 'fort', 'railway', 'harbour', 'rooftops', 'flood', 'taj'] as const) {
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

it('matches every stepwell tread to the stone, including the water at the bottom', () => {
  const map = getMap('fort'), w = new World(map), { x, z } = FORT.well;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i <= 16; i++) {
    const r = 12.25 - i / 2, u = x + a * r, v = z + b * r, y = -0.625 * i;
    expect(w.heightAt(u, v)).toBeCloseTo(y);
    const tops = map.props.flatMap(p => p.t === 'box' && !p.yaw && Math.abs(u - p.p[0]) < p.s[0] / 2 &&
      Math.abs(v - p.p[2]) < p.s[2] / 2 ? [p.p[1] + p.s[1] / 2] : []);
    expect(Math.max(...tops)).toBeCloseTo(y);
    const d = new Drone(); d.spawn({ at: [u, y + 0.2, v], heading: 0, air: true }, w); d.freeze = 0;
    for (let n = 0; n < 900; n++) d.step(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, w);
    expect(d.onGround, String([i, u, v, y, ...d.pos.toArray()])).toBe(true); expect(d.crashed).toBe(false); expect(d.pos.y).toBeCloseTo(y + 0.05);
  }
  const d = new Drone(); d.spawn({ at: [x + 7.25, 1, z], heading: 0, air: true }, w); d.freeze = 0;
  for (let n = 0; n < 1000; n++) d.step(STEP, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, w);
  expect(d.crashed).toBe(true);
  clear(w, square([x, 0, z], 4), -9.4, 10);
  for (const at of FORT.goats) clear(w, square(at, 1), 0, 22);
});

it.each([5, 7])('flies a clean lap of the fort at pace %i', (pace) => {
  const map = getMap('fort'), d = new Drone(), events: string[] = [];
  const flight = new FreeFlight(map, builtIn('fort'), d, e => events.push(e.t)), pilot = new LapPilot(map, d, pace);
  while (d.time < 60 && !flight.laps!.last && !d.crashed) flight.tick(pilot.fly(flight.laps!.gate));
  expect(events.filter(e => !['gate', 'start'].includes(e))).toEqual(['lap']);
  expect(flight.laps!.last).toBeGreaterThan(25); expect(flight.laps!.last).toBeLessThan(40);
});

it('keeps the trolley track, parcel climbs and crossing clear', () => {
  const w = new World(getMap('railway'));
  for (const at of RAILWAY.parcels) {
    expect(w.heightAt(at[0], at[2])).toBe(at[1]);
    clear(w, square(at, 1.6), 1.5, 16);
  }
  for (const x of RAILWAY.tracks) solid(w, x, RAILWAY.wire, -44);
  clear(w, { x0: 0, x1: 24, z0: -57, z1: -26 }, 12, 17);
  clear(w, { x0: 8, x1: 10, z0: -65, z1: 10 }, 0.7, 4.5);
  fly(w, [[-14.5, 0.22, -83], [-15.5, 4.4, -91.8], [-16, 3, -106], [-15.2, -0.75, -104.7],
    [-15.7, 1.9, -112], [-16, 12, -112], [-2.5, 12, -112], [-2.3, 1.9, -112], [-2.5, 12, -112], [1, 10.55, -48.9]]);
});

it('the Taj Mahal: every arch of the gate house and the space behind the towers is open, and domes, walls and pool are solid', () => {
  const w = new World(getMap('taj')), C = TAJ.z;
  fly(w, [[0, 1.5, 6], [0, 6, 28], [0, 6, 52]]); solid(w, 0, 15, TAJ.gate); solid(w, 6, 3, TAJ.gate);
  for (const s of [-1, 1]) fly(w, [[s * 25, 12, C + 40], [s * 25, 12, C - 40]]); fly(w, [[-40, 12, C - 26], [40, 12, C - 26]]);
  solid(w, 0, 40, C + 8); solid(w, 0, 10, C + 16.2); solid(w, TAJ.towers, 20, C + TAJ.towers + 2);
  fly(w, [[0, 8, C + 24], [0, 8, C + 16.4]]); // The great arch is a deep alcove.
  expect(w.heightAt(0, -30)).toBe(TAJ.pool.y); expect(w.heightAt(0, C)).toBe(TAJ.plinth);
});

it.each([5, 7])('flies a clean lap of the Taj Mahal at pace %i', (pace) => {
  const map = getMap('taj'), d = new Drone(), events: string[] = [], flight = new FreeFlight(map, builtIn('taj'), d, e => events.push(e.t)), pilot = new LapPilot(map, d, pace);
  while (d.time < 120 && !flight.laps!.last && !d.crashed) flight.tick(pilot.fly(flight.laps!.gate));
  expect(events.filter(e => !['gate', 'start'].includes(e))).toEqual(['lap']);
});
