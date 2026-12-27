import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import type { Drone } from './drone';
import type { DroneSpec } from './fleet';
import { rad, type V3 } from './world';

/** Half the width and height of the film picture, as tangents. 16 to 9, and the same on every screen. */
export const FILM = { x: 0.62, y: 0.62 * (9 / 16) };

const e = new Euler(0, 0, 0, 'YXZ'), q = new Quaternion(), v = new Vector3();
/** Which way a camera on a gimbal looks: it turns with the drone and tilts, but never leans. */
export const lookFrom = (d: Drone, out: Quaternion) => out.setFromEuler(e.set(rad(d.camera), -rad(d.heading), 0));
/** The angle of view from top to bottom, wide enough for the whole film picture on a tall phone. */
export const lensOf = (s: DroneSpec, aspect: number) => Math.max(s.gimbal!.fov, 2 * MathUtils.radToDeg(Math.atan((FILM.x * 1.04) / aspect)));

/** Where a point is in the film picture. -1..1 is inside, y is up. */
export function inPicture(d: Drone, [x, y, z]: V3) {
  v.set(x, y, z).sub(d.pos).applyQuaternion(lookFrom(d, q).invert());
  const deep = Math.max(0.01, -v.z);
  return { x: v.x / deep / FILM.x, y: v.y / deep / FILM.y, front: v.z < -0.01, side: v.x, up: v.y };
}
