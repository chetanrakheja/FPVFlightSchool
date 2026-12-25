import { beam, block, box } from './build';
import { ARENA, ENERGY, FARM, QUAKE, VILLAGE, WAREHOUSE, type Rect } from './sites';
import { seeded, type MapDef, type Material, type Prop, type V3 } from './world';

const base = (id: string, name: string, blurb: string, ground: MapDef['ground'], props: Prop[], size = 600): MapDef =>
  ({ id, name, blurb, ground, props, size, start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 1.7, 7], heightAt: () => 0 });

const cyl = (x: number, z: number, r: number, h: number, m: Material, y = 0): Prop => ({ t: 'cyl', p: [x, y, z], r, h, m });
const tree = (x: number, z: number, h: number): Prop => ({ t: 'tree', p: [x, 0, z], kind: 'broad', h });
const paint = (x: number, z: number, w: number, d: number, m: Material, y = 0.012): Prop =>
  ({ t: 'box', p: [x, y - 0.01, z], s: [w, 0.02, d], m, ghost: true });

function grove(p: Prop[], z: number, radius: number) {
  const r = seeded(42);
  for (let i = 0; i < 114; i++) {
    const a = i * 2.4, d = radius + r() * 40;
    p.push(tree(Math.sin(a) * d, z + Math.cos(a) * d, 6 + r() * 11));
  }
}

export function farm(): MapDef {
  const p: Prop[] = [], r = seeded(57);
  function plot({ x0, x1, z0, z1 }: Rect, crop: Material) {
    const w = x1 - x0, d = z1 - z0, x = x0 + w / 2, z = z0 + d / 2;
    p.push(block(x, z, w, 0.32, d, crop));
    for (let i = 0; i < w; i++) p.push(block(x0 + i + 0.5, z, 0.76, 0.15 + r() * 0.08, d, crop, 0.32));
    for (const s of [-1, 1]) p.push(block(x + s * (w / 2 + 0.4), z, 0.8, 0.25, d, 'wood'), block(x, z + s * (d / 2 + 0.4), w + 1.6, 0.25, 0.8, 'wood'));
  }
  plot(FARM.spray, 'leaf'); plot(FARM.survey, 'wheat');
  for (const x of [-127, -84, -41, 2, 45, 88]) {
    plot({ x0: x, x1: x === -84 ? -62 : x + 39, z0: -162, z1: -105 }, r() < 0.5 ? 'wheat' : 'leaf');
    plot({ x0: x, x1: x === -84 ? -62 : x + 39, z0: 15, z1: 57 }, r() < 0.5 ? 'wheat' : 'leaf');
  }
  plot({ x0: -118, x1: -68, z0: -85, z1: -12 }, 'wheat');
  plot({ x0: 76, x1: 124, z0: -85, z1: -12 }, 'leaf');
  p.push(paint(-55, -46, 9, 110, 'lake'), block(-55, -7, 13, 0.35, 5, 'concrete', 0.55));
  for (const x of [-60, -50]) p.push(block(x, -46, 1, 0.6, 110, 'stone'));
  for (const x of [-61, -49]) p.push(block(x, -7, 1, 0.6, 5, 'brick'));
  for (let i = 0; i < 25; i++) p.push(tree(-64, 6 - i * 4, 6 + r() * 6));
  // Pump house and delivery pipe
  p.push(block(-17, -11, 6, 3.4, 5, 'brick'), block(-17, -11, 7, 0.26, 6, 'plaster', 3.4),
    block(-16, -8.45, 1.5, 2.5, 0.16, 'containerB'), block(-18.6, -8.45, 1.2, 1, 0.15, 'dark', 1.4),
    cyl(-12, -11, 0.7, 1, 'blue'), cyl(-12, -11, 0.14, 0.8, 'metal', 1),
    beam([-12, 1.8, -11], [-9, 1.8, -11], 0.28, 'metal'), cyl(-9, -11, 0.14, 0.8, 'metal', 1),
    block(-9, -11, 2, 0.48, 3, 'concrete'), block(-9, -11, 1.6, 0.04, 2.6, 'lake', 0.48), tree(-23, -11, 12));
  for (let i = 0; i < 9; i++) p.push(cyl(13 + i % 3 * 2.3, -8 - Math.floor(i / 3) * 2.4, 1.1, 1 + r(), 'wheat'));
  const { wireZ: z, wireY: y } = FARM;
  for (let x = -120; x <= 120; x += 40) {
    p.push(block(x, z, 0.3, y + 0.5, 0.3, 'concrete'), block(x, z, 0.2, 0.16, 3, 'metal', y - 0.4));
    for (const dz of [-1.25, 1.25]) p.push(cyl(x, z + dz, 0.13, 0.28, 'glass', y - 0.25));
  }
  for (const dz of [-1.25, 0, 1.25]) p.push(box([0, y, z + dz], [240, 0.06, 0.06], 'dark'));
  grove(p, -50, 164);
  return base('farm', 'Farm', 'Wheat, vegetables and a canal. Spray a crop or map a field.', 'grass', p);
}

