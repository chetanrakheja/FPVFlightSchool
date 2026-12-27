import { block } from './build';
import type { Material, Prop } from './world';

/** A house with a flat roof. `h` is the height of the roof; the walls go down to `base`. */
export interface Lot { x0: number; x1: number; z0: number; z1: number; h: number }

const CELL = 10;
/** Finds the house at a place. Used by the physics on every step, so it looks at the few houses of one square only. */
export function finder(lots: Lot[]) {
  const by = new Map<number, Lot[]>(), key = (i: number, k: number) => (i + 500) * 1000 + k + 500;
  for (const l of lots) for (let i = Math.floor(l.x0 / CELL); i <= Math.floor(l.x1 / CELL); i++) for (let k = Math.floor(l.z0 / CELL); k <= Math.floor(l.z1 / CELL); k++) {
    const list = by.get(key(i, k)); if (list) list.push(l); else by.set(key(i, k), [l]);
  }
  return (x: number, z: number) => by.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.find((l) => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1);
}
export type Find = ReturnType<typeof finder>;
export const middle = (l: Lot): [number, number] => [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2];
export const paint = (x: number, z: number, w: number, d: number, m: Material, y = 0.02): Prop => ({ t: 'box', p: [x, y - 0.01, z], s: [w, 0.02, d], m, ghost: true, face: 2 });

/** One wall of a house. `at` puts something on it: `u` along the wall from its middle, `out` away from it. */
export interface Wall { nx: number; nz: number; len: number; at(u: number, out: number): [number, number]; box(u: number, out: number, wide: number, high: number, deep: number, m: Material, y: number, ghost?: boolean): Prop;
  /** A flat thing on the wall. Only its outside is drawn. */ flat(u: number, out: number, wide: number, high: number, m: Material, y: number): Prop }
export function walls(l: Lot): Wall[] {
  const [cx, cz] = middle(l), w = l.x1 - l.x0, d = l.z1 - l.z0;
  return ([[0, 1], [0, -1], [1, 0], [-1, 0]] as const).map(([nx, nz]) => {
    const at = (u: number, out: number): [number, number] => nx ? [cx + nx * (w / 2 + out), cz + u] : [cx + u, cz + nz * (d / 2 + out)];
    const box: Wall['box'] = (u, out, wide, high, deep, m, y, ghost) => { const [x, z] = at(u, out), b = block(x, z, nx ? deep : wide, high, nx ? wide : deep, m, y); return ghost ? { ...b, ghost } as Prop : b; };
    return { nx, nz, len: nx ? d : w, at, box, flat: (u, out, wide, high, m, y) => ({ ...box(u, out / 2, wide, high, out, m, y, true), face: nx > 0 ? 0 : nx < 0 ? 1 : nz > 0 ? 4 : 5 } as Prop) };
  });
}

/** Low walls round a roof. A drone that slides on landing stays up there. */
export function parapet(p: Prop[], l: Lot, high: number, m: Material, t = 0.2) {
  for (const w of walls(l)) p.push(w.box(0, -t / 2, w.nx ? w.len - 2 * t : w.len, high, t, m, l.h));
}

/** Windows in rows on every wall that can be seen. A window above a lower neighbour is there too. */
export function windows(p: Prop[], l: Lot, find: Find, o: { base: number; floor: number; gap: number; r: () => number; frame: Material; skip?: (w: Wall, y: number, u: number) => boolean; more?: (w: Wall, y: number, u: number) => void }) {
  for (const w of walls(l)) {
    const n = Math.max(1, Math.floor((w.len - 0.8) / o.gap));
    for (let y = o.base; y + o.floor < l.h + 0.5; y += o.floor) for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * o.gap, [x, z] = w.at(u, 0.6), next = find(x, z);
      if ((next && next.h > y + 0.9) || o.skip?.(w, y, u)) continue;
      // Not every room has its lamp on at night.
      p.push(w.flat(u, 0.05, 1.2, 1.5, o.frame, y + 0.88), w.flat(u, 0.1, 0.95, 1.25, o.r() < 0.6 ? 'glass' : 'dark', y + 1)); o.more?.(w, y, u);
    }
  }
}
