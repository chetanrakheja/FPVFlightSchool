import type { V3 } from './world';

/**
 * Fixed places on the work maps. Maps are built around these and missions fly to them,
 * so a change here must keep both in step. x is east, -z is north, metres.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

export const FARM = {
  /** Crop to spray, and a separate plot to photograph for a map. Both stay flat, with nothing taller than the crop. */
  spray: { x0: -42, x1: -12, z0: -60, z1: -20 } as Rect,
  survey: { x0: 14, x1: 64, z0: -80, z1: -20 } as Rect,
  /** Overhead line running east to west, north of both plots. */
  wireZ: -98, wireY: 9,
};
export const VILLAGE = {
  clinic: [0, 0, 0] as V3,
  /** Small health post across the village. */
  post: [98, 0, -90] as V3,
  /** Flat school roof. Its top is the y value; the open part is at least 9 x 9 m. */
  roof: [-45, 7, -62] as V3,
  /** Houses to map from above. Nothing here is taller than 9 m. */
  survey: { x0: -28, x1: 32, z0: -112, z1: -52 } as Rect,
  /** Closed loop of road, 6 m wide, clear for a jeep and a drone 8 m above it. */
  road: [[-72, -36], [72, -36], [72, -124], [-72, -124]] as [number, number][],
  tower: [-98, 0, -20] as V3, towerH: 35,
};
export const ENERGY = {
  /** Stopped turbine. The rotor is on the south side of the tower (nearest the start), blades at 0, 120 and 240 degrees, seen from the start. */
  turbine: [0, 0, -70] as V3, hubY: 40, blade: 18, rotorZ: -66,
  /** Steel towers of a power line running north to south. Insulators hang at insY, insX either side of the tower. */
  pylons: [[-70, -30], [-70, -90], [-70, -150]] as [number, number][], pylonH: 26, insY: 21, insX: 5,
  /** Solar panels in rows running east to west, row pitch 6 m, no higher than 2.2 m. */
  solar: { x0: 30, x1: 90, z0: -80, z1: -20 } as Rect, solarPitch: 6,
};
export const WAREHOUSE = {
  room: { x0: -20, x1: 20, z0: -50, z1: 10 } as Rect, ceiling: 9,
  /** Rack rows run north to south, so the aisles between them are 6.4 m wide. */
  racks: [-12, -4, 4, 12], rackW: 1.6, rackH: 6, rackZ0: -42, rackZ1: -12,
};
export const QUAKE = {
  area: { x0: -60, x1: 60, z0: -130, z1: -20 } as Rect,
  /** People waiting for help, on open ground or a flat slab, visible from above and from at least two sides. */
  people: [[-38, 0, -42], [26, 0, -58], [-12, 0, -88], [48, 0, -104], [-46, 0, -118]] as V3[],
  drop: [-30, 0, -72] as V3,
};
export const ARENA = {
  /** Air kept free of solid things up to 25 m, for balloons and coins. */
  clear: { x0: -32, x1: 32, z0: -64, z1: -8 } as Rect,
};

const room = (x0: number, x1: number, z0: number, z1: number) => ({ x0, x1, z0, z1, floor: 0, ceiling: 3 });
const door = (x: number, z: number, heading = 0) => ({ at: [x, 1.1, z] as V3, heading, w: 1.4, h: 2.2 });
const windowAt = (x: number, z: number, heading = 0) => ({ at: [x, 1.5, z] as V3, heading, w: 1.6, h: 1.4 });

export const HOUSE = {
  rooms: {
    living: room(-2.5, 2.5, -12, -6), dining: room(2.5, 7, -12, -6), stairs: room(-7, -2.5, -12, -6),
    bedroom: room(-7, -2.5, -16, -12), bedroom2: room(-2.5, 2.5, -16, -12), kitchen: room(2.5, 7, -16, -12),
  },
  doors: [door(0, -6), door(-4, -6), door(-2.5, -7.3, 90), door(2.5, -10, 90),
    door(-3.8, -12), door(0, -12), door(4.5, -12), door(-2.5, -14, 90), door(2.5, -14, 90)],
  windows: [windowAt(4.5, -6, 180), windowAt(7, -8, 90), windowAt(7, -14, 90),
    windowAt(-4, -16), windowAt(0, -16), windowAt(4.5, -16), windowAt(-7, -14, 270)],
  loop: [[0, 1.1, -6], [0, 1.1, -10], [2.5, 1.1, -10], [4.5, 1.1, -10], [4.5, 1.1, -12],
    [4.5, 1.5, -14], [7, 1.5, -14], [9, 1.5, -14], [9, 1.5, -8], [9, 1.4, -3],
    [5, 1.2, -1], [0, 1.1, -1]] as V3[],
};

export const STADIUM = {
  poles: Array.from({ length: 8 }, (_, i) => [-20, -8 * i] as const),
  bars: [3.6, 3, 2.5, 2, 1.5, 1.1].map((h, i) => [18, h, -11 * i] as V3),
  goal: [39, 3.5, -35] as V3, half: -24, radius: 2,
};

