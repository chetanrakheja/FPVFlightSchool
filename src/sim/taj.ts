import { block, box } from './build';
import { paint } from './lots';
import { TAJ } from './sites';
import { rad, seeded, type Gate, type MapDef, type Material, type Prop, type V3 } from './world';

const { z: C, half, plinth: P, pool, wall: W, roof: R } = TAJ;
const inPool = (x: number, z: number) => Math.abs(x) <= pool.half && ((z <= pool.z0 && z >= pool.mid + 7) || (z <= pool.mid - 7 && z >= pool.z1));
/** Lawns, the water of the long pool, the raised tank in the middle of the garden and the white terrace. All of them are level. */
const heightAt = (x: number, z: number) => Math.abs(x) <= half && Math.abs(z - C) <= half ? P : Math.abs(x) <= 7 && Math.abs(z - pool.mid) <= 7 ? pool.tank : inPool(x, z) ? pool.y : 0;

type Ring = [r: number, y: number];
const turned = (x: number, y: number, z: number, m: Material, ring: Ring[]): Prop => ({ t: 'turned', p: [x, y, z], ring, h: ring[ring.length - 1][1], m });
/** The outline of a dome that is widest above its foot and ends in a point, `r` at the foot and `h` high. */
const onion = (r: number, h: number, n = 18): Ring[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [t === 1 ? 0.02 : r * (1 + 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.25))) * Math.sqrt(1 - t ** 2.1) * (1 - 0.18 * t), t * h]; });
const spike = (h: number): Ring[] => [[0.1 * h, 0], [0.05 * h, h * 0.12], [0.11 * h, h * 0.25], [0.04 * h, h * 0.38], [0.075 * h, h * 0.5], [0.025 * h, h * 0.62], [0.01 * h, h]];
const arch = (x: number, y: number, z: number, w: number, h: number, d: number, open: [half: number, side: number, top: number], m: Material, yaw = 0): Prop => ({ t: 'arch', p: [x, y, z], w, h, d, open, m, yaw });

/** An open pavilion: eight thin columns and a dome. */
function chhatri(p: Prop[], x: number, y: number, z: number, r: number, high: number, m: Material, dome: Material = 'marble') {
  p.push({ t: 'cyl', p: [x, y, z], r: r * 1.08, h: 0.3, m }, { t: 'cyl', p: [x, y + 0.3 + high, z], r: r * 1.35, h: 0.22, m });
  for (let i = 0; i < 8; i++) p.push({ t: 'cyl', p: [x + r * 0.88 * Math.sin(rad(i * 45 + 22.5)), y + 0.3, z + r * 0.88 * Math.cos(rad(i * 45 + 22.5))], r: r * 0.09, h: high, m });
  p.push(turned(x, y + 0.5 + high, z, dome, onion(r * 0.86, r * 1.35, 9)), turned(x, y + 0.5 + high + r * 1.3, z, 'gold', spike(r * 0.75)));
}

