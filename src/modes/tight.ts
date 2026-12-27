import { block } from '../sim/build';
import { getMap, type MapId } from '../sim/maps';
import { HOUSE } from '../sim/sites';
import { headingVec, rad, type Gate, type MapDef, type Material, type Prop, type V3 } from '../sim/world';

/** A short course for the precision challenge. `gates` are openings that are already there: walls, windows, the inside of a pipe. */
export interface Tight { id: string; name: string; about: string; map: MapId; drone: string; build(): Prop[]; gates: Gate[] }

/** A pipe with eight sides that lies along the heading. */
function pipe([x, y, z]: V3, heading: number, r: number, long: number, m: Material): Prop[] {
  const side = headingVec(heading + 90), t = 0.12, R = r + t / 2, wide = 2 * (r + t) * Math.tan(Math.PI / 8);
  // Eight slabs round the middle. Each one is turned about the length of the pipe.
  const out = Array.from({ length: 8 }, (_, i): Prop => { const a = rad(i * 45); return { t: 'box', p: [x + side.x * R * Math.sin(a), y + R * Math.cos(a), z + side.z * R * Math.sin(a)], s: [wide, t, long], yaw: heading, roll: -i * 45, m }; }), f = headingVec(heading), foot = y - R;
  for (const s of [-1, 1]) if (foot > 0.1) out.push(block(x + f.x * s * long * 0.35, z + f.z * s * long * 0.35, 0.3, foot, 0.3, 'dark'));
  return out;
}
const inPipe = (at: V3, heading: number, r: number): Gate => ({ at, heading, w: r * 2, h: r * 2, ghost: true });

/** A wall in a frame, facing north and south, with one hole in it. */
function wall(x: number, y: number, z: number, w: number, h: number, g: Gate, m: Material, thick = 0.12): Prop[] {
  const l = g.at[0] - g.w / 2, r = g.at[0] + g.w / 2, low = g.at[1] - g.h / 2, top = g.at[1] + g.h / 2, a = x - w / 2, b = x + w / 2;
  return [block((a + l) / 2, z, l - a, h, thick, m, y), block((r + b) / 2, z, b - r, h, thick, m, y), low - y > 0.02 ? block(g.at[0], z, g.w, low - y, thick, m, y) : null, block(g.at[0], z, g.w, y + h - top, thick, m, top)].filter((p): p is Prop => !!p);
}
const hole = (x: number, y: number, z: number, heading: number, w: number, h: number): Gate => ({ at: [x, y, z], heading, w, h, ghost: true });

/** An empty carriage on its wheels: open at both ends, and with one side door if `door` says where. */
function carriage(x: number, z: number, long: number, m: Material, door?: number): Prop[] {
  const y = 1.1, h = 2.5, w = 3, out = [block(x, z, w, 0.2, long, 'dark', y - 0.2), block(x, z, w + 0.2, 0.18, long, 'metal', y + h)];
  for (const s of [-1, 1]) {
    const sx = x + s * (w / 2 - 0.05); out.push(...wall(x, y, z + s * (long / 2 - 0.06), w, h, hole(x, y + 1.05, 0, 0, 1.6, 2.1), m));
    if (s < 0 || door === undefined) { out.push(block(sx, z, 0.1, 0.9, long, m, y), block(sx, z, 0.1, 0.5, long, m, y + 2)); for (let k = -long / 2; k <= long / 2; k += long / 6) out.push(block(sx, z + k, 0.1, 1.1, 0.35, m, y + 0.9)); }
    else { const n = z - long / 2, a = door - 0.9, b = door + 0.9, e = z + long / 2; out.push(block(sx, (n + a) / 2, 0.1, h, a - n, m, y), block(sx, (b + e) / 2, 0.1, h, e - b, m, y), block(sx, door, 0.1, 0.35, 1.8, m, y + 2.15)); }
    for (const k of [-0.35, 0.35]) out.push(block(x + s * 0.85, z + k * long, 0.25, 0.75, 1.6, 'dark', 0.14));
  }
  return out;
}

const PIPES = [[[0, 1.9, -12], 0, 1.15], [[9, 2.6, -24], 90, 1.05], [[20, 1.9, -14], 180, 1], [[12, 3.4, -2], 270, 0.9], [[-10, 2.2, -10], 315, 0.8]] as [V3, number, number][];
const BAYS = [hole(0, 1.7, -31.3, 0, 1.7, 1.5), hole(0, 6.5, -48.7, 0, 1.6, 1.4), hole(0, 10.9, -48.7, 180, 1.5, 1.3), hole(0, 10.9, -31.3, 180, 1.4, 1.2)];

export const TIGHT: Tight[] = [
  { id: 'house', name: 'Through the house', about: 'Tiny whoop. In by the front door, round the rooms, out and in by the windows.', map: 'house', drone: 'whoop', build: () => [],
    gates: [HOUSE.doors[0], HOUSE.doors[3], HOUSE.doors[6], HOUSE.windows[2], { ...HOUSE.windows[1], heading: 270 }, HOUSE.windows[0]].map((g) => ({ ...g, ghost: true })) },
  { id: 'pipes', name: 'Pipe yard', about: 'Five pipes, and each one is narrower than the last.', map: 'field', drone: 'trainer',
    build: () => PIPES.flatMap(([at, a, r], i) => pipe(at, a, r, 4, (['orange', 'blue', 'gold', 'mint', 'rose'] as const)[i])), gates: PIPES.map(([at, a, r]) => inPipe(at, a, r)) },
  { id: 'windows', name: 'Four windows', about: 'In at the bottom, up the shaft, out at the back, and home through the top floor.', map: 'bando', drone: 'trainer',
    build: () => BAYS.flatMap((g) => wall(0, Math.floor(g.at[1] / 4.5) * 4.5, g.at[2], 5.25, 4.15, g, 'wood')), gates: BAYS },
  { id: 'train', name: 'Empty carriages', about: 'Fly along inside a train, leave by the side door, and come back through the next track.', map: 'railway', drone: 'trainer',
    build: () => [...carriage(9, -20, 12, 'rose'), ...carriage(9, -34, 12, 'mint', -36), ...carriage(15, -24, 12, 'gold')],
    gates: [hole(9, 2.15, -14.1, 0, 1.6, 2.1), hole(9, 2.15, -28.1, 0, 1.6, 2.1), hole(10.45, 2.15, -36, 90, 1.8, 2.1), hole(15, 2.15, -29.9, 180, 1.6, 2.1), hole(15, 2.15, -18.1, 180, 1.6, 2.1)] },
];
const cache = new Map<string, MapDef>();
/** The map with the things of the course added, and without gates of its own. */
export function tightMap(t: Tight): MapDef {
  let m = cache.get(t.id); if (!m) { const b = getMap(t.map); cache.set(t.id, (m = { ...b, circuit: undefined, props: [...b.props, ...t.build()] })); } return m;
}
