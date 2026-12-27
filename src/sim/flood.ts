import { beam, block, box } from './build';
import { finder, middle, paint, parapet, walls, windows, type Lot } from './lots';
import { FLOOD } from './sites';
import { seeded, type MapDef, type Material, type Prop } from './world';

const { water: W, bank, xs, zs, people } = FLOOD;
/** The ground floor stands in 1.8 m of water. */
const FLOOR = 3, BED = W - 1.8, PAD: [number, number] = [28, -30];
const cyl = (x: number, z: number, r: number, h: number, m: Material, y = 0): Prop => ({ t: 'cyl', p: [x, y, z], r, h, m });
const roofY = (floors: number) => Math.round((BED + floors * FLOOR) * 10) / 10 + 0.2;

const COLS = [[-62, -46], [-38, -18], [-10, 10], [18, 38], [46, 62]], ROWS = [[-38, -22], [-62, -46], [-86, -70], [-110, -94]];
interface House extends Lot { tiled: boolean }
function plan(): House[] {
  const r = seeded(4021), out: House[] = [];
  ROWS.forEach(([z0, z1], row) => COLS.forEach(([a, b], col) => {
    // The temple and the school have their own places.
    if ((col === 2 && row === 0) || (col === 1 && row === 2)) return;
    const mid = (a + b) / 2 + r() * 2 - 1;
    for (const [i, [x0, x1]] of [[a, mid - 0.8], [mid + 0.8, b]].entries()) {
      const deep = 9 + r() * 6, south = (row + col + i) % 2 === 0, l = { x0, x1, z0: south ? z1 - deep : z0, z1: south ? z1 : z0 + deep };
      const inside = ([x, , z]: number[]) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1, own = people.find(inside), pad = inside([PAD[0], 0, PAD[1]]);
      if (own || pad) { out.push({ ...l, z0, z1, h: own ? own[1] : roofY(1), tiled: false }); continue; }
      const k = r(); out.push({ ...l, h: roofY(k < 0.3 ? 1 : k < 0.85 ? 2 : 3), tiled: k < 0.3 && r() < 0.75 });
    }
  }));
  return out;
}
const school: Lot = { x0: -37, x1: -19, z0: -85, z1: -73, h: roofY(2) };
const houses = plan(), flat: Lot[] = [...houses.filter((l) => !l.tiled), school];
export const roofs = flat;
const find = finder(flat), all = finder([...houses, school]);
const heightAt = (x: number, z: number) => find(x, z)?.h ?? (z >= bank ? 0 : W);

const WALLS: Material[] = ['limewash', 'ochre', 'plaster', 'rose', 'white', 'plaster', 'brick', 'mint'];

function house(p: Prop[], l: House, r: () => number) {
  const [x, z] = middle(l), w = l.x1 - l.x0, d = l.z1 - l.z0, wall = WALLS[(r() * WALLS.length) | 0], trim: Material = r() < 0.5 ? 'concrete' : 'roof', sides = walls(l);
  const top = l.tiled ? roofY(1) : l.h; p.push(block(x, z, w, top - BED, d, wall, BED));
  // The wet line on the wall shows how high the water was.
  for (const s of sides) p.push(s.flat(0, 0.04, s.len, 0.5, 'wood', W));
  for (const s of sides) for (const u of [-s.len / 4, s.len / 4]) p.push(s.flat(u, 0.07, 1, 0.75, 'dark', W));
  if (l.tiled) {
    // A tiled roof with two slopes. Nobody can land here.
    const half = d / 2 + 0.6, up = 2;
    for (const s of [-1, 1]) p.push(beam([x, top + up, z], [x, top - 0.15, z + s * half], 0.2, 'roof', w + 1.2));
    for (let i = 0; i < 4; i++) p.push(block(x, z, w - 0.1, up / 4, d * (1 - (i + 0.7) / 4), wall, top + (i * up) / 4));
    p.push(block(x, z, w + 1.3, 0.16, 0.4, 'brick', top + up)); return;
  }
  windows(p, l, all, { base: BED + FLOOR, floor: FLOOR, gap: 2.6, r, frame: trim });
  p.push(paint(x, z, w - 0.3, d - 0.3, r() < 0.4 ? 'roof' : 'concrete', l.h + 0.02)); parapet(p, l, 0.5, wall);
  for (const s of sides) p.push(s.box(0, 0.12, s.len + 0.4, 0.14, 0.24, trim, l.h - 0.14));
  const busy = [...people, [PAD[0], 0, PAD[1]]].some(([a, , b]) => a > l.x0 && a < l.x1 && b > l.z0 && b < l.z1);
  // What a family carries up to the roof when the water comes.
  const a = l.x0 + 1.3, b = l.z0 + 1.4;
  if (busy || r() < 0.7) p.push(block(a, b, 1.3, 0.4, 1.3, 'brick', l.h), cyl(a, b, 0.66, 1.2, 'dark', l.h + 0.4));
  if (busy) return;
  if (r() < 0.6) p.push(block(l.x1 - 1.5, b + 0.3, 2.1, 2.2, 2.4, wall, l.h), block(l.x1 - 1.5, b + 0.3, 2.4, 0.15, 2.7, 'concrete', l.h + 2.2), block(l.x1 - 1.5, b + 1.53, 0.9, 1.8, 0.08, 'wood', l.h));
  if (r() < 0.6) for (let i = 0; i < 4; i++) p.push(block(x - 1 + (i % 2) * 0.9, l.z1 - 1.4 - (i > 1 ? 0.8 : 0), 0.7, 0.4 + r() * 0.5, 0.6, (['wood', 'blue', 'gold', 'rose'] as const)[(r() * 4) | 0], l.h));
  if (r() < 0.4) p.push(block(x, z, 1, 0.1, 1.9, 'gold', l.h + 0.38), block(x, z, 0.9, 0.38, 0.1, 'wood', l.h));
}