/** One face of the tomb: a high arch in the middle, two small ones above each other on both sides, and one pair on the cut corner. */
function face(p: Prop[], deg: number) {
  const s = Math.sin(rad(deg)), c = Math.cos(rad(deg)), at = (u: number, out: number): [number, number] => [u * c + out * s, C - u * s + out * c], yaw = -deg, thin = (u: number, y: number, out: number, w: number, h: number, m: Material, d = 0.05): Prop => { const [x, z] = at(u, out); return { ...box([x, y + h / 2, z], [w, h, d], m, yaw), ghost: true } as Prop; };
  const [mx, mz] = at(0, W - 1.2); p.push(arch(mx, P, mz, 13, R + 3.4, 3.6, [4.1, 9.5, 15.6], 'marble', yaw));
  // Black writing round the great arch, and dark flowers in the corners above it.
  p.push(thin(0, P + R + 1.1, W + 0.62, 10.6, 0.6, 'dark'), ...[-1, 1].map((k) => thin(k * 5, P + 0.8, W + 0.62, 0.6, R + 0.4, 'dark')), ...[-1, 1].map((k) => thin(k * 2.9, P + 15.2, W + 0.62, 1.7, 1.7, 'ochre')));
  // The back wall of the arch: a closed door with a stone screen over it. Nobody flies into a tomb.
  p.push(thin(0, P, 16.06, 3, 4.6, 'teak', 0.12), thin(0, P + 6, 16.06, 5, 5.4, 'stone', 0.1), thin(0, P + 6.3, 16.12, 4.4, 4.8, 'glass', 0.1));
  for (const k of [-1, 1]) for (const f of [0, 1]) { const [x, z] = at(k * 9.75, W - 1.5); p.push(arch(x, P + f * (R / 2), z, 6.5, R / 2, 3, [2.1, 4.2, 7.4], 'marble', yaw), thin(k * 9.75, P + f * (R / 2) + 0.4, 16.06, 3.2, 5.4, 'glass', 0.1)); }
  const d = deg + 45, u: [number, number] = [Math.sin(rad(d)), Math.cos(rad(d))], far = 16 * Math.SQRT2 - 1.5;
  for (const f of [0, 1]) p.push(arch(u[0] * far, P + f * (R / 2), C + u[1] * far, 8.5, R / 2, 3, [2.3, 4.2, 7.4], 'marble', -d), { ...box([u[0] * (far - 1.45), P + f * (R / 2) + 3.1, C + u[1] * (far - 1.45)], [3.4, 5.4, 0.12], 'glass', -d), ghost: true } as Prop);
  // Slim towers at the edges of the great arch, and at every corner.
  for (const k of [-6.4, 6.4]) { const [x, z] = at(k, W + 0.5); p.push(turned(x, P, z, 'marble', [[0.34, 0], [0.34, R + 4.6], [0.55, R + 5], [0.3, R + 5.5], [0.03, R + 6.8]])); }
  for (const k of [-13, 13]) { const [x, z] = at(k, W); p.push(turned(x, P, z, 'marble', [[0.3, 0], [0.3, R + 1.6], [0.48, R + 1.9], [0.25, R + 2.4], [0.03, R + 3.6]])); }
}

function tomb(p: Prop[]) {
  p.push(block(0, C, 2 * half, P, 2 * half, 'marble'));
  for (let i = -6; i <= 6; i++) for (const k of [-1, 1]) if (i || k < 0) p.push({ ...block(i * 4.8, C + k * (half + 0.03), 3.3, 2.7, 0.05, 'stone', 0.7), ghost: true } as Prop, { ...block(k * (half + 0.03), C + i * 4.8, 0.05, 2.7, 3.3, 'stone', 0.7), ghost: true } as Prop);
  for (let i = 0; i < 8; i++) p.push(block(0, C + half + 0.35 + i * 0.7, 5, P * (1 - (i + 1) / 9), 0.7, 'marble'));
  p.push(block(0, C, 32, R, 26, 'marble', P), block(0, C, 26, R, 32, 'marble', P)); for (const s of [1, -1]) p.push(box([0, P + R / 2, C], [42, R, 8.4], 'marble', s * 45));
  for (const d of [0, 90, 180, 270]) face(p, d);
  const top = P + R;
  p.push({ t: 'cyl', p: [0, top, C], r: 9.4, h: 0.8, m: 'marble' }, turned(0, top + 0.8, C, 'marble', [[8.5, 0], [8.5, 5], [8.9, 5.3], [8.9, 5.9], [8.45, 6.2]]), { t: 'cyl', p: [0, top + 5.4, C], r: 8.95, h: 0.35, m: 'ochre', ghost: true });
  p.push(turned(0, top + 7, C, 'marble', onion(8.45, 18, 26)), turned(0, top + 24.4, C, 'gold', spike(6.4)));
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    chhatri(p, a * 12.4, top, C + b * 12.4, 2.9, 4, 'marble');
    // A tower at each corner of the terrace, thinner towards the top, with three balconies.
    const x = a * TAJ.towers, z = C + b * TAJ.towers;
    p.push(turned(x, P, z, 'marble', [[2.7, 0], [2.7, 0.9], [2.35, 1.1], [2.1, 10.4], [2.9, 11], [2.9, 11.5], [2.05, 11.6], [1.85, 20.4], [2.6, 21], [2.6, 21.5], [1.8, 21.6], [1.6, 29.8], [2.5, 30.5], [2.5, 31]]));
    for (const y of [11.5, 21.5]) p.push({ t: 'cyl', p: [x, P + y - 0.62, z], r: 2.93, h: 0.16, m: 'ochre', ghost: true });
    chhatri(p, x, P + 31, z, 1.8, 2.7, 'marble');
  }
}

