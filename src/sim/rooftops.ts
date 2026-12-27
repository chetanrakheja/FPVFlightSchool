import { beam, block, box } from './build';
import { finder, middle, paint, parapet, walls, windows, type Lot } from './lots';
import { ROOFTOPS } from './sites';
import { seeded, type MapDef, type Material, type Prop, type V3 } from './world';

const FLOOR = 3.2, { market, temple, mosque, clock, gate: arch } = ROOFTOPS;
/** Blocks of houses, with lanes between them. West to east, and south to north. */
const COLS = [[-70, -48], [-44.5, -26.5], [-23, -3.5], [3.5, 23], [26.5, 44.5], [48, 70]];
const ROWS = [[13, 31], [-12, 9.5], [-30, -15.5], [-46, -33.5], [-70, -55.5], [-88, -73.5], [-106, -91.5]];
const cyl = (x: number, z: number, r: number, h: number, m: Material, y = 0): Prop => ({ t: 'cyl', p: [x, y, z], r, h, m });

/** Points on roofs that jobs, pads and kite flyers use. Their roofs have a fixed height, and nothing stands near them. */
const OPEN: V3[] = [...Object.values(ROOFTOPS.roofs), ...ROOFTOPS.flyers];
const near = (x: number, z: number, r: number) => OPEN.some(([a, , b]) => Math.hypot(a - x, b - z) < r);

function plan(): { town: Lot[]; edge: Lot[] } {
  const r = seeded(1512), town: Lot[] = [], edge: Lot[] = [];
  const height = (x0: number, x1: number, z0: number, z1: number) => {
    const own = OPEN.find(([x, , z]) => x > x0 && x < x1 && z > z0 && z < z1), k = r();
    return own ? own[1] : Math.round((k < 0.14 ? 1 : k < 0.5 ? 2 : k < 0.84 ? 3 : 4) * FLOOR * 10) / 10;
  };
  ROWS.forEach(([z0, z1], row) => COLS.forEach(([a, b], col) => {
    let [x0, x1] = [a, b];
    if (col === 3 && row >= 5) return; // the temple
    if (col === 1 && row === 5) return; // the mosque
    if (row === 1 && col === 2) x1 = -10.5; if (row === 1 && col === 3) x0 = 10.5; // the square
    const xs = x1 - x0 > 15 ? [x0, (x0 + x1) / 2 + r() * 2 - 1, x1] : [x0, x1], zs = z1 - z0 > 16 ? [z0, (z0 + z1) / 2 + r() * 2 - 1, z1] : [z0, z1];
    for (let i = 1; i < xs.length; i++) for (let k = 1; k < zs.length; k++) town.push({ x0: xs[i - 1], x1: xs[i], z0: zs[k - 1], z1: zs[k], h: height(xs[i - 1], xs[i], zs[k - 1], zs[k]) });
  }));
  // The rest of the city, further out. Simple houses that fill the view.
  for (let i = 0; i < 118; i++) {
    const side = i % 4, u = r() * 250 - 125, o = r() * 62, w = 9 + r() * 7, d = 9 + r() * 7, x = side < 2 ? u : side === 2 ? -84 - o : 84 + o, z = side === 0 ? 45 + o : side === 1 ? -122 - o : u - 38;
    const l = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: (1 + Math.floor(r() * 3.4)) * FLOOR };
    // The market street goes on to the west and the east.
    if ((Math.abs(x) > 70 && z + d / 2 > market.z0 - 1 && z - d / 2 < market.z1 + 1) || edge.some((q) => q.x0 < l.x1 + 2 && q.x1 > l.x0 - 2 && q.z0 < l.z1 + 2 && q.z1 > l.z0 - 2)) continue;
    edge.push(l);
  }
  return { town, edge };
}
const { town, edge } = plan();
const find = finder([...town, ...edge]);
export const roofs = town;
const heightAt = (x: number, z: number) => find(x, z)?.h ?? 0;

