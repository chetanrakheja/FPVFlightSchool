import type { Material, Prop, V3 } from './world';

export const box = (p: V3, s: V3, m: Material, yaw = 0): Prop => ({ t: 'box', p, s, m, yaw });
/** Box given by its floor position, which is easier to think about for buildings. */
export const block = (x: number, z: number, w: number, h: number, d: number, m: Material, base = 0): Prop => box([x, base + h / 2, z], [w, h, d], m);

/** A tilted box along the line from a to b. */
export function beam(a: V3, b: V3, h: number, m: Material, d = h): Prop {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  return { t: 'box', p: [a[0] + x / 2, a[1] + y / 2, a[2] + z / 2], s: [Math.hypot(x, y, z), h, d], m,
    yaw: Math.atan2(z, x) * 180 / Math.PI, roll: Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI };
}