/** The red buildings on both sides. They are mirror pictures of each other. */
function wing(p: Prop[], s: 1 | -1) {
  const x = s * 76, near = x - s * 9.5;
  p.push(paint(s * 63, C, 24, 70, 'sandstone', 0.03), block(x, C, 16, 13, 46, 'sandstone'), arch(near, 0, C, 14, 17, 3.4, [4, 7, 12], 'sandstone', 90), block(x, C, 17, 0.5, 47, 'marble', 13));
  p.push({ ...block(near - s * 1.45, C, 0.1, 8, 7.6, 'dark', 0.2), ghost: true } as Prop);
  for (const k of [-1, 1]) { p.push(arch(near, 0, C + k * 15, 14, 13, 3, [3, 5, 9], 'sandstone', 90), chhatri2(near, C + k * 23)); chhatri(p, near, 13.4, C + k * 22.5, 1.7, 2.6, 'sandstone'); }
  for (const [k, r] of [[-15, 4], [0, 5], [15, 4]]) p.push({ t: 'cyl', p: [x, 13.5, C + k], r: r * 1.05, h: 1.6, m: 'sandstone' }, turned(x, 15.1, C + k, 'marble', onion(r * 0.92, r * 1.7, 14)), turned(x, 15.1 + r * 1.62, C + k, 'gold', spike(r * 0.55)));
}
const chhatri2 = (x: number, z: number): Prop => turned(x, 0, z, 'sandstone', [[1.7, 0], [1.7, 13.4]]);

/** The great gate behind the start. Its arch is open: this one is made for flying through. */
function gatehouse(p: Prop[]) {
  const z = TAJ.gate;
  p.push(arch(0, 0, z, 16, 21, 12, [4, 8, 13], 'sandstone'), block(-14, z, 12, 16, 10, 'sandstone'), block(14, z, 12, 16, 10, 'sandstone'));
  for (const f of [-1, 1]) {
    for (const s of [-1, 1]) p.push(arch(s * 14, 0, z + f * 5.6, 11, 16, 1.4, [2.6, 5, 9], 'sandstone'), { ...block(s * 5.4, z + f * 6.03, 0.7, 17, 0.06, 'marble', 1), ghost: true } as Prop);
    p.push({ ...block(0, z + f * 6.03, 11.5, 0.7, 0.06, 'marble', 18), ghost: true } as Prop);
    for (const s of [-1, 1]) { p.push(turned(s * 20.6, 0, z + f * 5, 'sandstone', [[2.1, 0], [2.1, 16.6], [2.5, 17], [2.5, 17.5]])); chhatri(p, s * 20.6, 17.5, z + f * 5, 1.9, 2.8, 'sandstone'); }
    for (let i = -5; i <= 5; i++) p.push(turned(i * 1.35, 21, z + f * 5.2, 'marble', onion(0.5, 1.1, 6)));
  }
  for (const s of [-1, 1]) p.push(block(s * 57.5, z, 70, 5, 1.2, 'sandstone'), block(s * 57.5, z, 70, 0.4, 1.7, 'marble', 5), block(s * 92, (z + C - 45) / 2, 1.2, 5, z - C + 45, 'sandstone'));
}

