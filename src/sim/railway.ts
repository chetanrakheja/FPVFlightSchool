import { beam, block } from './build';
import { RAILWAY } from './sites';
import { seeded, type MapDef, type Prop } from './world';

const { tracks, platforms, footbridge, water, wire } = RAILWAY;
const platform = (x: number, z: number) => z >= -92 && z <= -8 && platforms.some(a => Math.abs(x - a) <= 6);
const heightAt = (x: number, z: number) => {
  if (platform(x, z)) return 1;
  if (z > water.z0 && z < water.z1 && x > water.x0 && x < water.x1 && Math.abs(x - tracks[0]) > 2.3) return -3;
  return 0;
};

function train(p: Prop[], x: number, goods: boolean) {
  for (let i = 0; i < 6; i++) {
    const z = -9 - i * 12;
    p.push(block(x, z, 3.1, 0.48, 11.9, 'dark', 0.77));
    for (const s of [-1, 1]) {
      for (const k of [-4.6, -3.5, 3.5, 4.6]) {
        p.push(block(x + s * 1.17, z + k, 0.3, 0.7, 0.8, 'dark', 0.16), block(x + s * 1.33, z + k, 0.1, 0.26, 0.32, 'metal', 0.44));
      }
      p.push(block(x + s * 0.94, z + 5.98, 0.44, 0.22, 0.22, 'metal', 0.92));
    }
    if (goods && i) {
      const color = i % 2 ? 'containerA' : 'containerB';
      p.push(block(x, z, 3.2, 2.55, 11.5, color, 1.25));
      for (const s of [-1, 1]) for (let k = -5; k <= 5; k++) p.push(block(x + s * 1.6, z + k, 0.09, 2.55, 0.08, 'dark', 1.25));
      continue;
    }
    const color = goods ? 'roof' : 'blue';
    p.push(block(x, z, 3.28, 2.9, 11.58, color, 1.25), block(x, z, 3.4, 0.23, 11.78, 'metal', 4.15),
      block(x, z, 2.9, 0.17, 11.72, 'concrete', 4.38), block(x, z, 3.32, 0.22, 11.62, 'plaster', 1.8));
    for (const s of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        const a = x + s * 1.66, b = z + k * 1.26;
        p.push(block(a, b, 0.08, 1.18, 1.16, 'white', 2.45), block(a + s * 0.04, b, 0.09, 1, 1.02, 'glass', 2.54),
          block(a + s * 0.1, b, 0.04, 0.055, 1, 'dark', 3.14));
      }
      for (const k of [-5, 5]) p.push(block(x + s * 1.65, z + k, 0.1, 2.56, 1, 'containerB', 1.25),
        block(x + s * 1.72, z + k, 0.1, 0.8, 0.65, 'glass', 2.7), block(x + s * 1.7, z + k, 0.35, 0.14, 1.1, 'metal', 1.12));
      if (!i) p.push(block(x + s * 0.75, z + 5.82, 1.28, 1.1, 0.14, 'dark', 2.72),
        block(x + s * 0.75, z + 5.92, 1.1, 0.86, 0.1, 'glass', 2.84), block(x + s * 1.15, z + 5.88, 0.38, 0.25, 0.22, 'led', 2.16));
    }
    if (!i) p.push(block(x, z + 5.82, 3.3, 0.38, 0.18, 'gold', 1.65), block(x, z + 5.8, 0.64, 0.23, 0.16, 'led', 3.89));
  }
}

