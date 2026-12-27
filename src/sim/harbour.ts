import { beam, block, box } from './build';
import { HARBOUR, stackTop } from './sites';
import { rad, seeded, type Gate, type MapDef, type Material, type Prop, type V3 } from './world';

const { quay, sea, pier, ship, box: size } = HARBOUR;
const onPier = (x: number, z: number) => Math.abs(x - pier.x) <= pier.half && z >= pier.end;
// Water is solid to the simulator, as in the valley. The pier and the quay are ground.
const heightAt = (x: number, z: number) => (z >= quay || onPier(x, z) ? 0 : sea);
const COLORS: Material[] = ['containerA', 'containerB', 'containerC', 'containerD', 'containerA', 'containerC'];

const cyl = (x: number, z: number, r: number, h: number, m: Material, y = 0): Prop => ({ t: 'cyl', p: [x, y, z], r, h, m });
/** Turn parts built round (0,0) and put them in place. */
const place = (list: Prop[], x: number, z: number, deg = 0): Prop[] => list.map((p) => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)), at: V3 = [x + p.p[0] * c - p.p[2] * s, p.p[1], z + p.p[0] * s + p.p[2] * c];
  return p.t === 'box' ? { ...p, p: at, yaw: (p.yaw ?? 0) + deg } : { ...p, p: at };
});

/** One container, long side along z, or along x with `flat`. The rods show which end has the doors. */
function container(p: Prop[], x: number, y: number, z: number, m: Material, flat = false) {
  const { w, h, l } = size, add = (a: number, b: number, sa: number, sh: number, sb: number, c: Material, up: number) =>
    p.push(flat ? block(x + b, z + a, sb, sh, sa, c, y + up) : block(x + a, z + b, sa, sh, sb, c, y + up));
  add(0, 0, w, h - 0.04, l, m, 0);
  for (const s of [-1, 1]) add(s * 0.45, l / 2, 0.07, h - 0.3, 0.08, 'metal', 0.12);
  add(0, -l / 2, w - 0.3, 0.12, 0.06, 'metal', h - 0.4);
}

/** A quay crane. The legs stand on the quay, and the boom reaches out over the ship. */
function crane(p: Prop[], c: number, m: Material, carries: boolean) {
  const top = HARBOUR.boom, t = HARBOUR.trolley, hook = HARBOUR.hook, tip = -50, back = 4, mid = (tip + back) / 2, long = back - tip;
  for (const s of [-1, 1]) {
    const x = c + s * 7;
    for (const z of [-11, -22]) {
      p.push(block(x, z, 1.1, 23.2, 1.1, m, 0.9), block(x, z, 3.4, 0.9, 1, 'dark'), block(x, z, 1.2, 1.4, 1.2, 'white', 3));
      p.push(beam([x, top + 0.6, z], [c + s * 1.3, 36, -19], 0.45, m));
    }
    p.push(block(x, -16.5, 0.9, 1.1, 10, m, 10.6), beam([x, 11.4, -11], [x, 24, -22], 0.4, m, 0.4));
    // Two girders make the boom, with a walkway and a rail outside each one.
    const g = c + s * 1.6, rail = c + s * 2.55;
    p.push(block(g, mid, 0.7, 1.4, long, m, top), block(c + s * 2.3, mid, 0.7, 0.08, long, 'metal', top + 1.3), block(rail, mid, 0.06, 0.06, long, 'white', top + 2.3));
    for (let z = back; z >= tip; z -= 6) p.push(block(rail, z, 0.06, 1, 0.06, 'white', top + 1.35));
    for (const [y, z] of [[top + 1.4, 2], [top + 1.4, -33], [top + 1.4, -47]]) p.push(beam([c + s * 1.3, 36, -19], [g, y, z], 0.16, 'dark'));
    for (const z of [-6, -28, -39, -48]) p.push(block(g, z, 0.6, 0.14, 1, 'led', top - 0.14));
    p.push(block(c + s * 4, -11, 1, 0.16, 0.5, 'led', 10.44), block(c + s * 4, -22, 1, 0.16, 0.5, 'led', 10.44));
    for (const z of [-0.55, 0.55]) p.push(block(c + s * 0.9, t + z, 0.07, top - 0.5 - hook, 0.07, 'dark', hook));
  }
  for (const z of [-11, -22]) p.push(block(c, z, 13, 1.1, 0.9, m, 10.6), block(c, z, 15.1, 1.1, 1, m, 24));
  for (let z = back - 0.3; z >= tip; z -= 4.8) p.push(block(c, z, 2.6, 0.4, 0.3, m, top + 0.1));
  // Ladder on one leg, machine house, driver's cab, trolley and hook.
  for (let y = 1.5; y < 24; y += 0.9) p.push(block(c + 7.65, -11, 0.08, 0.07, 0.6, 'white', y));
  p.push(block(c, -4, 4.6, 3, 6.4, 'white', top + 1.45), block(c, -4, 5, 0.25, 6.8, m, top + 4.45), block(c, -0.76, 3, 1, 0.1, 'glass', top + 2.6));
  p.push(block(c, t + 4.4, 1.9, 2, 1.8, 'glass', top - 2.6), block(c, t + 4.4, 2.1, 0.25, 2, 'white', top - 0.6), block(c, t + 4.4, 2.1, 0.2, 2, 'white', top - 2.8));
  p.push(block(c, t, 3.6, 0.5, 2.4, 'dark', top - 0.5), block(c, t, 2.4, 0.6, 1.4, 'gold', hook), block(c, t, 6.1, 0.4, 2.3, 'gold', hook - 0.4));
  p.push(block(c, -19, 3.4, 0.9, 1.1, m, 35.6), block(c, -19, 0.5, 0.5, 0.5, 'pinkLight', 36.5), block(c, tip + 0.2, 4, 1.4, 0.4, m, top), block(c, tip + 0.2, 0.5, 0.5, 0.5, 'pinkLight', top + 1.4));
  if (carries) p.push(block(c, t, 6.1, 2.6, 2.44, 'containerD', hook - 3));
}

