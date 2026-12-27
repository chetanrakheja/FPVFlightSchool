import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, type Group } from 'three';
import type { ModelId } from '../sim/models';
import { rad, type Prop } from '../sim/world';

const kept = new Map<string, Promise<BufferGeometry>>();
/** Reads the simple kind of GLB that e2e/props.mjs writes: one mesh, places as short numbers, colours as bytes. */
export function readModel(data: ArrayBuffer): BufferGeometry {
  const v = new DataView(data), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, n))), at = 28 + n, [place, , index] = j.accessors, k = j.nodes[0].scale[0] / 32767;
  const pos = new Float32Array(place.count * 3), col = new Uint8Array(place.count * 3), g = new BufferGeometry();
  for (let i = 0; i < place.count; i++) for (let e = 0; e < 3; e++) { pos[i * 3 + e] = v.getInt16(at + i * 12 + e * 2, true) * k; col[i * 3 + e] = v.getUint8(at + i * 12 + 8 + e); }
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3, true)); g.setIndex(new BufferAttribute(new Uint16Array(data, at + j.bufferViews[1].byteOffset, index.count), 1)); return g;
}
const load = (id: ModelId) => { let p = kept.get(id); if (!p) { kept.set(id, (p = fetch(`./props/${id}.glb`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then(readModel))); p.catch(() => kept.delete(id)); } return p; };

/** Puts the models of a map into the scene as soon as they are loaded. Until then, or if one never comes, plain boxes show what is solid. */
export function addModels(props: Prop[], to: Group, boxes: (p: Extract<Prop, { t: 'model' }>) => BufferGeometry, still: () => boolean) {
  for (const p of props) if (p.t === 'model') {
    const m = new Mesh(boxes(p), new MeshStandardMaterial({ color: '#8d8a80', roughness: 0.8 })); m.castShadow = m.receiveShadow = true; m.position.set(...p.p); m.rotation.y = -rad(p.yaw ?? 0); to.add(m);
    load(p.id).then((g) => { if (!still()) return; m.geometry.dispose(); m.geometry = g.clone(); m.material.dispose(); m.material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 }); }).catch(() => {});
  }
}