function house(p: Prop[], x: number, z: number, floors: number, m: Material) {
  const h = floors * 3.3;
  p.push(block(x, z, 10, h, 9, m), block(x, z, 10.6, 0.25, 9.6, 'plaster', h),
    block(x, z + 4.55, 1.6, 2.5, 0.15, 'wood'), block(x, z + 5, 2.4, 0.25, 1, 'stone'));
  for (let i = 0; i < floors; i++) for (const s of [-1, 1]) {
    const y = 3.3 * i + 1;
    p.push(block(x + s * 3, z + 4.55, 1.6, 1.5, 0.14, 'glass', y), block(x + s * 3, z + 4.9, 2, 0.14, 1, 'plaster', y + 1.55),
      block(x + s * 5, z, 0.14, 1.5, 2, 'glass', y), block(x + s * 3, z - 4.5, 1.6, 1.5, 0.14, 'glass', y));
  }
}

export function village(): MapDef {
  const p: Prop[] = [], r = seeded(80), colors: Material[] = ['mint', 'rose', 'gold', 'plaster', 'brick'];
  VILLAGE.road.forEach(([x, z], i, loop) => {
    const [a, b] = loop[(i + 1) % loop.length], w = Math.abs(x - a), d = Math.abs(z - b);
    p.push(paint((x + a) / 2, (z + b) / 2, w ? w + 6 : 6, d || 6, 'road'));
    for (let j = 4; j < w + d; j += 6) p.push(paint(x + Math.sign(a - x) * j, z + Math.sign(b - z) * j, w ? 2 : 0.14, d ? 2 : 0.14, 'white', 0.026));
  });
  for (const x of [-94, -54, -35, -18, 0, 18, 36, 54, 94]) for (const z of [-148, -104, -83, -62, -19]) {
    if (((x === 0 || x === -94) && z === -19) || (x === 94 && z < -60) || (x <= -35 && x > -94 && z === -62) || (x >= 36 && z === -83)) continue;
    const a = x + r() * 2, b = z + r() * 3, floors = r() < 0.46 ? 2 : 1;
    house(p, a, b, floors, colors[Math.floor(r() * colors.length)]);
    if (r() < 0.8) p.push(cyl(a - 3, b - 2, 1, 1.5, 'dark', floors * 3.3 + 0.25));
    if (r() < 0.7) p.push(tree(a + 7, b - 3, 5 + r() * 3));
  }
  const [rx, ry, rz] = VILLAGE.roof, [tx, , tz] = VILLAGE.tower;
  p.push(block(rx, rz, 24, ry, 12, 'plaster'), block(rx, rz + 6.3, 24, 0.3, 1, 'blue', 3.3));
  for (let i = -5; i <= 5; i++) for (const y of [1, 4.5]) p.push(block(rx + i * 2, rz + 6, 1.4, 1.6, 0.12, 'glass', y));
  for (const [x, , z] of [VILLAGE.clinic, VILLAGE.post]) {
    house(p, x, z - 13, 1, 'white');
    p.push(block(x, z - 8.4, 2.4, 2.4, 0.2, 'blue', 2.6), block(x, z - 8.2, 1.8, 0.5, 0.2, 'white', 3.55), block(x, z - 8.2, 0.5, 1.8, 0.18, 'white', 2.9));
  }
  // Stepped pond and shrine
  p.push(paint(96, -57, 30, 24, 'lake'));
  for (let i = 0; i < 4; i++) p.push(block(96, -45 + i, 28, 0.25 * (i + 1), 1, 'stone'));
  for (const x of [80, 112]) for (let i = 0; i < 5; i++) p.push(tree(x, -47 - i * 6, 10));
  p.push(block(45, -83, 16, 1, 14, 'stone'), block(45, -85, 8, 6, 8, 'plaster', 1), block(45, -81, 3, 4, 0.2, 'dark', 1),
    block(45, -83, 12, 0.6, 13, 'orange', 7), cyl(45, -85, 0.09, 4, 'gold', 16), block(46, -85, 2, 1.2, 0.07, 'orange', 18.8));
  for (const x of [40, 50]) p.push(cyl(x, -78, 0.5, 6, 'white', 1));
  for (let i = 0; i < 9; i++) p.push(block(45, -85, 8 - i * 0.8, 1, 8 - i * 0.8, i % 2 ? 'gold' : 'plaster', 7.6 + i));
  const h = VILLAGE.towerH - 7;
  for (const s of [-1, 1]) for (const t of [-1, 1]) p.push(block(tx + s * 3, tz + t * 3, 0.8, h, 0.8, 'concrete'));
  for (let y = 6; y < h; y += 6) for (const s of [-1, 1]) p.push(block(tx, tz + s * 3, 6, 0.45, 0.6, 'concrete', y), block(tx + s * 3, tz, 0.6, 0.45, 6, 'concrete', y));
  p.push(cyl(tx, tz, 6, 7, 'plaster', h), cyl(tx, tz, 6.2, 1, 'blue', h), cyl(tx, tz, 6.2, 0.7, 'blue', h + 6.3));
  grove(p, -70, 135);
  const map = base('village', 'Village', 'Lanes, rooftops and two health centres. Deliver what people need.', 'dust', p);
  map.heightAt = (x, z) => Math.abs(x - rx) <= 12 && Math.abs(z - rz) <= 6 ? ry : 0;
  return map;
}

