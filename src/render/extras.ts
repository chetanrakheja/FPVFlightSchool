import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, SpotLight, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Drone } from '../sim/drone';
import type { Herds } from '../lessons/wildlife';
import { rad, seeded, type V3 } from '../sim/world';

type Piece = [BufferGeometry, string, V3];
/** Coloured pieces joined into one shape, so a thing costs one draw call. */
function joined(pieces: Piece[]) {
  const all = pieces.map(([g, tint, at]) => {
    const c = new Color(tint), n = g.attributes.position.count, rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new BufferAttribute(rgb, 3)); return g.translate(...at);
  });
  const out = mergeGeometries(all)!; for (const g of all) g.dispose(); return out;
}
const paint = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const thing = (pieces: Piece[]) => { const m = new Mesh(joined(pieces), paint()); m.castShadow = true; return m; };

/* ------------------------------------------------------------------ nilgai */
/** All the nilgai in one draw call. */
export class NilgaiView {
  readonly mesh: InstancedMesh;
  private readonly spots: { herd: number; x: number; z: number; turn: number; size: number }[] = [];
  private readonly face: number[]; private readonly o = new Object3D();
  constructor(private readonly herds: Herds) {
    const coat = '#66707c', dark = '#2d3238', r = seeded(31);
    const body = joined([
      [new CapsuleGeometry(0.42, 0.95, 4, 8).rotateX(Math.PI / 2), coat, [0, 1.25, 0]], [new SphereGeometry(0.4, 8, 6), coat, [0, 1.45, -0.45]],
      ...[-1, 1].flatMap((s) => [-0.6, 0.6].map((z): Piece => [new CylinderGeometry(0.09, 0.06, 1, 6), z < 0 ? dark : coat, [s * 0.22, 0.5, z]])),
      [new CylinderGeometry(0.14, 0.22, 0.85, 7).rotateX(-0.6), coat, [0, 1.85, -0.85]], [new BoxGeometry(0.2, 0.24, 0.5), dark, [0, 2.2, -1.25]],
      ...[-1, 1].map((s): Piece => [new ConeGeometry(0.04, 0.22, 5), '#1a1a1a', [s * 0.07, 2.42, -1.08]]), [new BoxGeometry(0.16, 0.2, 0.05), '#f4f1e8', [0, 1.62, -1.02]],
      [new CylinderGeometry(0.03, 0.05, 0.6, 5), dark, [0, 1.05, 0.93]]]);
    herds.sizes.forEach((n, herd) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r(), d = i ? 2 + r() * 1.6 : 0.4; this.spots.push({ herd, x: Math.cos(a) * d, z: Math.sin(a) * d, turn: r() * 6.28, size: 0.85 + r() * 0.35 }); } });
    this.face = herds.sizes.map(() => 0); this.mesh = new InstancedMesh(body, paint(), this.spots.length); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
  }
  update(at: V3[], time: number) {
    const o = this.o;
    this.spots.forEach((s, i) => {
      const run = this.herds.runs[s.herd], p = at[s.herd]; if (run) this.face[s.herd] = Math.atan2(-run.x, -run.z);
      o.position.set(p[0] + s.x, p[1] + (run ? Math.abs(Math.sin(time * 9 + i)) * 0.35 : 0), p[2] + s.z);
      o.rotation.set(run ? Math.sin(time * 9 + i) * 0.12 : 0, run ? this.face[s.herd] : s.turn + Math.sin(time * 0.3 + i) * 0.2, 0, 'YXZ'); o.scale.setScalar(s.size); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ things to find */
const ODD: (() => Piece[])[] = [
  // A ladder on the ground.
  () => [...[-1, 1].map((s): Piece => [new BoxGeometry(0.1, 0.1, 4.4), '#e8c23a', [s * 0.32, 0.12, 0]]), ...Array.from({ length: 9 }, (_, i): Piece => [new BoxGeometry(0.6, 0.06, 0.07), '#e8c23a', [0, 0.12, i * 0.5 - 2]])],
  // An open tool box with tools beside it.
  () => [[new BoxGeometry(1.4, 0.5, 0.7), '#c22f22', [0, 0.25, 0]], [new BoxGeometry(1.4, 0.06, 0.7).rotateX(-1.1), '#d8392b', [0, 0.8, -0.5]], [new BoxGeometry(0.9, 0.05, 0.12), '#d5dade', [0.2, 0.04, 0.9]], [new BoxGeometry(0.12, 0.05, 0.8), '#d5dade', [-0.9, 0.04, 0.7]]],
  // Oil from a barrel that fell over.
  () => [[new CircleGeometry(1.5, 28).rotateX(-Math.PI / 2).scale(1.2, 1, 0.8), '#07090b', [0.6, 0.03, 0.5]], [new CylinderGeometry(0.35, 0.35, 1.1, 14).rotateZ(Math.PI / 2), '#2f7ab8', [-0.8, 0.36, 0]], [new CylinderGeometry(0.36, 0.36, 0.08, 14).rotateZ(Math.PI / 2), '#e8e4d8', [-0.8, 0.36, 0]]],
  // A cable drum with a loose end.
  () => [...[-1, 1].map((s): Piece => [new CylinderGeometry(0.9, 0.9, 0.12, 20).rotateZ(Math.PI / 2), '#b98a50', [s * 0.5, 0.9, 0]]), [new CylinderGeometry(0.5, 0.5, 0.9, 16).rotateZ(Math.PI / 2), '#d2571e', [0, 0.9, 0]], [new TorusGeometry(1, 0.06, 6, 24, 4).rotateX(Math.PI / 2), '#d2571e', [0.2, 0.07, 1.6]]],
];
export const oddThing = (i: number) => thing(ODD[i % ODD.length]());
/** A crashed drone, larger than life, so it can be found from 30 m up. */
export function lostDrone() {
  const g = new Group(); g.add(thing([[new BoxGeometry(0.5, 0.25, 1.1), '#23282a', [0, 0.25, 0]], [new BoxGeometry(0.55, 0.3, 0.35), '#ff5a1f', [0, 0.27, 0.1]],
    ...[-1, 1].flatMap((s) => [new BoxGeometry(0.16, 0.08, 2.4).rotateY((s * Math.PI) / 4)].map((b): Piece => [b, '#23282a', [0, 0.2, 0]])),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z): Piece => [new CylinderGeometry(0.42, 0.42, 0.04, 18), z < 0 ? '#ff8a4a' : '#dfe6e6', [x * 0.85, 0.32, z * 0.85]]))]));
  const lamp = new Mesh(new SphereGeometry(0.17, 10, 8), new MeshBasicMaterial({ color: '#ff3020' })); lamp.position.set(0, 0.5, 0.5); g.add(lamp); g.rotation.set(0.12, 0.7, 0.1); return g;
}

