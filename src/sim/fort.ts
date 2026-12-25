import { beam, block, box } from './build';
import { FORT } from './sites';
import { rad, seeded, type Gate, type MapDef, type Material, type Prop, type V3 } from './world';

const { x, z, half, tread, rise, levels } = FORT.well;
const heightAt = (a: number, b: number) => {
  const inside = half - Math.max(Math.abs(x - a), Math.abs(z - b));
  return inside <= 0 ? 0 : -rise * Math.min(levels, Math.ceil(inside / tread));
};

/** Each mark sits on a riser. Face the centre so there is room to stop. */
export const marks = [
  { at: [x, -3.5 * rise, z - half + 3 * tread] as V3, side: 180, name: 'Top stone' },
  { at: [x + half - 8 * tread, -8.5 * rise, z] as V3, side: 270, name: 'Middle stone' },
  { at: [x, -13.5 * rise, z + half - 13 * tread] as V3, side: 0, name: 'Low stone' },
];

function well(p: Prop[]) {
  // Back the outer lip and every tread with solid stone, down to the water.
  const bottom = -rise * levels;
  for (let i = 0; i < levels; i++) {
    const r = half - i * tread, h = -rise * i - bottom, m = i % 4 === 0 ? 'sandstone' : 'stone';
    for (const s of [-1, 1]) p.push(block(x, z + s * (r + tread / 2), 2 * (r + tread), h, tread, m, bottom),
      block(x + s * (r + tread / 2), z, tread, h, 2 * r, m, bottom));
  }
  const size = 2 * (half - (levels - 1) * tread);
  p.push(block(x, z, size, 0.5, size, 'lake', bottom - 0.5));
  for (const { at, side } of marks) {
    p.push(box(at, [1, 0.4, 0.04], 'gold', side), box(at, [0.66, 0.09, 0.06], 'dark', side));
  }
}

export function fort(): MapDef {
  const p: Prop[] = [], r = seeded(539);
  const cyl = (a: number, b: number, radius: number, h: number, m: Material, y = 0) =>
    p.push({ t: 'cyl', p: [a, y, b], r: radius, h, m });
  const wall = (a: number, b: number, w: number, yaw = 0) => {
    p.push(box([a, 3, b], [w, 6, 3], 'sandstone', yaw), box([a, 5.7, b], [w, 0.28, 3.4], 'roof', yaw));
    for (let i = 1; i < w; i += 2) p.push(box([a + (i - w / 2) * Math.cos(rad(yaw)), 6.55, b + (i - w / 2) * Math.sin(rad(yaw))], [1.25, 1.1, 3], 'sandstone', yaw));
  };
  wall(15, -53, 66);
  for (const a of [-18, 48]) {
    wall(a, -31.5, 43, 90);
    for (const b of [-10, -53]) {
      cyl(a, b, 4.5, 8.4, 'sandstone'); cyl(a, b, 4.8, 0.6, 'roof', 8.4); cyl(a, b, 4.65, 0.35, 'plaster', 7.9);
      for (let i = 0; i < 360; i += 30) p.push(box([a + 4 * Math.sin(rad(i)), 9.7, b - 4 * Math.cos(rad(i))], [1.45, 1.4, 1.4], 'sandstone', i));
    }
  }
  wall(-12.5, -10, 11); wall(15, -10, 16); wall(42.5, -10, 11);
  for (const a of [0, 30]) {
    for (const s of [-1, 1]) {
      p.push(block(a + s * 5.5, -10, 3, 10, 5, 'sandstone'), block(a + s * 5.5, -10, 3.45, 0.35, 5.45, 'roof', 10),
        block(a + s * 5.5, -10, 2.9, 0.8, 5, 'sandstone', 10.35));
      for (const k of [-1, 1]) p.push(block(a + s * 4.2, -10 + k * 2.5, 0.42, 5, 0.34, 'plaster'));
    }
    const arch = (i: number): V3 => [a + 4 * Math.sin(rad(i)), 5 + 4 * Math.cos(rad(i)), -10];
    for (let i = -90; i < 90; i += 10) {
      const u = arch(i), v = arch(i + 10), y = (u[1] + v[1]) / 2;
      p.push(beam(u, v, 0.42, 'plaster', 5.42), block((u[0] + v[0]) / 2, -10, v[0] - u[0], 10 - y, 5, 'sandstone', y));
    }
    p.push(block(a, -10, 8, 0.3, 5.2, 'roof', 9.7));
    for (let i = -3; i <= 3; i += 2) p.push(block(a + i, -10, 1.1, 1, 4, 'sandstone', 10));
  }
  // Hall with rows of carved columns and a raised floor.
  p.push(block(0, -25, 12, 0.65, 13, 'stone'), block(0, -25, 13, 0.55, 14, 'sandstone', 7), block(0, -25, 14, 0.32, 15, 'roof', 7.55));
  for (const a of [-4, 4]) for (const b of [-20, -25, -30]) {
    cyl(a, b, 0.48, 6.6, 'plaster', 0.6);
    for (const y of [0.65, 6.35]) p.push(block(a, b, 1.5, 0.65, 1.5, 'sandstone', y));
  }
  for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) p.push(block(0, -25 + s * (6.25 + i / 2), 7, 0.13 * (5 - i), 0.5, 'stone'));
  const a = 14, b = -20;
  cyl(a, b, 4, 0.6, 'sandstone'); cyl(a, b, 4.2, 0.45, 'roof', 4.8);
  for (let i = 0; i < 360; i += 45) cyl(a + 3.3 * Math.sin(rad(i)), b + 3.3 * Math.cos(rad(i)), 0.25, 4.2, 'plaster', 0.6);
  for (let i = 0; i < 12; i++) cyl(a, b, Math.sqrt(144 - i * i) * 0.29, 0.26, 'plaster', 5.25 + 0.26 * i);
  cyl(a, b, 0.35, 1.1, 'gold', 8.37);
  well(p);
  const tree = (a: number, b: number) => p.push({ t: 'tree', p: [a, 0, b], kind: 'broad', h: 7 + r() * 6 });
  for (const [a, b] of [[-11, -33], [12, -46], [41, -17], [14, -2], [-10, 4], [41, 2]]) tree(a, b);
  for (let i = 0; i < 118; i++) { const d = 56 + r() * 55; tree(15 + d * Math.sin(i * 2.4), -32 + d * Math.cos(i * 2.4)); }
  const gate = (x: number, y: number, z: number, heading: number): Gate => ({ at: [x, y, z], w: 4, h: 3.4, heading, ghost: true });
  const circuit = [gate(0, 3, -10, 0), gate(0, 3, -25, 0), gate(0, 10, -53, 10), gate(15, 9, -64, 90),
    gate(30, 10, -53, 170), gate(x, -1.6, z, 180), gate(30, 3, -10, 180), gate(24, 4, 6, 235), gate(5, 3, 6, 305)];
  return { id: 'fort', name: 'Hill fort', blurb: 'Fly through stone arches and dive into a deep stepwell.',
    size: 500, ground: 'dust', props: p, start: { at: [0, 0, 0], heading: 0 }, pilot: [-3, 1.7, 6], heightAt, circuit,
    cutout: { x0: x - half - tread, x1: x + half + tread, z0: z - half - tread, z1: z + half + tread } };
}