const WALLS: Material[] = ['plaster', 'limewash', 'rose', 'sandstone', 'ochre', 'plaster', 'brick', 'limewash', 'white', 'limewash', 'ochre'];
const CLOTH: Material[] = ['rose', 'gold', 'white', 'orange', 'mint'];

/** Water tank, stairs, washing and the rest of what stands on an Indian roof. */
function onRoof(p: Prop[], l: Lot, wall: Material, r: () => number) {
  const [cx, cz] = middle(l), w = l.x1 - l.x0, d = l.z1 - l.z0, y = l.h, taken: [number, number, number][] = [];
  /** A free place for something this big, or null. */
  const spot = (size: number): [number, number] | null => {
    for (let i = 0; i < 14; i++) {
      const x = cx + (r() - 0.5) * (w - 2 * size - 0.8), z = cz + (r() - 0.5) * (d - 2 * size - 0.8);
      if (near(x, z, size + 3.4) || taken.some(([a, b, s]) => Math.hypot(a - x, b - z) < s + size)) continue;
      taken.push([x, z, size]); return [x, z];
    }
    return null;
  };
  const hut = r() < 0.7 && spot(1.7);
  if (hut) {
    const [x, z] = hut, s = z > cz ? -1 : 1;
    p.push(block(x, z, 2.3, 2.3, 2.7, wall, y), block(x, z, 2.7, 0.16, 3.1, 'concrete', y + 2.3), block(x, z + s * 1.37, 0.9, 1.9, 0.08, 'wood', y));
    if (r() < 0.55) p.push(cyl(x, z, 0.62, 1.15, 'dark', y + 2.46));
  }
  const tank = r() < 0.75 && spot(1);
  if (tank) { const [x, z] = tank; p.push(block(x, z, 1.5, 0.5, 1.5, 'brick', y), cyl(x, z, 0.72, 1.35, 'dark', y + 0.5), block(x, z, 0.5, 0.12, 0.5, 'dark', y + 1.85)); }
  const wash = r() < 0.5 && spot(2.1);
  if (wash) {
    const [x, z] = wash;
    for (const s of [-1, 1]) p.push(block(x + s * 1.9, z, 0.07, 1.9, 0.07, 'metal', y));
    p.push(block(x, z, 3.8, 0.03, 0.03, 'white', y + 1.82));
    for (let i = 0; i < 4; i++) if (r() < 0.85) { const h = 0.7 + r() * 0.6; p.push(block(x - 1.35 + i * 0.9, z, 0.72, h, 0.04, CLOTH[(r() * CLOTH.length) | 0], y + 1.82 - h)); }
  }
  const cot = r() < 0.3 && spot(1.2);
  if (cot) { const [x, z] = cot; p.push(block(x, z, 1, 0.1, 1.9, 'gold', y + 0.38)); for (const a of [-0.45, 0.45]) p.push(block(x + a, z, 0.08, 0.38, 1.8, 'wood', y)); }
  const pots = r() < 0.4 && spot(0.8);
  if (pots) for (const a of [-0.6, 0, 0.6]) p.push(block(pots[0] + a, pots[1], 0.36, 0.32, 0.36, 'roof', y), box([pots[0] + a, y + 0.6, pots[1]], [0.5, 0.55, 0.5], 'leaf', 30 * a));
  const pole = r() < 0.4 && spot(0.6);
  if (pole) { const [x, z] = pole; p.push(block(x, z, 0.06, 3, 0.06, 'metal', y)); for (const [k, n] of [[2.9, 1.1], [2.65, 0.8], [2.4, 0.6]]) p.push(block(x, z, n, 0.04, 0.04, 'metal', y + k)); }
}

