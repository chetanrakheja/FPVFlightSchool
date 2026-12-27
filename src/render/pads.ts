import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import type { Charger } from '../sim/chargers';

/** The helipad at the start and the charging pads. Flat, so nothing in the physics knows about them. */
export function buildPads(pads: Charger[], face: (kind: 'pad' | 'charge') => Texture, glow: Texture, dark: boolean): Group {
  const all = new Group();
  pads.forEach((p, i) => {
    const root = new Group(); all.add(root);
    // The water is one huge flat triangle, so its depth is not exact near the camera. A raft is drawn a little higher.
    const home = i === 0, y = p.at[1] + (p.raft ? 0.048 : 0.018);
    const top = new Mesh(new CircleGeometry(p.r, 56).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: face(home ? 'pad' : 'charge'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, color: dark ? '#8d949c' : '#ffffff' }));
    top.position.set(p.at[0], y, p.at[2]); root.add(top);
    if (p.raft) {
      const wood = new Mesh(new CylinderGeometry(p.r * 1.3, p.r * 1.25, 0.12, 12), new MeshBasicMaterial({ color: dark ? '#4a3a28' : '#9a744a' }));
      wood.userData.raft = true; wood.position.set(p.at[0], y - 0.07, p.at[2]); root.add(wood);
    }
    // Lights round the edge: green on the helipad, blue on a charger. By night each one throws a little light.
    const n = p.r < 0.6 ? 6 : 10, color = new Color(home ? '#4dff88' : '#4fc3ff'), m = new Matrix4(), size = Math.min(0.05, p.r * 0.06);
    const lamps = new InstancedMesh(new CylinderGeometry(size, size * 1.2, 0.03, 8), new MeshBasicMaterial({ color }), n);
    const halo = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glow, color, transparent: true, opacity: 0.6, depthWrite: false, blending: AdditiveBlending }), dark ? n : 0);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = p.at[0] + Math.cos(a) * p.r * 1.04, z = p.at[2] + Math.sin(a) * p.r * 1.04;
      lamps.setMatrixAt(k, m.makeTranslation(x, y + 0.01, z));
      if (dark) halo.setMatrixAt(k, m.makeScale(p.r, 1, p.r).setPosition(x, y + 0.02, z));
    }
    root.add(lamps, halo); top.userData.color = top.material.color.clone();
  });
  return all;
}
/** Pads without power are dark: no lights, and a dull face. `works` lists the others by their place; left out, all of them work. */
export function powerPads(pads: Group, works?: number[]) {
  pads.children.forEach((p, i) => {
    const on = works?.includes(i) ?? true, [top, ...lights] = p.children as Mesh<CircleGeometry, MeshBasicMaterial>[];
    top.material.color.copy(top.userData.color as Color).multiplyScalar(on ? 1 : 0.28); for (const l of lights) if (!l.userData.raft) l.visible = on;
  });
}
