import { flood } from './flood';
import { rooftops } from './rooftops';
import { harbour } from './harbour';
import { railway } from './railway';
import { fort } from './fort';
import { taj } from './taj';
import { stadium } from './stadium';
import { house } from './house';
import { block, box } from './build';
import { CHARGERS, HOME_R } from './chargers';
import { headingVec, seeded, type Gate, type MapDef, type Prop } from './world';
import { arena, energy, farm, quake, village, warehouse } from './worksites';

/* ------------------------------------------------------------------ training field */
function field(): MapDef {
  const r = seeded(7);
  const props: Prop[] = [];
  // School building behind the pilot
  props.push(block(0, 62, 70, 9, 12, 'plaster'), block(0, 55.4, 70, 0.4, 2.4, 'concrete', 3.6), block(0, 62, 72, 0.6, 14, 'roof', 9));
  for (let i = -16; i <= 16; i++) props.push(block(i * 2.1, 55.95, 1.2, 1.5, 0.2, 'glass', 1.2), block(i * 2.1, 55.95, 1.2, 1.5, 0.2, 'glass', 5.2));
  for (let i = -8; i <= 8; i++) props.push(block(i * 4.3, 54.5, 0.35, 3.6, 0.35, 'white'));
  // Water tank on legs
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) props.push(block(52 + a * 2, 40 + b * 2, 0.5, 11, 0.5, 'concrete'));
  props.push({ t: 'cyl', p: [52, 11, 40], r: 4, h: 4, m: 'concrete' });
  // Equipment shed, goal posts, cricket sight screens
  props.push(block(-48, 36, 12, 5, 9, 'containerB'), block(-48, 36, 13, 0.3, 10, 'metal', 5));
  for (const z of [-66, 20]) for (const s of [-1, 1]) props.push(block(52 + s * 3.6, z, 0.12, 2.4, 0.12, 'white'));
  for (const z of [-66, 20]) props.push(block(52, z, 7.3, 0.12, 0.12, 'white', 2.4));
  props.push(block(0, -92, 10, 5, 0.3, 'white'), block(-22, -93, 7, 4, 0.3, 'white'));
  // Boundary wall and trees
  for (const [x, z, w, d] of [[0, -112, 180, 0.4], [0, 78, 180, 0.4], [-90, -17, 0.4, 190], [90, -17, 0.4, 190]]) props.push(block(x, z, w, 2, d, 'brick'));
  for (let i = 0; i < 120; i++) {
    const side = i % 4, u = r() * 180 - 90, o = 3 + r() * 9;
    const x = side === 0 ? u : side === 1 ? u : side === 2 ? -86 + o : 86 - o;
    const z = side === 0 ? -108 + o : side === 1 ? 94 + r() * 14 : u - 17;
    if (z > 48 && z < 80 && Math.abs(x) < 45) continue;
    props.push({ t: 'tree', p: [x, 0, z], h: 6 + r() * 7, kind: 'broad' });
  }
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2, d = 125 + r() * 130;
    props.push({ t: 'tree', p: [Math.cos(a) * d, 0, -17 + Math.sin(a) * d], h: 6 + r() * 9, kind: 'broad' });
  }
  return {
    id: 'field', name: 'School ground', size: 700, ground: 'grass', props,
    blurb: 'Open grass, trees at the edge, nothing in the way. Start here.',
    start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 1.7, 7], heightAt: () => 0,
  };
}

/* ------------------------------------------------------------------ race track */
const g = (x: number, y: number, z: number, heading: number, w = 3.2, h = 3): Gate => ({ at: [x, y, z], heading, w, h });
export const RACE_CIRCUIT: Gate[] = [
  g(0, 1.6, -14, 0), g(4, 2, -38, 15), g(18, 3, -58, 60), g(40, 4.5, -62, 100), g(58, 2, -46, 160),
  g(56, 1.6, -22, 190), g(44, 3.5, -2, 220), g(26, 1.6, 12, 260), g(8, 1.6, 14, 285), g(-4, 1.6, 4, 340),
];
function race(): MapDef {
  const r = seeded(21);
  const props: Prop[] = [];
  // Stands, pit wall, floodlights
  for (let i = 0; i < 6; i++) props.push(block(28, 34 + i * 1.6, 70, 1 + i, 1.6, i % 2 ? 'concrete' : 'white'));
  props.push(block(-22, -20, 0.3, 1.2, 60, 'orange'));
  for (const [x, z] of [[-20, 26], [-20, -66], [78, 26], [78, -76], [28, -84]]) {
    props.push(block(x, z, 0.5, 16, 0.5, 'metal'), block(x, z, 4, 1.6, 0.4, 'led', 16));
  }
  for (const [x, z, m] of [[-36, -10, 'containerA'], [-36, -18, 'containerB'], [-36, -48, 'containerA'], [30, -28, 'containerB'], [30, -31, 'containerA']] as const)
    props.push(block(x, z, 6, 2.6, 2.4, m));
  props.push(block(30, -29.5, 6, 2.6, 2.4, 'containerA', 2.6));
  // Low markers show the racing line on the ground
  RACE_CIRCUIT.forEach((a, i) => {
    const b = RACE_CIRCUIT[(i + 1) % RACE_CIRCUIT.length];
    const va = headingVec(a.heading), vb = headingVec(b.heading);
    const L = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]);
    for (let k = 1; k < 7; k++) {
      const t = k / 7, h1 = 2 * t ** 3 - 3 * t ** 2 + 1, h2 = t ** 3 - 2 * t ** 2 + t, h3 = 1 - h1, h4 = t ** 3 - t ** 2;
      const x = h1 * a.at[0] + h2 * va.x * L + h3 * b.at[0] + h4 * vb.x * L;
      const z = h1 * a.at[2] + h2 * va.z * L + h3 * b.at[2] + h4 * vb.z * L;
      props.push({ t: 'cyl', p: [x, 0, z], r: 0.22, h: 0.12, m: 'orange', ghost: true });
    }
  });
  for (let i = 0; i < 200; i++) {
    const a = r() * Math.PI * 2, d = 100 + r() * 150;
    props.push({ t: 'tree', p: [20 + Math.cos(a) * d, 0, -25 + Math.sin(a) * d], h: 7 + r() * 8, kind: 'broad' });
  }
  return {
    id: 'race', name: 'Race track', size: 700, ground: 'asphalt', props, circuit: RACE_CIRCUIT,
    blurb: 'Ten gates and a lap timer. Your best lap is saved.',
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-8, 1.7, 2], heightAt: () => 0,
  };
}