function house(p: Prop[], l: Lot, r: () => number) {
  const [cx, cz] = middle(l), w = l.x1 - l.x0, d = l.z1 - l.z0, wall = WALLS[(r() * WALLS.length) | 0], trim: Material = wall === 'white' || wall === 'plaster' ? 'sandstone' : 'plaster', sides = walls(l);
  const free = (i: number, out: number) => !find(...sides[i].at(0, out)), shop = (nz: number, z: number) => nz !== 0 && Math.abs(z - (market.z0 + market.z1) / 2) < 6;
  p.push(block(cx, cz, w, l.h, d, wall), paint(cx, cz, w - 0.3, d - 0.3, r() < 0.4 ? 'roof' : 'concrete', l.h + 0.02));
  parapet(p, l, r() < 0.7 ? 0.8 : 0.4, wall);
  // A ledge above each floor. It sticks out only where there is a street.
  for (const [i, s] of sides.entries()) if (free(i, 0.5)) for (let y = FLOOR; y < l.h + 0.1; y += FLOOR) p.push(s.box(0, 0.12, s.len, 0.14, 0.24, trim, y - 0.14));
  windows(p, l, find, {
    base: 0, floor: FLOOR, gap: 2.7, r, frame: trim,
    skip: (s, y, u) => y === 0 && (shop(s.nz, s.at(u, 0.6)[1]) || Math.abs(u) < 1.3),
    more: (s, y, u) => {
      // Balconies only on two sides, so that a lane never has them from both.
      if (y === 0 || s.nx < 0 || s.nz < 0 || r() > 0.24) { if (r() < 0.25) p.push(s.box(u, 0.14, 1.25, 0.08, 0.28, trim, y + 2.4, true)); return; }
      p.push(s.box(u, 0.36, 1.9, 0.12, 0.72, 'concrete', y), s.box(u, 0.68, 1.9, 0.06, 0.06, 'dark', y + 0.86));
      for (const k of [-0.9, 0, 0.9]) p.push(s.box(u + k, 0.68, 0.05, 0.76, 0.05, 'dark', y + 0.12));
    },
  });
  for (const [i, s] of sides.entries()) {
    if (!free(i, 0.6)) continue;
    const [, z] = s.at(0, 0.6);
    if (!shop(s.nz, z)) { p.push(s.flat(0, 0.06, 1.05, 2.15, r() < 0.5 ? 'wood' : 'blue', 0.1), s.box(0, 0.35, 1.5, 0.12, 0.7, 'stone', 0)); continue; }
    // Shops: an open front, a sloping cloth roof, a board and goods outside.
    for (const u of [-w / 4, w / 4]) {
      const cloth = (['orange', 'mint', 'gold', 'blue', 'rose', 'white'] as const)[(r() * 6) | 0], wide = w / 2 - 0.7;
      p.push(s.flat(u, 0.05, wide, 2.45, r() < 0.2 ? 'metal' : 'dark', 0), s.box(u, 0.1, wide, 0.62, 0.16, (['gold', 'blue', 'orange', 'white'] as const)[(r() * 4) | 0], 2.62), s.flat(u, 0.22, wide * 0.6, 0.14, 'amberLight', 2.86));
      const [ax, az] = s.at(u, 0), [bx, bz] = s.at(u, 1.45);
      p.push(beam([ax, 2.55, az], [bx, 2.05, bz], 0.05, cloth, wide));
      for (const k of [-1, 1]) p.push(s.box(u + (k * wide) / 2, 1.4, 0.05, 2.05, 0.05, 'metal', 0));
      for (let g = 0; g < 3; g++) p.push(s.box(u + (g - 1) * wide * 0.3, 0.75, wide * 0.26, 0.45 + r() * 0.35, 0.7, (['gold', 'leaf', 'leaf', 'orange', 'wood', 'rose'] as const)[(r() * 6) | 0], 0));
    }
  }
  onRoof(p, l, wall, r);
}

