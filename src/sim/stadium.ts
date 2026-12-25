import { beam, block, box } from './build';
import { STADIUM } from './sites';
import { rad, seeded, type MapDef, type Material, type Prop, type V3 } from './world';

export function stadium(): MapDef {
  const p: Prop[] = [], centre = -24;
  const paint = (x: number, z: number, w: number, d: number, m: Material = 'white', y = 0.024) =>
    p.push({ t: 'box', p: [x, y, z], s: [w, 0.01, d], m, ghost: true });
  paint(0, centre, 4, 23, 'wood', 0.01);
  for (const s of [-1, 1]) {
    const z = centre + s * 10;
    paint(0, z, 3, 0.09); paint(0, z - s, 4, 0.09);
    for (const x of [-1.4, 1.4]) paint(x, z, 0.09, 2);
    for (const x of [-0.14, 0, 0.14]) p.push(block(x, z, 0.055, 0.76, 0.055, 'plaster'));
    p.push(block(0, z, 0.36, 0.04, 0.05, 'gold', 0.76));
    p.push(block(0, centre + 60 * s, 13, 5, 0.3, 'white', 0.6));
    for (const x of [-5, 5]) p.push(block(x, centre + 60 * s, 0.24, 1, 0.4, 'dark'));
    // The two team benches, open towards the pitch.
    const x = -49, b = centre + s * 10;
    p.push(block(x, b, 3.4, 0.18, 11, 'blue', 2.6), block(x - 1.5, b, 0.2, 2.6, 11, 'glass'),
      block(x, b, 0.7, 0.5, 10, s === 1 ? 'gold' : 'orange'));
    for (const k of [-5, 5]) p.push(block(x, b + k, 3.2, 2.6, 0.14, 'blue'));
  }
  const oval = (a: number, r: number, y: number): V3 => [r * Math.sin(rad(a)), y, centre - (r + 9) * Math.cos(rad(a))];
  for (let a = 0; a < 360; a += 3) {
    const line = beam(oval(a, 46, 0.02), oval(a + 3, 46, 0.02), 0.02, 'white', 0.26);
    if (line.t === 'box') line.ghost = true;
    p.push(line);
  }
  // Wedges leave four entrances. Each tier has two banks of seats and a central stair.
  for (let a = 0; a < 360; a += 10) {
    if (a % 90 === 0) continue;
    const panel = (r: number, y: number, w: number, h: number, d: number, m: Material, offset = 0) => {
      const [x, , z] = oval(a, r, y);
      p.push(box([x + offset * Math.cos(rad(a)), y, z + offset * Math.sin(rad(a))], [w, h, d], m, a));
    };
    panel(53, 0.65, 9, 1.3, 0.32, a % 20 ? 'blue' : 'containerB');
    for (let i = 0; i < 10; i++) {
      const r = 54 + i * 1.22, h = 1.2 + i * 0.72, width = (r + 8 * Math.sin(rad(a)) ** 2) * 0.175;
      panel(r, h / 2, width, h, 1.26, 'concrete');
      const color = i === 5 ? 'white' : (a < 180) === (i < 5) ? 'blue' : 'orange';
      for (const s of [-1, 1]) for (let j = 0; j < 6; j++)
        panel(r + 0.16, h + 0.26, (width - 1.6) / 13, 0.52, 0.58, color, s * (0.8 + (j + 0.5) * (width - 1.6) / 12));
    }
    panel(66, 5, 11.6, 10, 0.4, 'glass');
    for (const u of [-4, 4]) panel(65, 11, 0.26, 6, 0.26, 'white', u);
    panel(61, 14, 11, 0.34, 10, 'white'); panel(56, 13.8, 9.9, 0.55, 0.35, 'blue');
    panel(56, 13.45, 9, 0.1, 0.12, 'led');
    if (a % 90 !== 40) continue;
    panel(63, 13, 1.1, 26, 1.1, 'metal');
    panel(63, 27, 10, 5, 0.5, 'dark');
    for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) panel(62.6, 27 + 0.91 * j, 0.9, 0.78, 0.34, 'led', i * 1.06);
  }
  p.push(block(0, -91, 18, 8, 0.8, 'dark', 11), block(0, -90.5, 17, 7, 0.2, 'score', 11.5));
  for (const x of [-6, 6]) p.push(block(x, -91, 0.55, 11, 0.55, 'metal'));
  for (const [x, z] of STADIUM.poles) {
    p.push(block(x, z, 0.7, 0.22, 0.7, 'dark'), block(x, z, 0.26, 4.6, 0.26, 'orange'));
    for (let y = 0.6; y < 4.6; y += 1) p.push(block(x, z, 0.28, 0.33, 0.28, 'white', y));
  }
  for (const [x, h, z] of STADIUM.bars) {
    for (const s of [-1, 1]) p.push(block(x + s * 3, z, 0.2, h + 0.7, 0.2, 'blue'));
    p.push(block(x, z, 6, 0.18, 0.16, 'orange', h));
    for (const dx of [-2, -1, 0, 1, 2]) p.push(block(x + dx, z, 0.45, 0.2, 0.18, 'white', h - 0.01));
  }
  const { goal: [x, y, z], half, radius } = STADIUM;
  paint(x, half, 14, 0.28);
  for (const b of [z, 2 * half - z]) {
    const rim = (i: number): V3 => [x + radius * Math.sin(rad(i)), y + radius * Math.cos(rad(i)), b];
    for (let i = 0; i < 360; i += 15) p.push(beam(rim(i), rim(i + 15), 0.18, b === z ? 'amberLight' : 'blueLight'));
    p.push(block(x, b, 0.22, y - radius, 0.3, 'white'), block(x, b, 2, 0.24, 1, 'dark'));
  }
  const random = seeded(80);
  for (let i = 0; i < 80; i++) p.push({ t: 'tree', p: oval(i * 4.5, 79 + random() * 15, 0), kind: 'broad', h: 8 + 10 * random() });
  return { id: 'stadium', name: 'Cricket stadium', blurb: 'Weave past poles or score a goal under the lights.',
    size: 500, ground: 'grass', props: p, start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 1.7, 6], heightAt: () => 0 };
}
