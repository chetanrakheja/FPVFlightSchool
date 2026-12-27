import {
  BoxGeometry, CapsuleGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry,
  type BufferGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DroneLook } from '../sim/fleet';

/** A drawn drone. The nose points north (-z). `discs` are the spinning propellers, `eye` is a camera that tilts. */
export interface DroneModel { root: Group; discs: Mesh<CircleGeometry, MeshBasicMaterial>[]; lamp: Mesh; eye: Group | null }

const paint = (color: string, roughness = 0.55) => new MeshStandardMaterial({ color, roughness });
function kit() {
  const root = new Group(), discs: DroneModel['discs'] = [];
  const add = (g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, ry = 0, to: Group = root) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; to.add(o); return o; };
  const disc = (r: number, x: number, y: number, z: number, front: boolean) => {
    const o = new Mesh(new CircleGeometry(r, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: front ? '#ffb48f' : '#dfe6e6', transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false }));
    o.position.set(x, y, z); root.add(o); discs.push(o);
  };
  return { root, discs, add, disc };
}

function quad(): DroneModel {
  const { root, discs, add, disc } = kit(), carbon = paint('#23282a', 0.6), accent = paint('#e4521b', 0.5);
  add(new BoxGeometry(0.05, 0.03, 0.16), carbon); add(new BoxGeometry(0.035, 0.03, 0.08), accent, 0, 0.03, 0.01);
  for (const s of [-1, 1]) add(new BoxGeometry(0.024, 0.008, 0.32), carbon, 0, 0, 0, (s * Math.PI) / 4);
  add(new BoxGeometry(0.02, 0.024, 0.02), carbon, 0, 0.02, -0.085);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    add(new CylinderGeometry(0.013, 0.013, 0.02, 12), z < 0 ? accent : carbon, x * 0.11, 0.012, z * 0.11);
    disc(0.063, x * 0.11, 0.026, z * 0.11, z < 0);
  }
  return { root, discs, lamp: add(new SphereGeometry(0.014, 8, 6), new MeshBasicMaterial({ color: '#ff3b20' }), 0, 0.01, 0.09), eye: null };
}

/** Smooth light body, arms that fold, and a camera on a gimbal under the nose. */
function camera(): DroneModel {
  const { root, discs, add, disc } = kit(), shell = paint('#dfe3e2', 0.4), grey = paint('#7c8788', 0.5), dark = paint('#1d2325', 0.35), glass = paint('#0b1a2c', 0.1);
  add(new CapsuleGeometry(0.042, 0.13, 6, 14).rotateX(Math.PI / 2).scale(1.15, 0.8, 1), shell, 0, 0.012, 0.005);
  add(new BoxGeometry(0.06, 0.012, 0.09), grey, 0, 0.047, 0.03);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const long = 0.125, turn = Math.atan2(x * 0.115, z * 0.085);
    add(new BoxGeometry(0.02, 0.014, long), grey, x * 0.085, 0.022, z * 0.085, turn);
    add(new CylinderGeometry(0.016, 0.014, 0.034, 14), z < 0 ? paint('#f0b429') : dark, x * 0.135, 0.03, z * 0.125);
    add(new CylinderGeometry(0.004, 0.006, 0.05, 6), dark, x * 0.135, -0.012, z * 0.125);
    disc(0.092, x * 0.135, 0.05, z * 0.125, z < 0);
  }
  for (const s of [-1, 1]) add(new BoxGeometry(0.006, 0.034, 0.014), grey, s * 0.027, -0.018, -0.098);
  const eye = new Group(); eye.position.set(0, -0.026, -0.1); root.add(eye);
  add(new SphereGeometry(0.024, 16, 12), dark, 0, 0, 0, 0, eye); add(new CylinderGeometry(0.013, 0.015, 0.02, 16).rotateX(Math.PI / 2), glass, 0, 0, -0.022, 0, eye);
  return { root, discs, lamp: add(new SphereGeometry(0.01, 8, 6), new MeshBasicMaterial({ color: '#3bff7c' }), 0, 0.02, 0.112), eye };
}

/** Six long arms, tall legs and a hook. Its feet stand 5 cm below the place the physics calls the drone. */
function lifter(): DroneModel {
  const { root, discs, add, disc } = kit(), carbon = paint('#23292b', 0.6), body = paint('#f2a31b', 0.5), white = paint('#f1efe6', 0.6), y = 0.4;
  add(new CylinderGeometry(0.2, 0.24, 0.12, 6), carbon, 0, y, 0); add(new CylinderGeometry(0.17, 0.2, 0.1, 6), body, 0, y + 0.11, 0);
  add(new BoxGeometry(0.16, 0.12, 0.3), white, 0, y - 0.1, 0.02); add(new BoxGeometry(0.08, 0.07, 0.08), carbon, 0, y - 0.04, -0.24);
  add(new CylinderGeometry(0.035, 0.035, 0.24, 10), carbon, 0, y - 0.26, 0); add(new TorusGeometry(0.045, 0.014, 6, 16), body, 0, 0.03, 0);
  for (let i = 0; i < 6; i++) {
    const a = ((i * 60 + 30) * Math.PI) / 180, x = Math.sin(a), z = -Math.cos(a), front = z < -0.4;
    add(new CylinderGeometry(0.024, 0.024, 0.62, 10).rotateX(Math.PI / 2), front ? body : carbon, x * 0.44, y + 0.01, z * 0.44, Math.atan2(x, z));
    add(new CylinderGeometry(0.05, 0.042, 0.08, 14), carbon, x * 0.74, y + 0.05, z * 0.74); disc(0.34, x * 0.74, y + 0.11, z * 0.74, front);
  }
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) { const leg = add(new CylinderGeometry(0.016, 0.016, 0.44, 8), carbon, s * 0.27, y - 0.23, k * 0.14); leg.rotation.z = s * 0.28; }
    add(new CapsuleGeometry(0.022, 0.6, 4, 10).rotateX(Math.PI / 2), white, s * 0.33, -0.028, 0);
  }
  return { root, discs, lamp: add(new SphereGeometry(0.035, 10, 8), new MeshBasicMaterial({ color: '#ff3b20' }), 0, y + 0.02, 0.26), eye: null };
}

const makers = { quad, camera, lifter };
export const buildDrone = (shape: DroneLook['shape']): DroneModel => makers[shape]();

const ghosts = new Map<string, BufferGeometry>();
/** One light mesh for see-through drones, shared by all of them. The front is marked by its shape. */
export function ghostShape(shape: DroneLook['shape']): BufferGeometry {
  let g = ghosts.get(shape); if (g) return g;
  if (shape === 'quad') {
    const parts: BufferGeometry[] = [new BoxGeometry(0.06, 0.045, 0.17), new BoxGeometry(0.03, 0.03, 0.06).translate(0, 0.03, -0.09)];
    for (const s of [-1, 1]) parts.push(new BoxGeometry(0.024, 0.012, 0.32).rotateY((s * Math.PI) / 4));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(new CylinderGeometry(0.066, 0.066, 0.014, 18).translate(x * 0.112, 0.026, z * 0.112));
    g = mergeGeometries(parts)!;
  } else {
    // The model itself, melted into one piece.
    const { root } = buildDrone(shape), parts: BufferGeometry[] = []; root.updateMatrixWorld(true);
    root.traverse((o) => { if (o instanceof Mesh) { parts.push((o.geometry as BufferGeometry).clone().applyMatrix4(o.matrixWorld)); o.geometry.dispose(); (o.material as Material).dispose(); } });
    g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  }
  ghosts.set(shape, g); return g;
}