/** Rings that get smaller towards the top. */
function dome(p: Prop[], x: number, y: number, z: number, r: number, m: Material, n = 7) {
  for (let i = 0; i < n; i++) p.push(cyl(x, z, r * Math.sqrt(1 - (i / n) ** 2), (r * 1.05) / n, m, y + (i * r * 1.05) / n));
  p.push(cyl(x, z, 0.1, 1.1, 'gold', y + r));
}
function mosqueHouse(p: Prop[]) {
  const [x, z] = mosque, front = z + 7;
  p.push(block(x, z, 17, 0.5, 14.4, 'stone'), block(x, z - 2.2, 14, 5.6, 9, 'white', 0.5), block(x, z - 2.2, 14.5, 0.3, 9.5, 'mint', 6.1), cyl(x, z - 2.2, 3.7, 1.2, 'white', 6.4));
  dome(p, x, 7.6, z - 2.2, 3.7, 'white');
  for (const s of [-1, 1]) {
    dome(p, x + s * 5, 6.4, z - 2.2, 1.5, 'white', 5);
    // Minarets with two balconies.
    const a = x + s * 7.8, b = front - 0.9;
    p.push(cyl(a, b, 0.85, 15, 'white', 0.5), cyl(a, b, 1.3, 0.3, 'mint', 9), cyl(a, b, 1.3, 0.3, 'mint', 15.2), cyl(a, b, 0.62, 2, 'white', 15.5)); dome(p, a, 17.5, b, 0.8, 'mint', 4);
    p.push(block(x + s * 4.2, z + 2.36, 1.9, 3.3, 0.12, 'dark', 0.5), block(x + s * 4.2, z + 2.4, 2.4, 0.2, 0.3, 'mint', 3.9));
  }
  p.push(block(x, z + 2.45, 3, 4.2, 0.2, 'dark', 0.5), block(x, z + 2.5, 3.8, 0.3, 0.5, 'gold', 4.9), paint(x, z + 4.8, 5, 3.4, 'blue', 0.53));
}
function templeCourt(p: Prop[], r: () => number) {
  const [x, z] = temple;
  p.push(block(x, z, 14, 0.9, 20, 'stone'));
  for (let i = 0; i < 3; i++) p.push(block(x, z + 10.2 + i * 0.4, 6, 0.22 * (3 - i), 0.4, 'stone'));
  // The tower over the shrine, in steps, with a gold top and a flag.
  p.push(block(x, z - 4.5, 7, 4.6, 7, 'sandstone', 0.9), block(x, z - 0.95, 1.8, 2.8, 0.1, 'dark', 0.9), block(x, z - 4.5, 7.6, 0.35, 7.6, 'orange', 5.5));
  for (let i = 0; i < 9; i++) { const s = 6.4 * (1 - (i / 11) ** 1.6); p.push(block(x, z - 4.5, s, 1.15, s, 'sandstone', 5.85 + i * 1.15)); if (i < 7) for (const k of [-1, 1]) p.push(block(x, z - 4.5 + (k * s) / 2, s * 0.32, 1.15, 0.3, 'orange', 5.85 + i * 1.15), block(x + (k * s) / 2, z - 4.5, 0.3, 1.15, s * 0.32, 'orange', 5.85 + i * 1.15)); }
  const top = 5.85 + 9 * 1.15;
  p.push(cyl(x, z - 4.5, 1.2, 0.5, 'gold', top), cyl(x, z - 4.5, 0.6, 0.6, 'gold', top + 0.5), cyl(x, z - 4.5, 0.07, 3.4, 'gold', top + 1.1), block(x + 0.75, z - 4.5, 1.4, 0.8, 0.05, 'orange', top + 3.5));
  // The hall in front has open sides, high enough to fly through.
  for (const s of [-1, 1]) for (const k of [0.8, 4.2, 7.6]) p.push(cyl(x + s * 4, z + k, 0.32, 3.7, 'plaster', 0.9), block(x + s * 4, z + k, 0.95, 0.35, 0.95, 'sandstone', 4.35));
  p.push(block(x, z + 4.2, 9.6, 0.4, 8.6, 'sandstone', 4.7), block(x, z + 4.2, 6.6, 0.7, 5.8, 'sandstone', 5.1), block(x, z + 4.2, 3.6, 0.7, 3.2, 'orange', 5.8), cyl(x, z + 4.2, 0.25, 0.8, 'gold', 6.5), cyl(x, z + 7.4, 0.24, 0.42, 'gold', 4.1));
  // Wall of the court with an open gate, and an old tree.
  for (const s of [-1, 1]) p.push(block(x + s * 9.2, z, 0.35, 1.5, 32, 'plaster'), block(x + s * 6, z + 16, 6.6, 1.5, 0.35, 'plaster'), block(x + s * 2.4, z + 16, 0.7, 4.2, 0.7, 'orange'));
  p.push(block(x, z + 16, 6.4, 0.5, 0.9, 'sandstone', 4.2), block(x, z + 16, 3, 0.7, 0.5, 'orange', 4.7), block(x, z - 16, 18.4, 1.5, 0.35, 'plaster'));
  p.push({ t: 'tree', p: [x - 6.6, 0, z + 13], h: 8, kind: 'broad' }, { t: 'tree', p: [x + 6, 0, z - 13], h: 9.5, kind: 'broad' });
  for (let i = 0; i < 6; i++) p.push(block(x + 5.4 + r(), z + 11.4 + i * 0.55, 0.3, 0.4, 0.3, i % 2 ? 'orange' : 'gold'));
}