export const FORT = {
  well: { x: 30, z: -33, half: 12, tread: 0.5, rise: 0.625, levels: 16 },
  goats: [[-12, 0.6, -24], [-11, 0.6, -43], [12, 0.6, -38], [32, 0.6, -62], [57, 0.6, -25]] as V3[],
  area: { x0: -22, x1: 62, z0: -76, z1: 5 },
};

/** The Taj Mahal, about two thirds of its real size so that a round trip is not too long. `z` is the middle of the tomb. */
export const TAJ = {
  z: -132, half: 34, plinth: 4.25, /** Half the width of the tomb, and the height of its flat roof above the terrace. */ wall: 19, roof: 20, towers: 30.5, gate: 40,
  /** The long pool runs north. In the middle of the garden stands a raised tank. */
  pool: { half: 3.2, y: 0.25, tank: 0.75, z0: -11, mid: -54, z1: -88 },
  pads: [[-22, -26], [22, -78]] as [number, number][],
};

export const RAILWAY = {
  tracks: [-9, 9, 15, 33], platforms: [0, 24], wire: 6, footbridge: -42,
  water: { x0: -90, x1: 4, z0: -122, z1: -102 },
  parcels: [[1, 1, -30], [23, 1, -49], [23, 1, -55], [1, 1, -35], [1, 1, -28], [23, 1, -52]] as V3[],
  trolley: 9,
};

export const HARBOUR = {
  /** The edge of the quay, and the height of the water. The pier runs north from the quay to the lighthouse. */
  quay: -25, sea: -2.5, pier: { x: -60, half: 3, end: -86 },
  /** Two quay cranes, by their middle. Their booms run north over the ship. `hook` is the height of the hook. */
  cranes: [0, 36], trolley: -34, hook: 15.5, boom: 25.2,
  /** The container ship lies along the quay. Its deck is `deck` high, and the far side of the hull is at `far`. */
  ship: { x0: -8, x1: 72, z: -35, deck: 4, far: -42.5 },
  /** Container rows run north to south. `high` counts the boxes on each place, row by row. */
  rows: [23.4, 31.8, 40.2, 48.6, 57], bays: [6.6, 19.4, 32.2], high: [[2, 3, 1], [4, 2, 3], [3, 1, 4], [2, 4, 3], [3, 2, 1]],
  box: { w: 2.44, h: 2.6, l: 12.2 },
  /** Row and bay of the containers with an orange cross on the roof. */
  marked: [[0, 2], [2, 1], [3, 0], [4, 2]],
  /** Open quay for the crate tower, and where each crate waits. */
  tower: [-14, 0, -14] as V3, crates: [-21, -18, -15, -12, -9].map((x) => [x, 0, -4] as V3),
};
/** The middle of the roof of a container stack in the yard. */
export const stackTop = (row: number, bay: number): V3 => [HARBOUR.rows[row], HARBOUR.high[row][bay] * HARBOUR.box.h, HARBOUR.bays[bay]];

export const ROOFTOPS = {
  market: { z0: -55.5, z1: -46 }, temple: [13.2, -89.5] as [number, number], mosque: [-35.5, -80.7] as [number, number], clock: [46.2, -50.7] as [number, number], gate: [-74, -50.7] as [number, number],
  /** Open roofs for the delivery and the charging pad. The y value is the height of the roof. */
  roofs: { sweets: [-31, 9.6, -63], grandmother: [40, 6.4, -23], chemist: [18, 12.8, -63], workshop: [-39.5, 6.4, -23], pad: [-18, 9.6, -40] } as Record<string, V3>,
  /** Roofs where kite flyers stand. */
  flyers: [[-53.8, 9.6, 4.3], [-31.2, 6.4, 4], [-18, 9.6, -22.8], [18.4, 6.4, -22.8], [53.7, 9.6, -39.8], [31.4, 9.6, 3.8], [-64.3, 6.4, -62.8], [-8.4, 9.6, -62.8], [53.9, 6.4, -80.8], [-64.1, 9.6, -98.8], [-18.4, 6.4, -98.8], [30.7, 9.6, -80.8], [31.3, 6.4, -98.8], [64.4, 9.6, 3.7]] as V3[],
};

export const FLOOD = {
  /** Height of the water, and the z of the edge of the dry bank. */
  water: -1.5, bank: -9,
  /** Middle lines of the streets. All of them are open water, 8 m wide. */
  xs: [-42, -14, 14, 42], zs: [-18, -42, -66, -90], wide: 8,
  /** Where the rescue boat waits and brings people. */
  home: [0, -18] as [number, number],
  /** People who wait on roofs. The y value is the height of the roof. */
  people: [[-24, 1.5, -31], [31, 1.5, -55], [-4, 1.5, -77]] as V3[],
};