interface Hull { len: number; half: number; bow: number; deck: number; color: Material; low: Material; floor: Material }
/** A hull round (0,0), bow to the west. The sides of the bow are bent plates, with solid decks behind them. */
function hull({ len, half, bow, deck, color, low, floor }: Hull): Prop[] {
  const p: Prop[] = [], line = sea + 1.1, base = sea - 1.5, x1 = len / 2, x0 = -len / 2 + bow, tip = -len / 2, mid = (x0 + x1) / 2, main = x1 - x0;
  p.push(block(mid, 0, main, line - base, 2 * half, low, base), block(mid, 0, main, deck - line - 0.12, 2 * half, color, line), block(mid, 0, main - 0.1, 0.12, 2 * half - 0.1, floor, deck - 0.12));
  const bend: [number, number][] = [[x0, half], [x0 - bow * 0.45, half * 0.82], [x0 - bow * 0.8, half * 0.42], [tip, 0]], rise = deck > 2 ? 1.5 : 0.7, lip = rise + (deck > 2 ? 1 : 0.5);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const [a, b] = [bend[i], bend[i + 1]], w = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.12, yaw = (Math.atan2(s * (b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
      const plate = (h: number, y: number, m: Material, t = 0.3) => p.push(box([(a[0] + b[0]) / 2, y + h / 2, (s * (a[1] + b[1])) / 2], [w, h, t], m, yaw));
      plate(line - base, base, low); plate(deck + lip - line, line, color); plate(0.14, deck + lip, 'white', 0.4);
    }
    // Rail along the open deck.
    if (deck > 2) {
      p.push(block(mid, s * (half - 0.15), main, 0.07, 0.07, 'white', deck + 1));
      for (let x = x0 + 0.2; x <= x1; x += 4) p.push(block(x, s * (half - 0.15), 0.07, 1, 0.07, 'white', deck));
    } else p.push(block(mid, s * (half - 0.12), main, 0.5, 0.2, color, deck));
  }
  // The deck of the bow, in slices that stay inside the plates.
  for (let i = 0; i < 6; i++) {
    const a = x0 - (bow * i) / 6, b = a - bow / 6, k = bend.findIndex((q, j) => j > 0 && q[0] <= b + 1e-6), [q, r] = [bend[k - 1], bend[k]], w = q[1] + ((r[1] - q[1]) * (b - q[0])) / (r[0] - q[0]);
    if (w > 0.2) p.push(block((a + b) / 2, 0, bow / 6, deck + rise - base, 2 * w, floor, base));
  }
  return p;
}

function containerShip(p: Prop[], r: () => number) {
  const { x0, x1, z, deck } = ship, len = x1 - x0, c = (x0 + x1) / 2, far = ship.far;
  p.push(...place(hull({ len, half: 7.5, bow: 14, deck, color: 'blue', low: 'containerA', floor: 'roof' }), c, z));
  // Open space between the second and the third bay, under the boom of the second crane.
  const bays: [number, number[]][] = [[12.8, [2, 3, 3, 2, 3]], [25.7, [3, 4, 3, 4, 3]], [46.3, [4, 3, 4, 2, 3]]];
  for (const [x, high] of bays) high.forEach((n, i) => { for (let k = 0; k < n; k++) container(p, x, deck + k * size.h, z - 5 + i * 2.5, COLORS[(r() * COLORS.length) | 0], true); });
  for (const x of [32.4, 39.6]) p.push(block(x, z, 0.3, 1, 14, 'gold', deck));
  // The house of the crew, with the bridge on top.
  p.push(block(59, z, 9, 11, 12.4, 'white', deck), block(58, z, 7, 2.8, 15, 'white', deck + 11), block(54.45, z, 0.15, 1.2, 14.4, 'glass', deck + 12.2), block(58, z, 8, 0.3, 15.6, 'orange', deck + 13.8));
  for (let f = 0; f < 4; f++) for (let i = -2; i <= 2; i++) p.push(block(54.45, z + i * 2.3, 0.12, 1, 1.2, 'glass', deck + 1.2 + f * 2.6), block(63.55, z + i * 2.3, 0.12, 1, 1.2, 'glass', deck + 1.2 + f * 2.6));
  for (const s of [-1, 1]) for (let f = 0; f < 4; f++) for (let i = -1; i <= 1; i++) p.push(block(59 + i * 2.6, z + s * 6.25, 1.2, 1, 0.12, 'glass', deck + 1.2 + f * 2.6));
  p.push(block(66, z, 3.4, 9, 4.4, 'blue', deck), block(66, z, 3.5, 1.6, 4.5, 'gold', deck + 6.4), cyl(66, z - 1, 0.5, 1.6, 'dark', deck + 9), cyl(66, z + 1, 0.5, 1.6, 'dark', deck + 9));
  p.push(block(58, z, 0.35, 6, 0.35, 'white', deck + 14), block(58, z, 0.25, 0.25, 4.2, 'metal', deck + 17.5), block(57.7, z, 0.3, 0.4, 3, 'white', deck + 18.6), block(58, z, 0.4, 0.4, 0.4, 'led', deck + 20));
  p.push(block(-5, z, 0.35, 4, 0.35, 'white', deck + 1.5), block(-5, z, 0.4, 0.4, 0.4, 'led', deck + 5.5), block(1.5, z - 2, 1.6, 1.1, 1.4, 'metal', deck + 1.5), block(1.5, z + 2, 1.6, 1.1, 1.4, 'metal', deck + 1.5));
  for (const s of [-1, 1]) p.push(block(68, z + s * 5, 5, 1.8, 1.7, 'orange', deck + 1.6), block(68, z + s * 5, 0.3, 1.6, 0.3, 'white', deck));
  // Marks on the side of the hull that faces the sea, where the inspection looks.
  const mark = (x: number, y: number, w: number, h: number, m: Material) => p.push({ ...block(x, far - 0.03, w, h, 0.06, m, y), ghost: true } as Prop);
  mark(18, -1.6, 1.7, 0.9, 'teak'); mark(18.6, -2.4, 0.5, 1.2, 'wood'); mark(17.5, -2.1, 0.3, 0.9, 'teak'); mark(17.4, -0.8, 0.8, 0.4, 'wood'); mark(18.9, -1.1, 0.5, 0.4, 'wood');
  mark(35, -0.65, 1.9, 0.14, 'white'); for (const s of [-1, 1]) mark(35 + s * 0.6, -1.15, 0.13, 1.1, 'white'); mark(35, -0.05, 1.3, 0.13, 'white'); mark(35, -1.25, 1.3, 0.13, 'white');
  for (let i = 0; i < 6; i++) mark(37.5, -1.7 + i * 0.6, i % 2 ? 0.35 : 0.7, 0.14, 'white');
  mark(51, -1.2, 2.6, 0.16, 'dark'); mark(51.6, -0.8, 1.8, 0.13, 'metal'); mark(50.6, -1.6, 1.5, 0.12, 'metal');
  p.push(block(x1 + 1.3, z, 2.2, 2.9, 0.5, 'containerA', sea - 1), block(x1 + 0.7, z, 1, 0.5, 0.9, 'dark', sea + 1.9));
}

/** A small cargo ship with its own masts and an open hold. */
function coaster(): Prop[] {
  const deck = 1.5, p = hull({ len: 32, half: 4, bow: 7, deck, color: 'containerB', low: 'containerA', floor: 'wood' });
  p.push(block(11.6, 0, 5.6, 5.2, 6.4, 'white', deck), block(10.6, 0, 4.4, 2.3, 7.4, 'white', deck + 5.2), block(8.35, 0, 0.14, 1, 6.8, 'glass', deck + 6), block(10.6, 0, 5, 0.25, 7.8, 'orange', deck + 7.5));
  for (const z of [-1.8, 0, 1.8]) for (const y of [1.2, 3.6]) p.push(block(8.75, z, 0.12, 0.9, 0.9, 'glass', deck + y));
  p.push(cyl(13, 0, 0.8, 3, 'gold', deck + 7.6), cyl(13, 0, 0.82, 0.5, 'dark', deck + 10.4));
  for (const s of [-1, 1]) p.push(block(0, s * 2.6, 13.4, 1, 0.3, 'gold', deck));
  for (const x of [-6.7, 6.7]) p.push(block(x, 0, 0.3, 1, 5.4, 'gold', deck));
  for (let i = 0; i < 8; i++) p.push(block(-5 + (i % 4) * 3.2, i < 4 ? -1.2 : 1.2, 2.4, 1 + (i % 3) * 0.35, 1.9, i % 3 ? 'wood' : 'carton', deck));
  for (const x of [-8, 7.4]) p.push(block(x, 0, 0.5, 9, 0.5, 'gold', deck), block(x, 0, 0.35, 0.35, 0.35, 'led', deck + 9), beam([x, deck + 2, 0], [x + (x < 0 ? 6 : -6), deck + 8, 0], 0.25, 'gold'), beam([x, deck + 8.9, 0], [x + (x < 0 ? 6 : -6), deck + 8, 0], 0.06, 'dark'));
  return p;
}

function fishingBoat(): Prop[] {
  const deck = -0.9, p = hull({ len: 13, half: 2.1, bow: 4, deck, color: 'mint', low: 'dark', floor: 'wood' });
  p.push(block(1.4, 0, 3, 2.3, 2.6, 'white', deck), block(-0.14, 0, 0.1, 0.8, 2.2, 'glass', deck + 1.2), block(1.4, 0, 3.6, 0.2, 3.2, 'orange', deck + 2.3), block(1.6, 0, 0.18, 4, 0.18, 'white', deck + 2.4), block(1.6, 0, 0.3, 0.3, 0.3, 'amberLight', deck + 6.4));
  for (const s of [-1, 1]) p.push(block(1.4, s * 1.33, 1.6, 0.7, 0.08, 'glass', deck + 1.2), block(5.9, s * 1.5, 0.2, 3.4, 0.2, 'gold', deck));
  p.push(block(5.9, 0, 0.2, 0.2, 3.2, 'gold', deck + 3.4), beam([1.6, deck + 6, 0], [5.9, deck + 3.5, 0], 0.05, 'dark'), box([4.4, deck + 0.45, 0], [1.6, 0.9, 1.8], 'orange'));
  return p;
}

/** A shed with an open door at each end, so you can fly straight through. */
function shed(p: Prop[]) {
  const x = -37, z = 13, w = 26, d = 18, h = 7, door = 4;
  for (const s of [-1, 1]) {
    p.push(block(x + s * w / 2, z, 0.4, h, d, 'metal'), beam([x, 10.4, z], [x + s * (w / 2 + 0.8), h - 0.2, z], 0.3, 'roof', d + 1.6));
    for (let i = -1; i <= 1; i++) p.push(block(x + s * (w / 2 + 0.06), z + i * 5.4, 0.4, 1.2, 3.2, 'glass', 4.4));
    for (const k of [-1, 1]) p.push(block(x + s * (door + w / 2) / 2, z + k * d / 2, w / 2 - door, h, 0.4, 'metal'), block(x + s * (door + 0.2), z + k * (d / 2 + 0.1), 0.4, 5.4, 0.5, 'gold'));
  }
  for (const k of [-1, 1]) {
    p.push(block(x, z + k * d / 2, 2 * door, h - 5.4, 0.4, 'metal', 5.4), block(x, z + k * (d / 2 + 0.3), 2.4, 0.2, 0.5, 'led', 6.2));
    // The wall under the slope of the roof.
    for (let i = 0; i < 3; i++) p.push(block(x, z + k * (d / 2 - 0.05), w - 7.5 * (i + 1) + 2.5, 0.95, 0.3, 'metal', h + i * 0.95));
  }
  for (const k of [-5, 0, 5]) p.push(block(x, z + k, w, 0.25, 0.25, 'gold', h - 0.3), block(x, z + k, 0.2, 3.2, 0.2, 'gold', h - 0.2), block(x, z + k, 1.4, 0.12, 0.3, 'amberLight', h - 0.42));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 2 + ((i + (s > 0 ? 1 : 0)) % 2); k++) p.push(block(x + s * 9, z - 6 + i * 4, 2.6, 1.2, 2.2, i % 2 ? 'wood' : 'carton', 1.3 * k + 0.1), block(x + s * 9, z - 6 + i * 4, 2.7, 0.1, 2.3, 'teak', 1.3 * k));
}