/* ------------------------------------------------------------------ abandoned building */
export const BANDO = { z: -40, w: 30, d: 18, floor: 4.5 };
function bando(): MapDef {
  const r = seeded(33);
  const props: Prop[] = [];
  const { z: cz, w, d, floor } = BANDO;
  for (let f = 0; f < 4; f++) {
    const y = f * floor;
    if (f > 0) {
      // Slab with a 6 x 6 m shaft in the middle, open to the sky
      const t = 0.35, side = (w - 6) / 2, end = (d - 6) / 2;
      props.push(
        box([-(3 + side / 2), y - t / 2, cz], [side, t, d], 'concrete'), box([3 + side / 2, y - t / 2, cz], [side, t, d], 'concrete'),
        box([0, y - t / 2, cz - 3 - end / 2], [6, t, end], 'concrete'), box([0, y - t / 2, cz + 3 + end / 2], [6, t, end], 'concrete'),
      );
    }
    if (f === 3) break;
    for (let i = -2.5; i <= 2.5; i++) for (const k of [-1, 0, 1]) {
      if (k === 0 && Math.abs(i) < 1) continue;
      props.push(block(i * 5.8, cz + k * (d / 2 - 0.4), 0.55, floor - 0.35, 0.55, 'concrete', y));
    }
    // Low parapets leave wide window openings. The centre bay (x = -2.9..2.9) stays open on every floor.
    for (const k of [-1, 1]) for (const i of [-2, -1, 1, 2]) {
      const tall = r() < 0.3;
      props.push(block(i * 5.8, cz + k * (d / 2 - 0.3), 5.3, tall ? floor - 0.35 : 0.9, 0.22, r() < 0.5 ? 'brick' : 'plaster', y));
    }
    for (const s of [-1, 1]) props.push(block(s * (w / 2 - 0.2), cz - 4.5, 0.22, floor - 0.35, 8, 'brick', y));
  }
  // Rooftop stair hut, chimney, yard clutter
  props.push(block(-10, cz + 4, 4, 3, 4, 'plaster', 3 * floor));
  props.push({ t: 'cyl', p: [34, 0, -58], r: 1.7, h: 30, m: 'brick' }, { t: 'cyl', p: [40, 0, -24], r: 3, h: 9, m: 'metal' });
  for (const [x, z, m, yaw] of [[-26, -18, 'containerA', 20], [-30, -26, 'containerB', 80], [24, -14, 'containerA', -30]] as const)
    props.push(box([x, 1.3, z], [6, 2.6, 2.4], m, yaw));
  for (let i = 0; i < 60; i++) {
    const x = r() * 90 - 45, z = r() * 90 - 80, s = 0.3 + r() * 0.9;
    if (Math.abs(x) < 6 || (Math.abs(x) < 17 && Math.abs(z - cz) < 11)) continue;
    props.push(box([x, s * 0.3, z], [s * 1.6, s * 0.7, s], 'concrete', r() * 180));
  }
  for (let i = 0; i < 190; i++) {
    const a = r() * Math.PI * 2, dd = 62 + r() * 150;
    props.push({ t: 'tree', p: [Math.cos(a) * dd, 0, -35 + Math.sin(a) * dd], h: 6 + r() * 9, kind: 'broad' });
  }
  return {
    id: 'bando', name: 'Unfinished building', size: 600, ground: 'dust', props,
    blurb: 'Three open floors, window gaps and a shaft you can dive.',
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-4, 1.7, 5], heightAt: () => 0,
  };
}