export function energy(): MapDef {
  const { turbine: [x, , z], hubY: y, rotorZ, blade, pylons, pylonH, insX, insY, solar, solarPitch } = ENERGY;
  const p: Prop[] = [cyl(x, z, 4, 0.6, 'concrete'), cyl(x, z, 1.6, y, 'white'), cyl(x, z, 1.64, 3, 'mint', 0.6),
    box([x, y, z - 1], [3.8, 3.6, 9], 'white'), box([x, y, rotorZ], [2.8, 2.8, 2.5], 'concrete'),
    box([x, y, rotorZ + 1.3], [1.7, 1.7, 0.4], 'white')];
  for (const a of [0, 2 * Math.PI / 3, -2 * Math.PI / 3]) {
    const point = (t: number): V3 => [x + t * Math.sin(a), y + t * Math.cos(a), rotorZ];
    p.push(beam(point(0), point(6), 1.9, 'white', 0.7), beam(point(6), point(blade - 2), 1.2, 'white', 0.5),
      beam(point(blade - 2), point(blade), 0.7, 'orange', 0.4));
  }
  pylons.forEach(([a, b], i) => {
    for (let j = 0; j < 6; j++) {
      const corner = (s: number, t: number, k: number): V3 => [a + s * (3 - k * 0.44), k * pylonH / 6, b + t * (3 - k * 0.44)];
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const foot = corner(s, t, j);
        p.push(beam(foot, corner(s, t, j + 1), 0.22, 'metal'), beam(foot, corner(-s, t, j + 1), 0.11, 'glass'),
          beam(foot, corner(s, -t, j + 1), 0.11, 'glass'));
      }
    }
    for (const s of [-1, 1]) {
      const u = a + s * insX;
      p.push(beam([a, pylonH, b], [u, insY + 1.3, b], 0.24, 'metal'), beam([a, insY + 1.3, b], [u, insY + 1.3, b], 0.32, 'metal'),
        cyl(u, b, 0.12, 2.4, 'dark', insY - 1.1));
      for (let k = -4; k <= 4; k++) p.push(cyl(u, b, 0.34, 0.13, 'mint', insY + k * 0.23 - 0.065));
      if (!i) continue;
      const wire = (t: number): V3 => [u, insY - 1.1 - 12 * t * (1 - t), b + (pylons[i - 1][1] - b) * t];
      for (let k = 0; k < 10; k++) p.push(beam(wire(k / 10), wire((k + 1) / 10), 0.08, 'dark'));
    }
  });
  for (let b = solar.z0 + solarPitch / 2; b < solar.z1; b += solarPitch) for (let a = solar.x0 + 3; a < solar.x1; a += 6) {
    p.push(beam([a, 2, b - 1.8], [a, 0.8, b + 1.8], 0.13, 'solar', 5.9));
    for (const s of [-1, 1]) p.push(block(a + s * 2, b, 0.16, 1.4, 0.16, 'metal'));
  }
  p.push(paint(20, -48, 5, 112, 'road'), paint(-16, -100, 67, 5, 'road'), block(38, -97, 12, 4, 7, 'containerB'), block(38, -97, 13, 0.25, 8, 'white', 4));
  for (let i = 0; i < 5; i++) p.push(block(32 + 3 * i, -90, 1.8, 2, 1.4, 'metal'));
  grove(p, -69, 130);
  return base('energy', 'Power station', 'A wind turbine, a power line and a solar farm to inspect.', 'grass', p);
}