function lighthouse(p: Prop[]) {
  const { x, half, end } = pier, z = end + 7;
  p.push(block(x, (quay + end) / 2, 2 * half, 6, quay - end, 'stone', -6));
  // A low wall on the west side keeps the waves out. The east side stays open.
  p.push(block(x - half + 0.25, (quay + end) / 2, 0.5, 0.9, quay - end, 'concrete'));
  for (let b = -32; b > end + 16; b -= 9) p.push(cyl(x + half - 0.5, b, 0.22, 0.7, 'dark'), block(x - half + 0.25, b, 0.16, 3.2, 0.16, 'metal', 0.9), block(x - half + 0.5, b, 0.7, 0.14, 0.3, 'led', 4.1));
  for (let i = 0; i < 6; i++) p.push(cyl(x, z, 2.4 - i * 0.16, 2.6, i % 2 ? 'containerA' : 'white', i * 2.6));
  p.push(cyl(x, z, 2.5, 0.3, 'dark', 15.6), cyl(x, z, 1.05, 1.8, 'amberLight', 15.9), cyl(x, z, 1.6, 0.3, 'containerA', 17.7), cyl(x, z, 1, 0.6, 'containerA', 18), cyl(x, z, 0.12, 1.2, 'dark', 18.6));
  for (let i = 0; i < 360; i += 30) p.push(block(x + 2.35 * Math.sin(rad(i)), z + 2.35 * Math.cos(rad(i)), 0.07, 1, 0.07, 'white', 15.9));
  for (let i = 0; i < 360; i += 60) p.push(box([x + 1.2 * Math.sin(rad(i)), 16.8, z - 1.2 * Math.cos(rad(i))], [0.12, 1.8, 0.12], 'dark', i));
  p.push(block(x, z + 2.4, 1.1, 2.2, 0.3, 'wood'), block(x, z + 2.1, 0.6, 0.8, 0.4, 'glass', 6.4));
}