function rickshaw(p: Prop[], x: number, z: number) {
  p.push(block(x, z, 2.5, 0.75, 1.3, 'leaf', 0.3), block(x - 0.15, z, 1.9, 0.12, 1.36, 'gold', 1.72), block(x - 1, z, 0.12, 0.8, 1.3, 'gold', 1), block(x + 0.75, z, 0.06, 0.75, 1.15, 'glass', 1.02), block(x + 1.3, z, 0.24, 0.5, 0.5, 'gold', 0.35), block(x + 1.44, z, 0.05, 0.16, 0.2, 'led', 0.6));
  for (const [a, b] of [[1, 0], [-0.75, 0.6], [-0.75, -0.6]]) p.push(block(x + a, z + b, 0.44, 0.44, 0.12, 'dark'));
}
/** A cart with fruit under a cloth. */
function cart(p: Prop[], x: number, z: number, fruit: Material, cloth: Material) {
  p.push(block(x, z, 1.9, 0.12, 1.1, 'wood', 0.75), box([x, 2.25, z], [2.2, 0.06, 1.5], cloth, 0));
  for (const a of [-0.8, 0.8]) { p.push(block(x + a, z + 0.45, 0.05, 1.4, 0.05, 'metal', 0.87), block(x + a, z - 0.45, 0.05, 1.4, 0.05, 'metal', 0.87), block(x + a * 0.8, z, 0.5, 0.5, 1, 'dark')); }
  for (let i = 0; i < 6; i++) p.push(block(x - 0.65 + (i % 3) * 0.65, z - 0.25 + (i > 2 ? 0.5 : 0), 0.5, 0.16 + (i % 2) * 0.12, 0.4, i % 2 ? fruit : 'leaf', 0.87));
}
function street(p: Prop[], r: () => number) {
  const c = (market.z0 + market.z1) / 2, wide = market.z1 - market.z0;
  p.push(paint(0, c, 320, wide, 'road'), paint(0, 0, 21, 25, 'stone'), paint(0, -30, 7, 36, 'stone'), paint(0, -80, 7, 50, 'stone', 0.015), paint(temple[0], temple[1] + 3, 19, 32, 'tile', 0.03));
  // Clock tower in the middle of the street.
  const [tx, tz] = clock;
  p.push(block(tx, tz, 4.4, 0.6, 4.4, 'stone'), block(tx, tz, 3, 13, 3, 'sandstone', 0.6), block(tx, tz, 3.6, 0.4, 3.6, 'plaster', 5), block(tx, tz, 3.6, 0.4, 3.6, 'plaster', 9.6), block(tx, tz, 3.8, 0.45, 3.8, 'plaster', 13.6), block(tx, tz, 2.4, 0.3, 2.4, 'plaster', 16.6));
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(block(tx + a, tz + b, 0.3, 2.55, 0.3, 'plaster', 14.05));
  dome(p, tx, 16.9, tz, 1.4, 'roof', 5);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.push(block(tx + a * 1.53, tz + b * 1.53, a ? 0.1 : 1.9, 1.9, a ? 1.9 : 0.1, 'led', 10.8), block(tx + a * 1.6, tz + b * 1.6, a ? 0.06 : 0.12, 0.85, a ? 0.12 : 0.06, 'dark', 11.7), block(tx + a * 1.6 + (b ? 0.3 : 0), tz + b * 1.6 + (a ? 0.3 : 0), a ? 0.06 : 0.6, 0.12, a ? 0.6 : 0.06, 'dark', 11.7));
  // The old gate at the west end. The opening is 5 m wide.
  const [gx, gz] = arch;
  for (const s of [-1, 1]) { p.push(block(gx, gz + s * 4.1, 4, 9, 3.2, 'sandstone'), block(gx, gz + s * 4.1, 4.4, 0.4, 3.6, 'plaster', 9)); dome(p, gx, 9.4, gz + s * 4.1, 1.5, 'plaster', 5); p.push(block(gx + 2.05, gz + s * 4.1, 0.1, 2.6, 1.3, 'dark', 3.6)); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, b = ((i + 1) / 6) * Math.PI; p.push(beam([gx, 4.4 + 2 * Math.sin(a), gz - 2.5 * Math.cos(a)], [gx, 4.4 + 2 * Math.sin(b), gz - 2.5 * Math.cos(b)], 0.4, 'plaster', 4.1)); }
  p.push(block(gx, gz, 4, 2.2, 5.2, 'sandstone', 6.6), block(gx, gz, 4.4, 0.4, 5.4, 'plaster', 8.8));
  // Poles with too many wires, lamps, and lights across the street for the festival.
  const poles = [-58, -36, -14, 9, 30, 62];
  poles.forEach((x, i) => {
    const z = i % 2 ? market.z0 + 1.9 : market.z1 - 1.9, s = i % 2 ? 1 : -1;
    p.push(block(x, z, 0.24, 8.2, 0.24, 'concrete'), block(x, z, 0.12, 0.12, 1.7, 'metal', 7.6), block(x, z + s * 0.9, 0.12, 0.12, 1.8, 'metal', 6.4), block(x, z + s * 1.7, 0.36, 0.14, 0.6, 'led', 6.28), block(x, z, 0.6, 0.8, 0.45, 'metal', 5));
    const n = poles[i + 1], m = i % 2 ? market.z1 - 1.9 : market.z0 + 1.9; if (n === undefined) return;
    for (const [o, sag] of [[-0.7, 0.9], [0, 0.6], [0.7, 1.2]]) { const mid: V3 = [(x + n) / 2, 7.6 - sag, (z + m) / 2 + o]; p.push(beam([x, 7.65, z + o], mid, 0.05, 'dark'), beam(mid, [n, 7.65, m + o], 0.05, 'dark')); }
  });
  const LAMPS: Material[] = ['amberLight', 'pinkLight', 'blueLight'];
  for (let x = -66, n = 0; x <= 66; x += 11, n++) {
    if (Math.abs(x - tx) < 4) continue;
    p.push(beam([x, 5.7, market.z0], [x, 4.9, c], 0.03, 'dark'), beam([x, 4.9, c], [x, 5.7, market.z1], 0.03, 'dark'));
    for (let i = 1; i < 10; i++) { const z = market.z0 + (wide * i) / 10, y = 4.9 + 0.8 * Math.abs(z - c) / (wide / 2); p.push(block(x, z, 0.13, 0.17, 0.13, LAMPS[(i + n) % 3], y - 0.18)); }
  }
  rickshaw(p, -24, c - 1.4); rickshaw(p, 16, c + 1.6); rickshaw(p, 38, c - 1.8); rickshaw(p, -52, c + 1.2); rickshaw(p, 7.6, 7.5);
  for (const [x, z, f, t] of [[-44, c - 1.2, 'orange', 'rose'], [-8, c + 1.4, 'gold', 'blue'], [2, c - 2.2, 'rose', 'white'], [24, c - 1.6, 'orange', 'mint'], [55, c + 1.2, 'gold', 'orange'], [-8.6, 6.4, 'rose', 'gold']] as [number, number, Material, Material][]) cart(p, x, z, f, t);
  // Wires over the lanes, at different heights. The lanes are open below them.
  for (let i = 0; i < 26; i++) {
    const a = town[(r() * town.length) | 0], s = walls(a)[(r() * 4) | 0], u = (r() - 0.5) * (s.len - 2), [x, z] = s.at(u, 0), other = find(...s.at(u, 4)); if (!other || find(...s.at(u, 1.2))) continue;
    const y = Math.min(a.h, other.h) - 0.5; if (y < 5) continue;
    const [bx, bz] = s.at(u + (r() - 0.5) * 3, 3.6), mid: V3 = [(x + bx) / 2, y - 0.35, (z + bz) / 2]; p.push(beam([x, y, z], mid, 0.04, 'dark'), beam(mid, [bx, y, bz], 0.04, 'dark'));
  }
  // Neem and peepal trees where there is room, and a few beyond the houses.
  for (const [x, z, h] of [[-8.8, -10, 8], [9, -11, 7]]) p.push({ t: 'tree', p: [x, 0, z], h, kind: 'broad' });
  // Far away the city is only shapes.
  for (let i = 0; i < 330; i++) { const a = r() * 6.283, d = 205 + r() * r() * 420, w = 12 + r() * 16, h = 5 + r() * r() * 17; p.push({ ...block(Math.sin(a) * d * 1.1, -38 + Math.cos(a) * d, w, h, 12 + r() * 16, WALLS[(r() * WALLS.length) | 0]), ghost: true } as Prop); }
  for (let i = 0; i < 48; i++) { const a = r() * 6.283, d = 78 + r() * 105, x = Math.sin(a) * d * 1.1, z = -38 + Math.cos(a) * d; if (find(x, z) || find(x + 2, z) || find(x - 2, z) || find(x, z + 2) || find(x, z - 2) || (z > market.z0 - 3 && z < market.z1 + 3)) continue; p.push({ t: 'tree', p: [x, 0, z], h: 6 + r() * 6, kind: 'broad' }); }
}