/* ------------------------------------------------------------------ what an inspection looks at */
/** A crack with a chalk line round it, flat on the nearest straight face. */
export function crack(i: number) {
  const r = seeded(60 + i), g = new Group(), dark = new MeshBasicMaterial({ color: '#0d0f10', side: DoubleSide }), chalk = new MeshBasicMaterial({ color: '#fff7da', side: DoubleSide });
  const strip = (pts: [number, number][], w: number, m: MeshBasicMaterial, z: number) => { for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k - 1], [c, d] = pts[k], o = new Mesh(new PlaneGeometry(Math.hypot(c - a, d - b) + w * 0.6, w), m); o.position.set((a + c) / 2, (b + d) / 2, z); o.rotation.z = Math.atan2(d - b, c - a); g.add(o); } };
  const line: [number, number][] = [[-0.42, 0.12]]; for (let k = 1; k < 8; k++) line.push([-0.42 + k * 0.12, 0.12 - k * 0.03 + (r() - 0.5) * 0.16]);
  strip(line, 0.035, dark, 0.02); strip([line[3], [line[3][0] + 0.1, line[3][1] - 0.2]], 0.025, dark, 0.02);
  strip(Array.from({ length: 19 }, (_, k): [number, number] => [Math.cos(k * 0.349) * 0.58, Math.sin(k * 0.349) * 0.27]), 0.025, chalk, 0.015); return g;
}
/** Glowing ground and low flames. The parts named `flame` flicker slowly. */
export function hotSpot(x: number, z: number, heightAt: (x: number, z: number) => number, foot: number) {
  const g = new Group(), glow = (color: string, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }), r = seeded(Math.round(x + z));
  for (const [size, color, o] of [[6, '#ff5a10', 0.35], [3.4, '#ff8a1c', 0.6], [1.7, '#ffe08a', 0.9]] as const) { const m = new Mesh(new SphereGeometry(size, 18, 10).scale(1, 0.18, 1), glow(color, o)); m.renderOrder = 3; g.add(m); }
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 3.6, h = 1 + r() * 1.8, u = Math.cos(a) * d, v = Math.sin(a) * d, m = new Mesh(new ConeGeometry(0.45, h, 6).translate(0, h / 2, 0), new MeshBasicMaterial({ color: i % 3 ? '#ff7a18' : '#ffd24a' })); m.position.set(u, heightAt(x + u, z + v) - foot, v); m.name = 'flame'; g.add(m); }
  return g;
}
/** A shut door with a lock and a lamp over it that does not work. */
export function door() {
  return thing([[new BoxGeometry(1.7, 2.7, 0.08), '#e6e1d2', [0, 0, 0]], [new BoxGeometry(1.4, 2.45, 0.1), '#a8352a', [0, -0.05, 0.03]], [new BoxGeometry(0.14, 0.3, 0.12), '#f0c93c', [0.5, -0.1, 0.08]], [new BoxGeometry(1.4, 0.05, 0.12), '#7c241c', [0, 0.5, 0.04]]]);
}

/* ------------------------------------------------------------------ searchlight */
/** One real light without shadows: every surface in the circle is lit, for the price of one lamp. */
export class Searchlight {
  readonly root = new Group();
  private readonly light = new SpotLight('#fff3d6', 900, 60, rad(27), 0.45, 1.6); private readonly v = new Vector3();
  constructor() { this.root.add(this.light, this.light.target); }
  update(d: Drone, tilt: number) {
    const t = rad(tilt); this.light.position.copy(d.pos).addScaledVector(d.up, -0.08);
    this.light.target.position.copy(d.pos).add(this.v.copy(d.forward).multiplyScalar(Math.cos(t) * 10).addScaledVector(d.up, Math.sin(t) * 10));
  }
  dispose() { this.light.dispose(); }
}