function yard(p: Prop[], r: () => number) {
  const { rows, bays, high } = HARBOUR;
  rows.forEach((x, i) => bays.forEach((z, b) => {
    for (let k = 0; k < high[i][b]; k++) {
      container(p, x, k * size.h, z, COLORS[(r() * COLORS.length) | 0]);
      // A number plate on both long sides, as the stock check needs one to read.
      for (const s of [-1, 1]) { p.push(block(x + s * (size.w / 2 + 0.02), z, 0.05, 0.5, 1.1, 'white', k * size.h + 1.3)); for (let n = -2; n <= 2; n++) p.push(block(x + s * (size.w / 2 + 0.05), z + n * 0.18, 0.03, 0.34, n % 2 ? 0.05 : 0.09, 'dark', k * size.h + 1.38)); }
    }
  }));
  // The gantry that moves boxes in the yard stands over the last two rows.
  const z = 19.4, y = 14;
  for (const x of [46.5, 59.1]) {
    for (const k of [-3, 3]) p.push(block(x, z + k, 0.6, y - 0.8, 0.6, 'gold', 0.8), block(x, z + k, 0.7, 0.9, 1.5, 'dark'));
    p.push(block(x, z, 0.6, 0.6, 6, 'gold', 2.4), block(x, z, 0.6, 0.7, 6.6, 'gold', y - 0.7));
  }
  for (const k of [-1.6, 1.6]) p.push(block(52.8, z + k, 14, 0.9, 0.5, 'gold', y));
  p.push(block(50.5, z, 2.2, 1, 3.6, 'white', y + 0.9), block(50.5, z, 1.6, 1.7, 1.2, 'glass', y - 1.7), block(52.8, z - 2, 1, 0.14, 0.4, 'led', y - 0.14), block(56.5, z - 2, 1, 0.14, 0.4, 'led', y - 0.14));
}