/** The village temple. Only its upper half is out of the water. */
function temple(p: Prop[]) {
  const x = 0, z = -31;
  p.push(block(x, z, 13, 1.7, 13, 'stone', BED), block(x, z - 2, 5.6, 5, 5.6, 'white', W), block(x, z - 2, 6.4, 0.3, 6.4, 'orange', W + 5));
  for (let i = 0; i < 7; i++) { const s = 5 * (1 - (i / 9) ** 1.5); p.push(block(x, z - 2, s, 0.95, s, 'white', W + 5.3 + i * 0.95)); if (i < 5) for (const k of [-1, 1]) p.push(block(x, z - 2 + (k * s) / 2, s * 0.3, 0.95, 0.24, 'orange', W + 5.3 + i * 0.95), block(x + (k * s) / 2, z - 2, 0.24, 0.95, s * 0.3, 'orange', W + 5.3 + i * 0.95)); }
  p.push(cyl(x, z - 2, 0.8, 0.5, 'gold', W + 11.9), cyl(x, z - 2, 0.06, 2.6, 'gold', W + 12.4), block(x + 0.6, z - 2, 1.1, 0.7, 0.05, 'orange', W + 14.2), block(x, z + 0.85, 1.7, 2.3, 0.12, 'dark', W));
  for (const s of [-1, 1]) for (const k of [2.4, 5.2]) p.push(cyl(x + s * 2.6, z + k, 0.26, 3.4, 'plaster', W));
  p.push(block(x, z + 3.7, 6.8, 0.35, 4.6, 'orange', W + 3.4), cyl(x, z + 5.4, 0.22, 0.36, 'gold', W + 2.9));
}
function schoolHouse(p: Prop[], r: () => number) {
  const [x, z] = middle(school), w = school.x1 - school.x0, d = school.z1 - school.z0;
  p.push(block(x, z, w, school.h - BED, d, 'ochre', BED), paint(x, z, w - 0.4, d - 0.4, 'concrete', school.h + 0.02)); parapet(p, school, 0.7, 'white');
  for (const s of walls(school)) p.push(s.flat(0, 0.04, s.len, 0.5, 'wood', W), s.box(0, 0.12, s.len + 0.4, 0.2, 0.24, 'blue', school.h - 0.2));
  windows(p, school, all, { base: BED + FLOOR, floor: FLOOR, gap: 2.4, r, frame: 'blue' });
  p.push(block(x, z + d / 2 + 0.1, 5, 0.8, 0.12, 'blue', school.h - 1), cyl(x + 7, z + 4, 0.06, 5, 'metal', school.h), block(x - 7, z - 4, 1.4, 0.4, 1.4, 'brick', school.h), cyl(x - 7, z - 4, 0.8, 1.5, 'dark', school.h + 0.4));
}