function garden(p: Prop[], r: () => number) {
  const { half: h, y, z0, z1, mid, tank } = pool;
  for (const [a, b] of [[z0, mid + 7], [mid - 7, z1]]) {
    const z = (a + b) / 2, long = a - b;
    p.push(block(0, z, 2 * h, 0.5, long, 'lake', y - 0.5)); for (const s of [-1, 1]) p.push(block(s * (h + 0.35), z, 0.7, 0.42, long + 1.4, 'marble'), paint(s * (h + 3), z, 4.6, long, 'sandstone', 0.03));
    p.push(block(0, a + 0.35, 2 * h, 0.42, 0.7, 'marble'), block(0, b - 0.35, 2 * h, 0.42, 0.7, 'marble'));
    for (let k = b + 4; k < a - 2; k += 6) p.push({ t: 'cyl', p: [0, y, k], r: 0.12, h: 0.35, m: 'stone' });
    for (let k = b + 1; k < a; k += 5.2) for (const s of [-1, 1]) p.push({ t: 'tree', p: [s * (h + 6.4), 0, k], h: 5.2 + r() * 0.8, kind: 'cypress' });
  }
  p.push(block(0, mid, 14, tank, 14, 'marble'), { ...block(0, mid, 8, 0.04, 8, 'lake', tank), ghost: true } as Prop);
  for (const s of [-1, 1]) {
    // The path and the narrow water that cut the garden into four.
    p.push(paint(s * 49, mid, 82, 9, 'sandstone', 0.03), { ...block(s * 49, mid, 80, 0.04, 2.6, 'lake', 0.04), ghost: true } as Prop, paint(s * 28, -46 + 6, 3, 72, 'sandstone', 0.025));
    for (let k = 14; k < 88; k += 6) for (const b of [-6.4, 6.4]) p.push({ t: 'tree', p: [s * k, 0, mid + b], h: 4.6 + r(), kind: 'cypress' });
    for (let i = 0; i < 34; i++) { const x = s * (34 + r() * 54), z = 24 - r() * 108; if (Math.abs(z - mid) < 11 || TAJ.pads.some(([a, b]) => Math.hypot(a - x, b - z) < 7)) continue; p.push({ t: 'tree', p: [x, 0, z], h: 6 + r() * 5, kind: 'broad' }); }
  }
  p.push(paint(0, C, 2 * half + 60, 2 * half + 22, 'sandstone', 0.015));
  // The river behind the terrace, and trees on its far bank and outside the walls.
  p.push({ ...block(0, C - 125, 1000, 0.04, 120, 'lake', 0.01), ghost: true } as Prop);
  for (let i = 0; i < 80; i++) p.push({ t: 'tree', p: [r() * 420 - 210, 0, C - 190 - r() * 34], h: 7 + r() * 8, kind: 'broad' });
  for (let i = 0; i < 80; i++) { const s = i % 2 ? 1 : -1; p.push({ t: 'tree', p: [s * (100 + r() * 70), 0, 60 - r() * 200], h: 7 + r() * 8, kind: 'broad' }); }
}

export function taj(): MapDef {
  const p: Prop[] = [], r = seeded(1632);
  tomb(p); wing(p, 1); wing(p, -1); gatehouse(p); garden(p, r);
  const g = (x: number, y: number, z: number, heading: number): Gate => ({ at: [x, y, z] as V3, w: 4.2, h: 3.4, heading, ghost: true });
  const circuit = [g(0, 2.4, -20, 0), g(0, 3.4, -52, 0), g(6, 8, -82, 35), g(25, 13, -112, 10), g(26, 15, -142, 350), g(10, 16, -166, 280), g(-14, 16, -166, 260), g(-26, 14, -142, 190), g(-25, 12, -108, 170), g(-17, 9, -76, 170), g(-19, 9, -34, 185), g(-14, 6, -4, 145)];
  return { id: 'taj', name: 'Taj Mahal', blurb: 'White marble, a long pool and four tall towers. You can’t fly a drone here in real life.', size: 480, ground: 'grass', steps: true, props: p,
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-4, 1.7, 7], heightAt, circuit };
}