function bridge(p: Prop[]) {
  const x = tracks[0], b = (water.z0 + water.z1) / 2;
  p.push(block(x, b, 4.6, 0.55, 20, 'dark', -0.55), block(-43, b, 94, 0.5, 20, 'lake', -3.5));
  for (const s of [-1, 1]) {
    p.push(block(-43, b + s * 10.25, 95, 3, 0.5, 'stone', -3), block(-43 + s * 47.25, b, 0.5, 3, 20, 'stone', -3),
      block(x, b + s * 9.5, 5.2, 2.05, 1, 'concrete', -3));
    const a = x + s * 2;
    for (const k of [-1, 1]) p.push(block(a, b + k * 9.5, 0.7, 0.4, 0.9, 'gold', -0.95));
    for (const h of [0, 3.6]) p.push(block(a, b, 0.42, 0.34, 20, 'containerB', h));
    for (let i = 0; i <= 8; i++) {
      const z = b - 10 + i * 2.5;
      p.push(block(a, z, 0.3, 3.6, 0.18, 'containerB'));
      if (i) p.push(beam([a, i % 2 ? 0.2 : 3.7, z - 2.5], [a, i % 2 ? 3.7 : 0.2, z], 0.3, 'blue'));
    }
  }
}

function platformsAndStairs(p: Prop[]) {
  const b = footbridge;
  p.push(block(12, b, 33, 0.45, 4, 'concrete', 7.35), block(12, b, 34, 0.3, 4.8, 'blue', 10.4));
  for (const s of [-1, 1]) {
    p.push(block(12, b + 1.9 * s, 33, 0.13, 0.16, 'gold', 8.9));
    for (let x = -4; x <= 28; x += 2) {
      p.push(block(x, b + 1.9 * s, 0.14, 2.6, 0.14, 'white', 7.8));
      if (x < 28) p.push(beam([x, 7.8, b + 1.9 * s], [x + 2, 8.9, b + 1.9 * s], 0.1, 'white'));
    }
  }
  for (const x of platforms) {
    const a = x === 0 ? -3.6 : 27.6;
    p.push(block(x, -50, 12, 1, 84, 'concrete'));
    for (const s of [-1, 1]) p.push(block(x + s * 5.55, -50, 0.25, 0.03, 84, 'gold', 1),
      block(a + s * 1.25, b, 0.34, 6.4, 3.7, 'metal', 1),
      beam([a + s * 1.35, 8.9, b + 2], [a + s * 1.35, 2.1, b + 16], 0.13, 'gold'));
    for (let i = 0; i < 28; i++) {
      const h = (28 - i) * 6.8 / 28;
      p.push(block(a, b + i / 2 + 2.25, 2.8, h, 0.5, 'stone', 1));
      if (i % 3 === 0) for (const s of [-1, 1]) p.push(block(a + s * 1.35, b + i / 2 + 2.25, 0.08, 1.1, 0.08, 'gold', h + 1));
    }
    for (const [z, length] of [[-17, 14], [-74, 28]]) {
      for (const s of [-1, 1]) {
        p.push(beam([x, 6.4, z], [x + s * 5.9, 5.3, z], 0.2, 'blue', length));
        for (let k = -length / 2 + 2; k < length / 2; k += 5) {
          p.push(block(x + s * 3.5, z + k, 0.22, 4.8, 0.22, 'white', 1), block(x + s * 3.5, z + k, 0.3, 1, 0.3, 'roof', 1),
            block(x + s, z + k, 0.7, 0.14, 3, 'wood', 1.48), block(x + s * 0.7, z + k, 0.15, 0.58, 3, 'wood', 1.58));
          for (const u of [-1, 1]) p.push(block(x + s, z + k + u, 0.52, 0.5, 0.16, 'dark', 1));
        }
      }
    }
    for (let i = 0; i < 5; i++) p.push(block(x, -7.85 + i * 0.3, 4, 0.18 * (5 - i), 0.3, 'stone'));
    p.push(block(x, -9, 5, 1.22, 0.16, 'board', 2.7));
    for (const s of [-1, 1]) p.push(block(x + s * 2.2, -9, 0.14, 1.7, 0.14, 'dark', 1));
  }
}

