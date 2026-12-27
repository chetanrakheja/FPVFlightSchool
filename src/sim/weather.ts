import { Vector3 } from 'three';
import type { World } from './world';

export type Weather = 'clear' | 'rain' | 'fog';
/** `thick` is the density of the fog: about 2 / thick metres can be seen. `wind` is added in free flight, in m/s. `light` is what is left of the sun. */
export const WEATHER = { clear: { thick: 0, wind: 0, light: 1 }, rain: { thick: 0.009, wind: 1.2, light: 0.45 }, fog: { thick: 0.032, wind: 0, light: 0.35 } } as const;
/** Old saves and links may hold anything. */
export const weatherOf = (w: unknown): Weather => (w === 'rain' || w === 'fog' ? w : 'clear');

const p = new Vector3();
/** Is there a roof within 30 m above this place? Rain does not fall there. */
export function covered(world: World, at: Vector3) {
  let hit = false; for (let y = 0.6; y < 30 && !hit; y += 0.4) world.collide(p.set(at.x, at.y + y, at.z), 0.22, () => { hit = true; });
  return hit;
}