/** Things that stand in the streets or float on them. All of them leave the middle of the street free for the boat. */
function water(p: Prop[], r: () => number) {
  p.push({ ...block(0, bank - 400, 1598, 0.5, 800, 'flood', W - 0.5), ghost: true, face: 2 } as Prop, block(0, bank + 0.25, 1598, 6, 0.5, 'stone', -6));
  const car = (x: number, z: number, m: Material, yaw: number) => p.push(box([x, W + 0.12, z], [3.7, 0.5, 1.6], m, yaw), box([x, W + 0.5, z], [1.9, 0.55, 1.45], 'glass', yaw), box([x, W + 0.82, z], [1.8, 0.1, 1.42], m, yaw));
  car(-16.6, -35, 'white', 84); car(16.7, -57, 'orange', 95); car(-39.4, -73, 'blue', 100); car(33, -44.7, 'gold', 8);
  // The top of a bus.
  p.push(block(-44.6, -30, 2.4, 1.7, 9, 'orange', W - 0.3), block(-44.6, -30, 2.46, 0.7, 8.4, 'glass', W + 0.2), block(-44.6, -30, 2.5, 0.14, 9.1, 'white', W + 1.4), block(-44.6, -29, 1.6, 0.3, 2.6, 'wood', W + 1.54));
  for (const [x, z] of [[11.2, -46], [39, -39.4], [-17, -62.6], [-10.8, -87]]) p.push(box([x, W + 0.3, z], [2, 0.12, 1.3], 'gold', r() * 50), box([x, W + 0.05, z], [2.2, 0.35, 1.25], 'leaf', r() * 50));
  // Power poles beside the streets, some of them leaning, with wires high over the water.
  for (const x of [-10.6, 38.6]) for (let i = 0; i < 5; i++) {
    const z = -14 - i * 24, lean = i % 3 === 1 ? 0.5 : 0; p.push(beam([x, BED, z], [x + lean, 7.4, z], 0.22, 'concrete'), block(x + lean, z, 1.7, 0.12, 0.12, 'metal', 7));
    if (i < 4) for (const o of [-0.7, 0.7]) { const n = (i + 1) % 3 === 1 ? 0.5 : 0; p.push(beam([x + lean + o, 7.15, z], [x + o + (lean + n) / 2, 6.5, z - 12], 0.045, 'dark'), beam([x + o + (lean + n) / 2, 6.5, z - 12], [x + n + o, 7.15, z - 24], 0.045, 'dark')); }
  }
  // Drums, planks, pots and branches that drift along the walls.
  for (let i = 0; i < 90; i++) {
    const [a, b] = COLS[(r() * 5) | 0], [c, d] = ROWS[(r() * 4) | 0], side = r() < 0.5, x = side ? (r() < 0.5 ? a - 0.9 : b + 0.9) : a + r() * (b - a), z = side ? c + r() * (d - c) : r() < 0.5 ? c - 0.9 : d + 0.9, k = r();
    p.push(k < 0.3 ? cyl(x, z, 0.3, 0.5, 'blue', W - 0.2) : k < 0.65 ? box([x, W + 0.03, z], [1.6 + r(), 0.12, 0.25], 'wood', r() * 180) : k < 0.8 ? box([x, W + 0.05, z], [0.5, 0.3, 0.5], 'orange', r() * 90) : box([x, W + 0.05, z], [1.4, 0.3, 0.8], 'leaf', r() * 180));
  }
  // Trees between the houses and far out in the water.
  const wet = (x: number, z: number, h: number) => p.push({ t: 'tree', p: [x, BED, z], h, kind: 'broad' });
  for (const l of houses) { const [x] = middle(l), [z0, z1] = ROWS.find(([a, b]) => l.z0 >= a - 0.1 && l.z1 <= b + 0.1)!, free = l.z0 > z0 + 4 ? (z0 + l.z0) / 2 : l.z1 < z1 - 4 ? (l.z1 + z1) / 2 : null; if (free !== null && r() < 0.6) wet(x + r() * 3 - 1.5, free, 6.5 + r() * 2); }
  for (let i = 0; i < 52; i++) { const a = r() * Math.PI, d = 74 + r() * 120; wet(Math.cos(a) * d * 1.05, -52 - Math.sin(a) * d, 7 + r() * 6); }
  for (let i = 0; i < 60; i++) { const s = r() < 0.5 ? -1 : 1, x = i < 24 ? s * (74 + r() * 90) : r() * 420 - 210, z = i < 24 ? -14 - r() * 100 : -140 - r() * 190, h = r() < 0.6 ? 1.6 : 4.4, m = WALLS[(r() * WALLS.length) | 0]; p.push(block(x, z, 8 + r() * 5, h + 1, 7 + r() * 4, m, W - 1), block(x, z, 13, 0.3, 11, 'roof', W + h)); }
}

