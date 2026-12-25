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
