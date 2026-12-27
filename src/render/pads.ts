import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import type { Charger } from '../sim/chargers';

/** The helipad at the start and the charging pads. Flat, so nothing in the physics knows about them. */
export function buildPads(pads: Charger[], face: (kind: 'pad' | 'charge') => Texture, glow: Texture, dark: boolean): Group {
  const root = new Group();
  pads.forEach((p, i) => {
    const home = i === 0, y = p.at[1] + 0.018;
    const top = new Mesh(new CircleGeometry(p.r, 56).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: face(home ? 'pad' : 'charge'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, color: dark ? '#8d949c' : '#ffffff' }));
    top.position.set(p.at[0], y, p.at[2]); root.add(top);
    // Lights round the edge: green on the helipad, blue on a charger. By night each one throws a little light.
    const n = p.r < 0.6 ? 6 : 10, color = new Color(home ? '#4dff88' : '#4fc3ff'), m = new Matrix4(), size = Math.min(0.05, p.r * 0.06);
    const lamps = new InstancedMesh(new CylinderGeometry(size, size * 1.2, 0.03, 8), new MeshBasicMaterial({ color }), n);
    const halo = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glow, color, transparent: true, opacity: 0.6, depthWrite: false, blending: AdditiveBlending }), dark ? n : 0);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = p.at[0] + Math.cos(a) * p.r * 1.04, z = p.at[2] + Math.sin(a) * p.r * 1.04;
      lamps.setMatrixAt(k, m.makeTranslation(x, y + 0.01, z));
      if (dark) halo.setMatrixAt(k, m.makeScale(p.r, 1, p.r).setPosition(x, y + 0.02, z));
    }
    root.add(lamps, halo);
  });
  return root;
}
