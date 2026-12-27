import { ENERGY, HARBOUR, VILLAGE } from '../../sim/sites';
import type { Cargo, CargoKind } from '../../sim/load';
import type { V3 } from '../../sim/world';
import type { Lesson } from '../types';
import { air, job, PERMIT } from './helpers';

const big = (what: CargoKind, name: string, kilos: number, size: number): Cargo => ({ what, name, grams: kilos * 1000, size });
const SWING = 'This drone weighs 9 kg. It needs a long time to start, and just as long to stop. The load hangs on a longer line, and it **swings**.';
const [rx, ry, rz] = VILLAGE.roof;
/** The flat back of the turbine house, behind the blades. */
export const NACELLE: V3 = [ENERGY.turbine[0], ENERGY.hubY + 1.8, ENERGY.turbine[2] - 2.6];
/** Two container stacks of the same height, side by side on the ship. */
export const ON_SHIP: V3 = [12.8, HARBOUR.ship.deck + 3 * HARBOUR.box.h - 0.04, HARBOUR.ship.z - 1.25];

export const HEAVY: Lesson[] = [
  job({
    id: 'watertank', title: 'Water tank to the roof', goal: 'Lift a water tank onto the school roof with the heavy lifter.', map: 'village', drone: 'lifter', tilt: -20, par: 75, after: 'roof',
    brief: ['The school needs a new water tank on its roof. The tank weighs 3 kg, and a small drone could never lift it.', SWING, 'Push gently. Then let go of the stick **early**, long before you are there.', 'Over the roof, stop and wait. When the tank hangs still, lower it into the ring and {release}.'],
    watch: ['Braking hard at the last moment. The tank keeps moving and pulls you along.', PERMIT],
    steps: [
      { kind: 'pickup', start: air(0, 5, 4), at: [0, 0, -5], cargo: big('tank', 'water tank', 3, 0.45), pace: 3, text: 'Hook on the water tank.', tip: 'The line is longer than usual. Stay about 2 m above the tank.' },
      { kind: 'drop', at: [rx, ry, rz], r: 3, soft: 1, high: 14, name: 'school roof', pace: 5, text: 'Climb to 14 m and fly to the school. Lower the tank onto the roof, then {release}.', tip: 'Let the drone roll out. It stops slowly.' }],
  }),
  job({
    id: 'turbinepart', title: 'Spare part for the turbine', goal: 'Bring a gearbox part to the top of the wind turbine.', map: 'energy', drone: 'lifter', tilt: -30, par: 90, after: 'watertank',
    brief: ['The wind turbine has stopped, because one part in its gearbox is broken. A crane would need days to get here.', 'The new part weighs 3.5 kg. The house at the top of the tower is 42 m above the ground, and its flat roof is only 4 m wide.', 'Fly to the **back** of the turbine house, away from the blades. Climb first, then fly over it.'],
    watch: ['Climbing close to the blades. Stay on the side until you are above everything.', PERMIT],
    steps: [
      { kind: 'pickup', start: air(26, 5, -52), at: [20, 0, -58], cargo: big('part', 'gearbox part', 3.5, 0.4), pace: 3, text: 'Hook on the gearbox part.', tip: 'Stay about 2 m above it.' },
      { kind: 'hover', at: [16, 49, -76], r: 4, tall: 2.5, hold: 0.7, pace: 4, text: 'Climb beside the turbine, up to 49 m.', hint: { throttle: 0.7 } },
      { kind: 'drop', at: NACELLE, r: 2.1, soft: 1.2, high: NACELLE[1] + 5.5, name: 'turbine roof', pace: 3, text: 'Move over the back of the turbine house. Lower the part onto the roof, then {release}.', tip: 'Come slowly. Wait until the part hangs still.' }],
  }),
  job({
    id: 'shipcrate', title: 'Last box for the ship', goal: 'Carry a container from the quay onto the ship.', map: 'harbour', drone: 'lifter', tilt: -25, par: 55, after: 'turbinepart',
    brief: ['The ship leaves in ten minutes and one small container is still on the quay. The cranes have stopped for the day.', 'The harbour has agreed to this flight. Lift the box between the two cranes, and carry it over the edge of the quay. Set it on top of the containers on the ship.', 'It weighs 4 kg, almost half as much as the drone. The drone feels lazy, and a swing takes long to calm down.'],
    watch: ['The legs and arms of the cranes, left and right. Stay in the middle.', 'Never fly near a real harbour without its permission.'],
    steps: [
      { kind: 'pickup', start: air(18, 5, -4), at: [16, 0, -12], cargo: big('container', 'container', 4, 0.45), pace: 3, text: 'Hook on the small container.', tip: 'Stay about 2 m above it.' },
      { kind: 'drop', at: ON_SHIP, r: 2.4, soft: 1, high: 18, name: 'stack', pace: 4, text: 'Climb to 18 m and fly over the ship. Set the box on the stack in the ring, then {release}.', tip: 'Climb first. The stacks are 12 m high.' }],
  }),
];