/** The dry bank: a road on a dam, and the camp of the rescue team. */
function camp(p: Prop[], r: () => number) {
  p.push(paint(0, 26, 420, 7, 'road', 0.02), paint(0, 0, 15, 14, 'concrete', 0.012)); for (let x = -100; x <= 100; x += 8) p.push(paint(x, 26, 2.4, 0.16, 'white', 0.03));
  // Sandbags along the edge, with a gap for the landing stage.
  for (let x = -60; x <= 60; x += 1.25) if (Math.abs(x) > 4.4) { p.push(block(x, bank + 0.9, 1.15, 0.36, 0.7, 'wheat'), block(x + 0.6, bank + 0.9, 1.1, 0.34, 0.6, 'wheat', 0.36)); }
  p.push(block(0, bank - 1.6, 5, 0.18, 4.6, 'wood', -0.5)); for (const s of [-1, 1]) for (const z of [-2.8, -0.6]) p.push(cyl(s * 2.4, bank + z, 0.13, 3.2, 'wood', -2.8));
  for (const [x, z, m] of [[-26, 5, 'white'], [-26, 14, 'white'], [-38, 9, 'blue'], [34, 13, 'white'], [45, 8, 'blue']] as [number, number, Material][]) {
    for (const s of [-1, 1]) p.push(beam([x, 3, z], [x + s * 2.9, 1.3, z], 0.08, m, 6), block(x + s * 2.8, z, 0.06, 1.35, 6, m), block(x + s * 2.8, z, 0.1, 1.4, 0.1, 'metal')); p.push(block(x, z, 0.12, 3, 0.12, 'metal'), block(x, z - 0.3, 1, 0.45, 2, 'orange'));
  }
  // A lorry with relief boxes, a red cross board, lamps, drums and boats on the shore.
  p.push(block(18, 15, 7, 1.3, 2.5, 'orange', 1.1), block(18, 15, 7.2, 0.25, 2.5, 'dark', 0.85), block(13.4, 15, 1.9, 2.4, 2.4, 'gold', 0.8), block(12.4, 15, 0.1, 0.9, 2.1, 'glass', 2)); for (const x of [13.3, 17, 20.4]) for (const s of [-1, 1]) p.push(block(x, 15 + s * 1.05, 1, 1, 0.35, 'dark'));
  for (let i = 0; i < 7; i++) p.push(block(15.6 + i * 0.9, 15 + (i % 2 ? 0.5 : -0.5), 0.8, 0.7 + (i % 3) * 0.2, 0.9, 'carton', 2.4)); for (let i = 0; i < 9; i++) p.push(block(-13 + (i % 3) * 1.1, 9 + Math.floor(i / 3) * 1.1, 1, 0.8 + ((i * 7) % 3) * 0.35, 1, i % 4 ? 'carton' : 'blue'));
  p.push(block(-20, 0.5, 2.6, 1.8, 0.12, 'white', 1.6), block(-20, 0.58, 1.3, 0.36, 0.08, 'orange', 2.32), block(-20, 0.58, 0.36, 1.3, 0.08, 'orange', 1.85)); for (const s of [-1, 1]) p.push(block(-20 + s * 1.1, 0.45, 0.1, 1.6, 0.1, 'metal'));
  for (const x of [-48, -16, 12, 40]) p.push(block(x, 19, 0.24, 7.5, 0.24, 'concrete'), block(x, 18.2, 0.4, 0.14, 1.8, 'led', 7.3));
  for (const [x, m] of [[-9.5, 'orange'], [10, 'mint']] as [number, Material][]) p.push(box([x, 0.35, -6.4], [1.5, 0.5, 4], m, 78), box([x, 0.62, -6.4], [1.1, 0.06, 3.5], 'wood', 78));
  for (let i = 0; i < 60; i++) { const x = r() * 320 - 160, z = 36 + r() * 70; p.push({ t: 'tree', p: [x, 0, z], h: 6 + r() * 7, kind: 'broad' }); }
  for (const [x, z, m] of [[-60, 40, 'ochre'], [-30, 42, 'limewash'], [28, 41, 'rose'], [62, 43, 'white']] as [number, number, Material][]) { p.push(block(x, z, 12, 3.4, 9, m), block(x, z, 13, 0.3, 10, 'roof', 3.4)); for (const u of [-3.6, 3.6]) p.push(block(x + u, z - 4.55, 1.3, 1.4, 0.1, 'glass', 1)); p.push(block(x, z - 4.55, 1.2, 2.2, 0.1, 'wood')); }
}

export function flood(): MapDef {
  const p: Prop[] = [], r = seeded(908);
  for (const l of houses) house(p, l, r);
  temple(p); schoolHouse(p, r); water(p, r); camp(p, r);
  // A lantern on each roof where people wait.
  for (const [x, y, z] of people) p.push(block(x + 2.6, z - 2.6, 0.08, 1.5, 0.08, 'wood', y), block(x + 2.6, z - 2.6, 0.26, 0.34, 0.26, 'amberLight', y + 1.5));
  return { id: 'flood', name: 'Flooded town', blurb: 'The streets are under water. Fly over the roofs and help the rescue team.', size: 480, ground: 'grass', steps: true, props: p,
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-3, 1.7, 5], heightAt, cutout: { x0: -799, x1: 799, z0: -799, z1: bank + 0.5 } };
}
/** Streets of the town as straight lines of water. The rescue boat stays on them. */
export const streets = { xs, zs };