export function warehouse(): MapDef {
  const { room, ceiling, racks, rackW, rackH, rackZ0, rackZ1 } = WAREHOUSE;
  const cz = (room.z0 + room.z1) / 2, w = room.x1 - room.x0, d = room.z1 - room.z0, r = seeded(15);
  const p: Prop[] = [block(0, room.z1 + 0.2, w, ceiling, 0.4, 'plaster'), block(0, cz, w + 1, 0.4, d + 1, 'ceiling', ceiling),
    block(0, room.z0 - 0.2, w, 3, 0.4, 'metal', 6), block(0, room.z0 - 3, 14, 0.25, 6, 'blue', 6)];
  for (const s of [-1, 1]) {
    p.push(block(s * 20.2, cz, 0.4, ceiling, d, 'plaster'), block(s * 12.5, room.z0 - 0.2, 15, 6, 0.4, 'plaster'),
      block(s * 5.2, room.z0, 0.4, 6, 0.2, 'gold'), block(s * 20.05, cz, 0.1, 1.5, d, 'blue'));
    for (let z = -47; z < 10; z += 6) p.push(block(s * 20.06, z, 0.12, 1.6, 4.8, 'led', 6.5));
    for (let i = 0; i < 6; i++) p.push(block(s * (9 + i % 3 * 3), -59 - Math.floor(i / 3) * 4, 2.5, 2.6, 3.5, i % 2 ? 'containerB' : 'containerA'));
  }
  for (const x of [-16, -8, 0, 8, 16]) {
    for (let z = -46; z < 9; z += 7) p.push(block(x, z, 0.48, 0.06, 5, 'led', ceiling));
    for (const s of [-1, 1]) p.push(paint(x + s * 2.6, -27, 0.15, 32, 'gold'));
  }
  for (const x of racks) {
    for (let z = rackZ0 + 0.08; z <= rackZ1; z += (rackZ1 - rackZ0 - 0.16) / 6) for (const s of [-1, 1]) {
      p.push(block(x + s * (rackW / 2 - 0.08), z, 0.16, rackH, 0.16, 'blue'));
    }
    for (let i = 0; i < 4; i++) {
      const y = i * 1.5;
      p.push(block(x, (rackZ0 + rackZ1) / 2, rackW, 0.17, rackZ1 - rackZ0, 'orange', y));
      for (let z = rackZ0 + 0.625; z < rackZ1; z += 1.25) {
        if (r() < 0.25) continue;
        p.push(block(x, z, 1 + r() * 0.25, 0.45 + r() * 0.8, 0.8 + r() * 0.2, r() < 0.85 ? 'carton' : 'containerB', y + 0.17));
      }
    }
  }
  grove(p, -25, 78);
  return { drone: 'whoop', ...base('warehouse', 'Warehouse', 'Indoors, between tall racks. Best with the tiny whoop.', 'asphalt', p, 300) };
}

