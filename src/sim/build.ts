import type { Material, Prop, V3 } from './world';

export const box = (p: V3, s: V3, m: Material, yaw = 0): Prop => ({ t: 'box', p, s, m, yaw });
/** Box given by its floor position, which is easier to think about for buildings. */
export const block = (x: number, z: number, w: number, h: number, d: number, m: Material, base = 0): Prop => box([x, base + h / 2, z], [w, h, d], m);