export function rooftops(): MapDef {
  const p: Prop[] = [], r = seeded(77);
  for (const l of town) house(p, l, r);
  for (const l of edge) {
    const [x, z] = middle(l), m = WALLS[(r() * WALLS.length) | 0]; p.push(block(x, z, l.x1 - l.x0, l.h, l.z1 - l.z0, m)); parapet(p, l, 0.7, m, 0.25);
    // Seen from far away, one strip of glass for each floor is enough.
    for (const s of walls(l)) for (let y = 1; y < l.h; y += FLOOR) for (const u of [-0.27, 0.27]) p.push(s.flat(u * s.len, 0.08, s.len * 0.2, 1.2, r() < 0.6 ? 'glass' : 'dark', y));
    if (r() < 0.6) p.push(cyl(x + 2, z + 2, 0.8, 1.6, 'dark', l.h)); if (r() < 0.5) p.push(block(x - 2, z - 1.5, 2.4, 2.4, 2.8, m, l.h));
  }
  mosqueHouse(p); templeCourt(p, r); street(p, r);
  return { id: 'rooftops', name: 'Old city roofs', blurb: 'Land on flat roofs, slip through narrow lanes and fly over a busy market.', size: 480, ground: 'dust', steps: true, props: p,
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-3, 1.7, 6], heightAt };
}