export function quake(): MapDef {
  const p: Prop[] = [], r = seeded(190);
  for (const [x, z] of [[-48, -25], [-18, -35], [17, -31], [47, -46], [-51, -68], [-9, -62], [12, -72], [45, -81], [-35, -94], [9, -100], [-22, -119], [30, -122], [60, -128]]) {
    const h = 5 + r() * 6, lean = 2 + r() * 3;
    if (x === -18 || x === 45 || x === 9 || x === -51) {
      // The outer wall is still standing, with gaps where the windows were.
      for (const a of [-6, 0, 6]) p.push(block(x + a, z, 0.7, 10, 0.7, 'concrete'));
      for (const y of [0, 3.4, 6.8]) {
        p.push(block(x, z, 12, 1.2, 0.4, 'brick', y), block(x, z - 2, 12, 0.35, 5, 'concrete', y + 3));
        for (const a of [-5, 1]) p.push(block(x + a, z, 2, 2, 0.4, 'plaster', y + 1));
      }
      p.push(beam([x - 6, 0, z + 4], [x + 6, 3, z + 4], 0.42, 'concrete', 5));
    } else if (x === 17 || x === -35 || x === 30 || x === 60) {
      for (let i = 0; i < 4; i++) {
        const a = r() * 5 - 2;
        p.push(beam([x + a, i * 0.55, z - 6], [x + a, i * 1.4 + 0.4, z + 5], 0.5, 'concrete', 11),
          block(x - 4, z + 4, 0.5, 1, 1, 'brick', i * 1.25));
      }
    } else {
      p.push(beam([x - 6, 0, z], [x - 6 + lean, h, z], 1, 'brick', 10),
        beam([x - 6 + lean, h, z], [x + 7, 1, z], 0.6, 'concrete', 10),
        beam([x - 5, 0.4, z + 1], [x + 7, 1.8, z + 1], 0.45, 'plaster', 10),
        block(x - 6, z - 4, 0.6, h + 1, 0.6, 'concrete'), block(x - 6, z + 4, 0.6, h * 0.6, 0.6, 'concrete'));
      for (let i = 0; i < 4; i++) p.push(cyl(x - 6.2 + i * 0.13, z - 4, 0.035, 0.4 + r(), 'roof', h + 1));
    }
    for (let i = 0; i < 62; i++) {
      const a = r() * 6.28, s = 0.3 + r() * 1.8;
      p.push(box([x + Math.sin(a) * (5 + r() * 4), s * 0.24, z + Math.cos(a) * (5 + r() * 3)], [s * 1.5, s * 0.55, s], r() < 0.5 ? 'brick' : 'stone', a * 57));
    }
  }
  for (const x of [-64, 65]) p.push(paint(x, -74, 5, 146, 'road'));
  for (const z of [-19, -111]) p.push(paint(0, z, 124, 4, 'road'));
  for (const x of [-28, -17, 17, 28]) {
    for (const s of [-1, 1]) {
      p.push(block(x + s * 3.5, -10, 0.15, 2.5, 9, 'white'), beam([x, 4.2, -10], [x + s * 4, 2.5, -10], 0.16, 'blue', 10),
        block(x + s * 2.5, -5.5, 2, 2.5, 0.2, 'white'));
    }
    p.push(block(x, -14.5, 7, 2.5, 0.16, 'white'), block(x, -10, 0.15, 0.2, 10, 'led', 4.2));
  }
  for (const x of [-79, 79]) for (let z = -135; z < 0; z += 22) house(p, x, z, r() < 0.5 ? 1 : 2, 'brick');
  for (const s of [-1, 1]) p.push(paint(QUAKE.drop[0] + s * 3, QUAKE.drop[2], 0.22, 6, 'white'), paint(QUAKE.drop[0], QUAKE.drop[2] + s * 3, 6, 0.22, 'white'));
  grove(p, -68, 112);
  return base('quake', 'Earthquake zone', 'Fallen buildings and people waiting. Find them and bring help.', 'dust', p);
}