export function railway(): MapDef {
  const p: Prop[] = [], r = seeded(122);
  platformsAndStairs(p); bridge(p);
  for (const x of tracks) {
    for (const z of [-146, 38]) {
      p.push(block(x, z, 3.2, 0.42, 0.5, 'roof', 1.12));
      for (const s of [-1, 1]) p.push(block(x + s * 0.85, z, 0.3, 1, 0.4, 'dark', 0.2),
        block(x + s * 0.85, z, 0.54, 0.44, 0.56, 'white', 1.11));
    }
    for (let z = -146; z <= 38; z++) p.push(block(x, z, 2.9, 0.09, 0.26, 'wood'));
    for (const s of [-1, 1]) p.push(block(x + s * 0.85, -54, 0.12, 0.14, 185, 'metal', 0.09));
    p.push(block(x, -54, 0.055, 0.065, 185, 'dark', wire), block(x, -54, 0.05, 0.05, 185, 'dark', wire + 0.85));
    for (let z = -132; z <= 36; z += 6) p.push(block(x, z, 0.04, 0.85, 0.04, 'dark', wire));
    const sign = x === 9 || x === 33 ? 1 : -1;
    for (const z of [-144, -126, -98, -74, -50, -23, 5, 33]) {
      const a = x + sign * 2.7;
      p.push(block(a, z, 0.23, 7.4, 0.24, 'metal'), block(x + sign * 1.35, z, 2.9, 0.13, 0.14, 'metal', 6.85),
        beam([a, 5, z], [x + sign, 6.85, z], 0.14, 'metal'));
    }
    for (const z of [-94, 14]) {
      const a = x + sign * 2.6;
      p.push(block(a, z, 0.16, 4.6, 0.16, 'white'), block(a, z, 0.58, 1.65, 0.48, 'dark', 3.2),
        block(a, z + 0.25, 0.34, 0.34, 0.08, 'pinkLight', 4.34), block(a, z + 0.25, 0.34, 0.34, 0.08, 'glass', 3.47));
    }
  }
  train(p, tracks[0], false); train(p, tracks[3], true);
  p.push(block(-9.95, -83, 0.12, 0.17, 0.95, 'gold', 0.08));
  for (const z of [-27, -23]) for (const x of [-26, -22]) p.push(block(x, z, 0.46, 11, 0.46, 'concrete'));
  p.push({ t: 'cyl', p: [-24, 11, -25], r: 4, h: 4, m: 'plaster' }, { t: 'cyl', p: [-24, 14, -25], r: 4.1, h: 0.8, m: 'blue' });
  p.push(block(46, -22, 12, 6, 28, 'plaster'), block(46, -22, 14, 0.4, 30, 'roof', 6), block(46, -8, 3, 4, 0.3, 'wood'));
  for (let z = -34; z <= -10; z += 4) p.push(block(40, z, 0.28, 2.5, 2, 'glass', 1.6), block(39.5, z, 1.4, 0.2, 2.5, 'roof', 4.1));
  // Outside the station: rickshaws and a taxi wait, and somebody sells tea and vada pav on the platforms.
  for (const [z, yaw] of [[15, 78], [18.4, 84], [21.8, 96]]) p.push({ t: 'model', id: 'rickshaw', p: [-18, 0, z], h: 1.7, yaw });
  p.push({ t: 'model', id: 'taxi', p: [-18.5, 0, 26], h: 1.75, yaw: 90 }, { t: 'model', id: 'teastall', p: [4.3, 1, -27.4], h: 2.4, yaw: 90 }, { t: 'model', id: 'vadapav', p: [20, 1, -29.5], h: 2.16, yaw: 90 });
  for (let i = 0; i < 96; i++) {
    const a = i % 2 ? -30 - r() * 20 : 52 + r() * 20, b = 46 - r() * 210;
    if (b > -126 && b < -98) continue;
    p.push({ t: 'tree', p: [a, 0, b], h: 6 + r() * 10, kind: 'broad' });
  }
  return { id: 'railway', name: 'Railway station', size: 550, ground: 'dust', props: p, cutout: water,
    blurb: 'Explore parked trains, platforms and a steel bridge.', start: { at: [0, 0, 0], heading: 0 }, pilot: [2, 1.7, 6], heightAt };
}
