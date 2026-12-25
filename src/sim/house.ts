import { beam, block, box } from './build';
import { HOUSE } from './sites';
import { seeded, type MapDef, type Material, type Prop } from './world';

export function house(): MapDef {
  const p: Prop[] = [], { rooms, doors, windows, loop } = HOUSE;
  const add = (...args: Parameters<typeof block>) => p.push(block(...args));
  const cyl = (x: number, z: number, r: number, h: number, m: Material, y = 0) => p.push({ t: 'cyl', p: [x, y, z], r, h, m });
  const mat = (x: number, z: number, w: number, d: number, m: Material, y = 0.012) =>
    p.push({ t: 'box', p: [x, y - 0.01, z], s: [w, 0.02, d], m, ghost: true });

  // Split each wall at its openings. Trim sits outside the clear width and height.
  function wall(side: boolean, line: number, start: number, end: number, paint: Material) {
    const along = side ? 2 : 0, across = side ? 0 : 2;
    const part = (a: number, b: number, y: number, h: number, m = paint, depth = 0.16) => {
      const c = (a + b) / 2;
      if (side) add(line, c, depth, h, b - a, m, y);
      else add(c, line, b - a, h, depth, m, y);
    };
    // Walls end just inside the trim, so the two never share a face and flicker.
    const tuck = 0.01; let last = start;
    for (const { at, w, h } of [...doors, ...windows].sort((a, b) => a.at[along] - b.at[along])) {
      if (at[across] !== line || at[along] <= start || at[along] >= end) continue;
      const a = at[along] - w / 2, b = a + w, y = at[1] - h / 2, top = y + h;
      part(last, a - tuck, 0, 3);
      if (y) { part(a - tuck, b + tuck, 0, y - tuck); part(a - 0.1, b + 0.1, y - 0.06, 0.06, 'teak', 0.32); }
      part(a - tuck, b + tuck, top + tuck, 3 - top - tuck);
      part(a - 0.07, b + 0.07, top, 0.08, 'teak', 0.22);
      for (const v of [a - 0.035, b + 0.035]) part(v - 0.035, v + 0.035, y, h, 'teak', 0.22);
      last = b + tuck;
    }
    part(last, end, 0, 3);
  }
  for (const room of Object.values(rooms)) {
    const { x0, x1, z0, z1 } = room;
    wall(false, z1, x0, x1, z1 === -6 ? 'gold' : 'white');
    wall(true, x0, z0, z1, x0 === -2.5 ? 'mint' : 'white');
  }
  wall(false, -16, -7, 7, 'mint'); wall(true, 7, -16, -6, 'white');
  mat(0, -10, 14, 12, 'tile');
  // Roof, stairwell and parapet
  add(0.9, -10, 12.6, 0.2, 12.4, 'white', 3);
  add(-6.3, -13.85, 1.8, 0.2, 4.7, 'white', 3);
  add(-6.3, -5.1, 1.8, 0.2, 2.6, 'white', 3);
  for (const s of [-1, 1]) {
    add(7 * s, -10, 0.15, 0.8, 12, 'white', 3.2);
    add(0, -10 + s * 6, 14, 0.8, 0.15, 'white', 3.2);
    add(7 * s, -10, 0.2, 0.08, 12, 'roof', 4);
    add(0, -10 + s * 6, 14, 0.08, 0.2, 'roof', 4);
  }
  for (let i = 0; i < 18; i++) {
    const z = -6.425 - i * 0.28, y = (i + 1) * 3.2 / 18;
    add(-6.2, z, 1.5, y - 0.04, 0.28, 'concrete'); add(-6.2, z, 1.51, 0.04, 0.3, 'teak', y - 0.04);
    if (i % 3 === 0 || i === 17) cyl(-5.5, z, 0.025, 0.85, 'dark', y);
  }
  p.push(beam([-5.5, 1.03, -6.425], [-5.5, 4.05, -11.185], 0.07, 'wood'));
  add(5, -13, 1.8, 0.32, 1.8, 'concrete', 3.2);
  cyl(5, -13, 0.73, 1.45, 'dark', 3.52); cyl(5, -13, 0.38, 0.12, 'dark', 4.97);
  for (let i = 0; i < 6; i++) cyl(5, -13, 0.76, 0.055, 'glass', 3.62 + i * 0.24);

  function plant(x: number, z: number, y = 0) {
    cyl(x, z, 0.17, 0.33, 'roof', y); cyl(x, z, 0.2, 0.06, 'orange', y + 0.29);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      p.push(beam([x, y + 0.34, z], [x + 0.28 * Math.cos(a), y + 0.65 + i % 3 * 0.14, z + 0.28 * Math.sin(a)], 0.055, i % 2 ? 'leaf' : 'mint', 0.14));
    }
  }
  // A woven cot and pots on the terrace
  add(1, -7, 1.95, 0.08, 0.88, 'rug', 3.56);
  for (const x of [0.08, 1.92]) for (const z of [-7.39, -6.61]) cyl(x, z, 0.05, 0.5, 'teak', 3.2);
  for (const z of [-7.44, -6.56]) add(1, z, 2, 0.09, 0.07, 'wood', 3.55);
  for (const x of [-3, -2, -1, 0, 1, 2, 3]) plant(x, -15.45, 3.2);

  // Verandah and garden
  for (let i = 0; i < 8; i++) mat(0, -3.6 + i * 0.66, 1.5, 0.57, 'stone');
  mat(0, -5.15, 1.45, 1.1, 'rug', 0.019);
  for (const x of [-0.88, 0.88]) add(x, -5.9, 0.05, 0.05, 0.2, 'teak', 2.56);
  for (let i = -8; i <= 8; i++) {
    const y = 2.37 + 0.15 * Math.cos(i * Math.PI / 4);
    cyl(i * 0.11, -5.85, 0.065, 0.15, i % 2 ? 'orange' : 'gold', y);
  }
  for (const x of [-6.7, -2.2, 2.2, 6.7]) {
    add(x, -4.3, 0.24, 3, 0.24, 'white');
    for (const y of [0, 2.7]) add(x, -4.3, 0.36, 0.3, 0.36, 'roof', y);
    plant(x + Math.sign(x) * 0.55, -4.3);
  }
  add(0, -4.05, 14.4, 0.25, 0.3, 'roof', 2.86);
  for (const s of [-1, 1]) {
    add(12 * s, -7, 0.2, 1.85, 26, 'brick'); add(0, -7 + 13 * s, 24, 1.85, 0.2, 'brick');
    for (let i = 0; i < 5; i++) plant(s * 11.3, -2 - i * 3);
    cyl(-7 + 2 * s, 1, 0.045, 2, 'dark');
  }
  add(-7, 1, 4, 0.025, 0.025, 'dark', 1.9);
  (['rose', 'white', 'blue', 'gold', 'mint'] as const).forEach((m, i) => {
    const x = -8.5 + i * 0.74;
    add(x, 1, 0.62, 0.9, 0.03, m, 1.02); add(x, 1, 0.62, 0.045, 0.04, 'white', 1.12);
  });
  const rand = seeded(24);
  for (let i = 0; i < 64; i++) {
    const a = 2.4 * i, r = 20 + rand() * 9;
    p.push({ t: 'tree', p: [r * Math.cos(a), 0, -7 + r * Math.sin(a)], h: 6 + rand() * 6, kind: 'broad' });
  }
  for (const x of [-9, 9]) p.push({ t: 'tree', p: [x, 0, 3], h: 6, kind: 'broad' });

  // Living room
  for (const z of [-10.45, -9.8, -9.15]) {
    add(-2.39, z, 0.06, 0.78, 0.53, 'teak', 1.35);
    add(-2.35, z, 0.025, 0.68, 0.43, 'rug', 1.4);
  }
  mat(-0.7, -9.5, 2.4, 2.8, 'rug', 0.019);
  add(-1.91, -9.8, 0.92, 0.3, 2.6, 'teak');
  for (const z of [-10.58, -9.8, -9.02]) {
    add(-1.9, z, 0.9, 0.18, 0.74, 'mint', 0.3);
    add(-2.23, z, 0.24, 0.56, 0.74, 'lake', 0.46);
  }
  for (const z of [-11, -8.6]) {
    add(-1.91, z, 0.92, 0.4, 0.2, 'mint', 0.3);
    add(-2, z + (z < -10 ? 0.3 : -0.3), 0.22, 0.42, 0.38, 'gold', 0.48);
  }
  add(2.15, -7.8, 0.5, 0.48, 2, 'teak'); add(2.35, -7.8, 0.08, 0.84, 1.48, 'dark', 0.8);
  plant(1.6, -11.5);
  cyl(0, -9, 0.025, 0.42, 'dark', 2.58); cyl(0, -9, 0.14, 0.13, 'teak', 2.5);
  for (const a of [0, 120, 240]) {
    const t = a * Math.PI / 180;
    p.push(box([0.43 * Math.cos(t), 2.54, -9 + 0.43 * Math.sin(t)], [0.69, 0.04, 0.14], 'teak', a));
  }

  function table(x: number, z: number, w: number, d: number, h: number, m: Material) {
    add(x, z, w, 0.07, d, m, h - 0.07);
    for (const s of [-1, 1]) for (const t of [-1, 1]) add(x + s * (w / 2 - 0.07), z + t * (d / 2 - 0.07), 0.065, h - 0.07, 0.065, 'teak');
  }
  table(4.5, -8, 1, 1.9, 0.78, 'wood');
  for (const s of [-1, 1]) for (const z of [-8.48, -7.52]) {
    table(4.5 + s * 0.78, z, 0.45, 0.45, 0.46, 'mint');
    add(4.5 + s * 0.97, z, 0.06, 0.5, 0.44, 'teak', 0.46);
    cyl(4.5 + s * 0.29, z, 0.16, 0.025, 'white', 0.78);
  }
  cyl(4.5, -8, 0.14, 0.19, 'rose', 0.78); plant(6.4, -6.6);
  // Kitchen
  for (let i = 0; i < 5; i++) {
    const x = 3 + i * 0.77;
    add(x, -15.57, 0.76, 0.74, 0.64, 'mint'); add(x, -15.23, 0.24, 0.035, 0.04, 'teak', 0.7);
    if (i === 0 || i === 4) add(x, -15.69, 0.76, 0.74, 0.42, 'wood', 1.65);
  }
  add(4.54, -15.57, 3.86, 0.06, 0.69, 'dark', 0.74);
  for (const x of [5.6, 6.1]) cyl(x, -15.53, 0.19, 0.04, 'metal', 0.8);
  cyl(6.1, -15.53, 0.16, 0.22, 'roof', 0.84); cyl(6.1, -15.53, 0.18, 0.03, 'metal', 1.06);
  add(6.46, -12.54, 0.82, 1.88, 0.8, 'metal'); add(6.04, -12.54, 0.04, 0.045, 0.8, 'dark', 1.3);
  add(6.02, -12.82, 0.06, 0.52, 0.045, 'dark', 0.68);

  for (const [x, m] of [[-5.63, 'rose'], [1.46, 'blue']] as const) {
    add(x, -14.84, 1.58, 0.32, 2.1, 'teak'); add(x, -14.84, 1.58, 0.2, 2.08, 'white', 0.32);
    add(x, -14.52, 1.6, 0.08, 1.45, m, 0.52); add(x, -14, 1.61, 0.02, 0.24, 'rug', 0.6);
    for (const s of [-1, 1]) add(x + s * 0.38, -15.49, 0.65, 0.15, 0.4, 'white', 0.52);
    add(x, -12.43, 1.48, 2.18, 0.62, 'wood');
    for (const s of [-1, 1]) add(x + s * 0.06, -12.76, 0.035, 0.35, 0.05, 'gold', 1);
    const side = x < 0 ? 1 : -1;
    table(x + side * 1.07, -15.49, 0.48, 0.48, 0.55, 'wood');
    cyl(x + side * 1.07, -15.49, 0.04, 0.19, 'teak', 0.55);
    cyl(x + side * 1.07, -15.49, 0.15, 0.18, 'led', 0.74);
    mat(x, -13.27, 1.75, 0.78, 'rug', 0.02);
  }
  for (const [x, z] of [[-1.4, -8], [4.5, -8], [-4, -9], [-4.6, -14], [0, -14], [4.5, -14], [0, -5]]) {
    cyl(x, z, 0.02, 0.32, 'dark', 2.68); cyl(x, z, 0.22, 0.13, 'amberLight', 2.55); cyl(x, z, 0.17, 0.04, 'led', 2.51);
  }
  const circuit = [[0, 0], [1, 45], [2, 90], [4, 0], [6, 90], [8, 180], [10, 250], [11, 315]]
    .map(([i, heading]) => ({ at: loop[i], heading, w: 1.1, h: 1, ghost: true }));
  return { id: 'house', name: 'House and garden', drone: 'whoop', size: 120, ground: 'grass', props: p, circuit,
    blurb: 'Fly through open windows, under the dining table and up to the terrace. Eight gates show a way round.',
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-4, 1.7, 4], heightAt: () => 0 };
}
