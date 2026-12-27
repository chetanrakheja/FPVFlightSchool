import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, type Scene, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Part, Traffic } from '../sim/traffic';

function joined(parts: Part[]) {
  const all = parts.map(({ p, s, c }) => {
    const g = new BoxGeometry(...s).translate(...p), tint = new Color(c), rgb = new Float32Array(72); for (let i = 0; i < 24; i++) tint.toArray(rgb, i * 3);
    g.setAttribute('color', new BufferAttribute(rgb, 3)); return g;
  });
  const out = mergeGeometries(all)!; for (const g of all) g.dispose(); return out;
}
/** One bird with a span of 1 m. The wing tips are high, so a change of height makes the wings beat. */
function bird() {
  const g = new BufferGeometry(), wing = [-1, 1].flatMap((s) => [0, 0, -0.13, s * 0.27, 0.12, -0.07, 0, 0, 0.12, s * 0.27, 0.12, -0.07, s * 0.5, 0.3, 0.09, 0, 0, 0.12]);
  g.setAttribute('position', new BufferAttribute(new Float32Array([...wing, -0.045, 0, 0.1, 0.045, 0, 0.1, 0, 0, -0.27, -0.03, 0, 0.1, 0.03, 0, 0.1, 0, 0, 0.3]), 3)); return g;
}

/** Draws what moves on the map: at most two draw calls for each vehicle, and one for all the birds. It only reads the traffic. */
export class TrafficView {
  readonly root = new Group();
  private now: Traffic | null = null; private dark = false; private movers: Group[] = []; private birds: InstancedMesh | null = null; private readonly o = new Object3D();
  constructor(scene: Scene) { scene.add(this.root); }
  private build(t: Traffic | null, dark: boolean) {
    this.root.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); if (o instanceof InstancedMesh) o.dispose(); } }); this.root.clear(); this.movers = []; this.birds = null; this.now = t; this.dark = dark; if (!t) return;
    for (const m of t.movers) {
      const g = new Group(), bright = (p: Part) => p.glow === 'lamp' || (dark && p.glow === 'window'), lit = m.def.parts.filter(bright).map((p) => (p.glow === 'window' ? { ...p, c: '#ffd58a' } : p));
      const body = new Mesh(joined(m.def.parts.filter((p) => !bright(p))), new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); body.castShadow = body.receiveShadow = true; g.add(body);
      if (lit.length) g.add(new Mesh(joined(lit), new MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
      this.root.add(g); this.movers.push(g);
    }
    if (t.flock) { this.birds = new InstancedMesh(bird(), new MeshBasicMaterial({ color: new Color(t.flock.spot.color).multiplyScalar(dark ? 0.25 : 1), side: DoubleSide }), t.flock.pos.length); this.birds.frustumCulled = false; this.root.add(this.birds); }
  }
  update(t: Traffic | null, dark: boolean, drone: Vector3) {
    if (t !== this.now || dark !== this.dark) this.build(t, dark); if (!t) return;
    t.movers.forEach((m, i) => { this.movers[i].position.copy(m.pos); this.movers[i].rotation.y = m.yaw; });
    const f = t.flock, b = this.birds; if (!f || !b) return;
    f.update(t.time, drone);
    f.pos.forEach((p, i) => {
      // A few beats, then a glide. Every bird has its own rhythm.
      const beat = Math.max(0, Math.sin(t.time * 0.7 + i * 1.7)), k = f.spot.span;
      this.o.position.copy(p); this.o.rotation.set(0, f.turn[i], 0.25); this.o.scale.set(k, k * (0.5 + beat * Math.sin(t.time * 11 + i * 2)), k); this.o.updateMatrix(); b.setMatrixAt(i, this.o.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
  }
}