export function arena(): MapDef {
  const p: Prop[] = [], lights: Material[] = ['pinkLight', 'amberLight', 'blueLight', 'led'];
  const z = ARENA.clear.z0 - 21;
  const rim = (i: number, depth: number, radius = 17): V3 => [radius * Math.sin(i * Math.PI / 12), 21 + radius * Math.cos(i * Math.PI / 12), z + depth];
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) p.push(beam([t * 10, 0, z + s * 4], [0, 21, z + s * 3], 1, 'white'));
    for (let i = 0; i < 24; i++) {
      const m = lights[i % 4];
      p.push(beam(rim(i, s * 2), rim(i + 1, s * 2), 0.44, m), beam(rim(i, s * 2), [0, 21, z + s * 2], 0.18, i % 2 ? 'white' : m),
        beam(rim(i, s * 2, 14), rim(i + 1, s * 2, 14), 0.16, 'amberLight'));
      if (s < 0 || i % 2) continue;
      const [x, y] = rim(i, 0);
      p.push(block(x, z, 3.2, 0.22, 4.6, 'gold', y), block(x, z, 2.8, 1, 3.4, i % 4 ? 'rose' : 'blue', y - 2.5),
        block(x, z, 2.9, 0.18, 3.5, m, y - 1.5));
      for (const t of [-1, 1]) p.push(block(x + t * 1.2, z, 0.15, 1.5, 0.15, 'white', y - 1.5));
    }
  }
  p.push(box([0, 21, z], [3, 3, 7], 'amberLight'));
  for (const s of [-1, 1]) {
    const x = 43 * s;
    for (let i = 0; i < 10; i++) {
      const b = -77 + i * 9, m = lights[i % 4];
      p.push(block(x, b, 5, 1.2, 6, i % 2 ? 'blue' : 'rose'), block(x, b, 5.5, 0.15, 6.5, 'gold', 1.2),
        block(x - s * 3, b, 0.15, 0.27, 7, m, 3.4));
      for (const t of [-1, 1]) for (const u of [-1, 1]) p.push(block(x + t * 2.3, b + u * 2.8, 0.14, 3.6, 0.14, 'wood'));
      for (let j = -3; j <= 3; j++) p.push(beam([x - 3, 3.7, b + j], [x + 3, 4.7, b + j], 0.2, j % 2 ? 'white' : i % 2 ? 'orange' : 'blue', 1));
      p.push(cyl(x - s * 5, b, 0.12, 9, 'dark'));
      if (i === 9) continue;
      const cord = (j: number): V3 => [x - s * 5, 9 - 0.07 * j * (9 - j), b + j];
      for (let j = 0; j < 9; j++) p.push(beam(cord(j), cord(j + 1), 0.06, 'dark'), box(cord(j), [0.32, 0.5, 0.32], lights[j % 4]));
    }
    for (const b of [-70, -77]) {
      const a = s * 24;
      p.push(block(a, b, 0.8, 9, 0.8, 'blueLight'), block(a + s * 10, b, 0.8, 9, 0.8, 'pinkLight'));
      const arch = (i: number): V3 => [a + s * (5 - 5 * Math.cos(i * Math.PI / 12)), 9 + 5 * Math.sin(i * Math.PI / 12), b];
      for (let i = 0; i < 12; i++) p.push(beam(arch(i), arch(i + 1), 0.86, lights[i % 4]));
    }
  }
  grove(p, -38, 74);
  return base('arena', 'Fairground', 'Lights, arches and open air for games.', 'grass', p);
}