/* ------------------------------------------------------------------ mountain valley */
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, z: number) => {
  const xi = Math.floor(x), zi = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const riverX = (z: number) => 26 + 34 * Math.sin(z / 95) + 12 * Math.sin(z / 41);
/** The same line for the graphics card. */
export const RIVER_GLSL = '26. + 34. * sin(seaAt.y / 95.) + 12. * sin(seaAt.y / 41.)';
export const RIVER_Y = -7;
function valleyHeight(x: number, z: number) {
  const d = Math.abs(x - riverX(z));
  const wall = Math.max(0, d - 42);
  let h = Math.min(d, 42) * 0.2 - 8.6 + 120 * (1 - Math.exp(-wall / 130)) ;
  h += (noise(x / 38, z / 38) - 0.5) * Math.min(26, 2 + wall * 0.28) + (noise(x / 11, z / 11) - 0.5) * Math.min(5, 0.4 + wall * 0.05);
  // A level shelf to take off from
  const flat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 12) / 16));
  return h * flat;
}
/** The terrain as a triangle grid. Physics and graphics use the same triangles, so the drone lands on what you see. */
export const TERRAIN = { cell: 3, n: 300, x0: -450, z0: -550 };
function terrainGrid() {
  const { cell, n, x0, z0 } = TERRAIN, w = n + 1, h = new Float32Array(w * w);
  for (let k = 0; k < w; k++) for (let i = 0; i < w; i++) h[k * w + i] = Math.max(RIVER_Y - 0.6, valleyHeight(x0 + i * cell, z0 + k * cell));
  return (x: number, z: number) => {
    const gx = Math.min(n - 1e-3, Math.max(0, (x - x0) / cell)), gz = Math.min(n - 1e-3, Math.max(0, (z - z0) / cell));
    const i = Math.floor(gx), k = Math.floor(gz), u = gx - i, v = gz - k;
    const a = h[k * w + i], d = h[k * w + i + 1], b = h[(k + 1) * w + i], c = h[(k + 1) * w + i + 1];
    return u + v < 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c);
  };
}
function valley(): MapDef {
  const r = seeded(51);
  const ground = terrainGrid(), valleyHeight = ground;
  const props: Prop[] = [];
  for (let i = 0; i < 1500; i++) {
    const x = r() * 640 - 320, z = r() * 640 - 420, y = valleyHeight(x, z);
    const d = Math.abs(x - riverX(z));
    if (Math.hypot(x, z) < 26 || d < 14 || y > 92 || (d < 40 && r() < 0.6)) continue;
    props.push({ t: 'tree', p: [x, y - 0.3, z], h: 8 + r() * 12, kind: 'pine' });
  }
  // Rope-bridge deck over the river, and a small stone temple on the far bank
  const bz = -70, bx = riverX(bz);
  props.push(box([bx, 4, bz], [44, 0.25, 1.6], 'wood'));
  for (const s of [-1, 1]) for (const k of [-0.8, 0.8]) props.push(box([bx + s * 21, 2, bz + k], [0.4, 9, 0.4], 'wood'));
  for (const k of [-0.8, 0.8]) props.push(box([bx, 5, bz + k], [44, 0.06, 0.06], 'wood'));
  const tx = riverX(-150) + 34, ty = valleyHeight(tx, -150);
  props.push(block(tx, -150, 10, 1.4, 10, 'stone', ty - 0.6), block(tx, -150, 6, 5, 6, 'stone', ty), block(tx, -150, 7.4, 0.5, 7.4, 'orange', ty + 5));
  [5, 3.8, 2.6, 1.5].forEach((s, i) => props.push(block(tx, -150, s, 1.7, s, 'stone', ty + 5.5 + i * 1.7)));
  // Boulders on the banks
  for (let i = 0; i < 120; i++) {
    const z = r() * 560 - 400, x = riverX(z) + (r() < 0.5 ? -1 : 1) * (7 + r() * 9), s = 0.5 + r() * 2;
    if (Math.hypot(x, z) < 16) continue;
    props.push({ t: 'box', p: [x, valleyHeight(x, z) + s * 0.2, z], s: [s * 1.5, s, s * 1.2], m: 'stone', yaw: r() * 180, round: true });
  }
  return {
    id: 'valley', name: 'Mountain valley', size: 900, ground: 'mountain', props,
    blurb: 'Follow the river, slip under the bridge, surf the ridges.',
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-3, 1.7, 5],
    // Water is solid to the simulator: you do not want to land there.
    heightAt: (x, z) => Math.max(RIVER_Y, ground(x, z)),
  };
}

const makers = { field, race, bando, valley, farm, village, energy, warehouse, house, quake, arena, stadium, fort, railway, harbour, rooftops, flood, taj };
export type MapId = keyof typeof makers;
export const MAP_IDS = Object.keys(makers) as MapId[];
const cache = new Map<MapId, MapDef>();
export function getMap(id: MapId): MapDef {
  let m = cache.get(id);
  if (!m) {
    cache.set(id, (m = makers[id]()));
    const ground = m.heightAt;
    m.chargers = [{ at: m.start.at, r: HOME_R }, ...(CHARGERS[id] ?? []).map((c) => ({ ...c, at: [c.at[0], ground(c.at[0], c.at[2]), c.at[2]] as [number, number, number] }))];
  }
  return m;
}