function truck(m: Material): Prop[] {
  const p: Prop[] = [];
  container(p, 0, 1.25, 1.2, m);
  p.push(block(0, 0.9, 2.3, 0.35, 13, 'dark', 0.85), block(0, -7.2, 2.4, 2.5, 2.2, 'white', 0.7), block(0, -8.32, 2.1, 0.95, 0.1, 'glass', 2), block(0, -8.33, 2.2, 0.4, 0.16, 'dark', 0.6));
  for (const s of [-1, 1]) { for (const z of [-7, -4.4, 4.2, 5.6]) p.push(block(s * 0.95, z, 0.4, 0.95, 0.95, 'dark')); p.push(block(s * 0.8, -8.36, 0.35, 0.2, 0.1, 'led', 1.15)); }
  return p;
}

function shore(p: Prop[], r: () => number) {
  // The sea, and the wall of the quay with a yellow edge, tyres, ladders and posts for the ropes.
  p.push({ ...block(0, -412, 1598, 0.5, 774, 'sea', sea - 0.5), ghost: true } as Prop, block(0, quay + 0.25, 1598, 6, 0.5, 'stone', -6), { ...block(4, quay + 0.75, 170, 0.03, 0.35, 'gold'), ghost: true } as Prop);
  for (let x = -54; x <= 76; x += 6.5) p.push(block(x, quay - 0.25, 1.3, 1.6, 0.5, 'dark', -2));
  for (const x of [-50, -36, -19, -10, 22, 50, 74]) p.push(cyl(x, quay + 1.4, 0.28, 0.55, 'dark'), cyl(x, quay + 1.4, 0.42, 0.14, 'dark', 0.55));
  for (const z of [-11, -22]) for (const s of [-1, 1]) p.push({ ...block(18, z + s * 0.12, 70, 0.05, 0.07, 'metal'), ghost: true } as Prop);
  // Ropes from the ships to the posts.
  p.push(beam([-10, 0.6, quay + 1.4], [-3, 5.6, -31.6], 0.09, 'white'), beam([74, 0.6, quay + 1.4], [71.5, 4.2, -28], 0.09, 'white'), beam([-19, 0.6, quay + 1.4], [-21, 1.6, -27.6], 0.08, 'white'), beam([-50, 0.6, quay + 1.4], [-47, 2, -29], 0.08, 'white'));
  for (const [x, z] of [[-24, -6], [14, 44], [66, -4], [66, 44], [-20, 30], [12.5, -4]]) p.push(block(x, z, 0.3, 14, 0.3, 'metal'), block(x, z, 2.4, 0.3, 0.7, 'led', 14));
  // Office, fuel tanks, wall and trees behind the port.
  p.push(block(-8, 48, 22, 7, 9, 'plaster'), block(-8, 48, 23, 0.5, 10, 'roof', 7), block(-8, 43.4, 4, 0.25, 1.6, 'concrete', 3), block(-8, 43.45, 1.8, 2.5, 0.2, 'wood'));
  for (let i = -4; i <= 4; i++) for (const y of [1, 4.4]) if (i || y > 2) p.push(block(-8 + i * 2.3, 43.45, 1.3, 1.4, 0.16, 'glass', y));
  for (const z of [6, 22, 38]) p.push(cyl(82, z, 5.5, 8, 'white'), cyl(82, z, 5.6, 0.5, 'orange', 7.2), cyl(82, z, 1.6, 0.6, 'metal', 8));
  for (const s of [-1, 1]) p.push(block(-37 + s * 52.5, 60, 95, 2.4, 0.4, 'brick'));
  p.push(...place(truck('containerB'), 69.5, 26), ...place(truck('containerA'), -16, 32, 90), ...place(truck('containerD'), 74, -13, 270));
  // Marks for ships at sea, and two islands that give the water some depth.
  for (const [x, z, m] of [[-30, -84, 'containerA'], [20, -96, 'containerB'], [-18, -132, 'containerA'], [34, -146, 'containerB']] as const) p.push(cyl(x, z, 1.1, 1, m, sea - 0.3), cyl(x, z, 0.45, 2, m, sea + 0.7), cyl(x, z, 0.2, 0.35, m === 'containerA' ? 'pinkLight' : 'blueLight', sea + 2.7));
  for (const [x, z, s] of [[-190, -430, 1], [170, -520, 1.5], [-20, -640, 1.8]]) p.push({ t: 'box', p: [x, sea, z], s: [150 * s, 34 * s, 60 * s], m: 'leaf', yaw: 12 * s, round: true, ghost: true });
  for (let i = 0; i < 90; i++) p.push({ t: 'tree', p: [-120 + r() * 240, 0, 66 + r() * 40], h: 7 + r() * 8, kind: 'broad' });
  for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1; p.push({ t: 'tree', p: [s * (100 + r() * 70), 0, -16 + r() * 76], h: 7 + r() * 8, kind: 'broad' }); }
}

/** Roofs with an orange cross, for the search. */
export const markedTops = HARBOUR.marked.map(([row, bay]) => stackTop(row, bay));

export function harbour(): MapDef {
  const p: Prop[] = [], r = seeded(808);
  shore(p, r); crane(p, HARBOUR.cranes[0], 'orange', false); crane(p, HARBOUR.cranes[1], 'containerC', true);
  containerShip(p, r); p.push(...place(coaster(), -35, -31), ...place(fishingBoat(), -54, -52, 90));
  lighthouse(p); shed(p); yard(p, r);
  const gate = (x: number, y: number, z: number, heading: number): Gate => ({ at: [x, y, z], w: 4.4, h: 3.6, heading, ghost: true });
  // Under the first crane, over the bow, along the ship, between its containers, and back through the yard.
  const circuit = [gate(0, 4, -16, 0), gate(0, 10, -35, 0), gate(14, 3, -55, 80), gate(34, 6, -57, 140), gate(36, 8.5, -35, 180), gate(36, 4, -16, 180),
    gate(36, 3, 4, 180), gate(36, 3, 34, 180), gate(24, 5, 48, 280), gate(5, 4, 32, 335)];
  return { id: 'harbour', name: 'Harbour', blurb: 'Fly under tall cranes, past big ships and between containers.', size: 550, ground: 'asphalt', props: p,
    start: { at: [0, 0, 0], heading: 0 }, pilot: [-3, 1.7, 6], heightAt, circuit, cutout: { x0: -799, x1: 799, z0: -799, z1: quay + 0.5 } };
}
