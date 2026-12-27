// Packs GLB models for the game: one mesh, small numbers, no normals (which means flat shading in glTF). Prints the size of each, for its collision boxes.
//   node e2e/props.mjs folder-with-glb-files name=file.glb "credit" ...
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

const [dir, ...jobs] = process.argv.slice(2), out = new URL('../public/props/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
for (let i = 0; i < jobs.length; i += 2) {
  const [name, file] = jobs[i].split('='), b = readFileSync(`${dir}/${file}`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), seen = new Map(), pos = [], col = [], idx = [], v = new Vector3();
  const read = (a) => { const s = j.accessors[a], w = j.bufferViews[s.bufferView], k = { SCALAR: 1, VEC3: 3, VEC4: 4 }[s.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[s.componentType], at = (w.byteOffset ?? 0) + (s.byteOffset ?? 0); if (w.byteStride && w.byteStride !== k * T.BYTES_PER_ELEMENT) throw new Error('mixed data'); return { k, d: new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + s.count * k * T.BYTES_PER_ELEMENT)) }; };
  const walk = (node, up) => {
    const o = j.nodes[node], m = up.clone().multiply(o.matrix ? new Matrix4().fromArray(o.matrix) : new Matrix4().compose(new Vector3(...(o.translation ?? [0, 0, 0])), new Quaternion(...(o.rotation ?? [0, 0, 0, 1])), new Vector3(...(o.scale ?? [1, 1, 1]))));
    if (o.mesh !== undefined) for (const p of j.meshes[o.mesh].primitives) {
      const P = read(p.attributes.POSITION), C = p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null, I = p.indices !== undefined ? read(p.indices).d : Array.from({ length: P.d.length / 3 }, (_, q) => q), mat = j.materials?.[p.material]?.pbrMetallicRoughness ?? {}, glass = (mat.baseColorFactor?.[3] ?? 1) < 0.9, f = mat.baseColorFactor ?? [1, 1, 1];
      for (const q of I) {
        v.fromArray(P.d, q * 3).applyMatrix4(m); const c = [0, 1, 2].map((e) => Math.round(255 * Math.min(1, glass ? [0.03, 0.05, 0.06][e] : (C ? C.d[q * C.k + e] : 1) * f[e]))), key = [...v.toArray().map((x) => Math.round(x * 500)), ...c].join();
        let at = seen.get(key); if (at === undefined) { seen.set(key, (at = pos.length / 3)); pos.push(...v.toArray()); col.push(...c); } idx.push(at);
      }
    }
    for (const c of o.children ?? []) walk(c, m);
  };
  for (const node of j.scenes[j.scene ?? 0].nodes) walk(node, new Matrix4());
  const big = pos.reduce((m, x) => Math.max(m, Math.abs(x)), 0), count = pos.length / 3, data = Buffer.alloc(count * 12 + idx.length * 2), min = [9e9, 9e9, 9e9], max = [-9e9, -9e9, -9e9];
  for (let k = 0; k < count; k++) for (let e = 0; e < 3; e++) { const x = pos[k * 3 + e], s = Math.round((x / big) * 32767); data.writeInt16LE(s, k * 12 + e * 2); data[k * 12 + 8 + e] = col[k * 3 + e]; if (e === 0) data[k * 12 + 11] = 255; min[e] = Math.min(min[e], s); max[e] = Math.max(max[e], s); }
  idx.forEach((x, k) => data.writeUInt16LE(x, count * 12 + k * 2));
  const head = { asset: { version: '2.0', copyright: jobs[i + 1] }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, scale: [big, big, big] }], materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }], buffers: [{ byteLength: data.length }], bufferViews: [{ buffer: 0, byteLength: count * 12, byteStride: 12, target: 34962 }, { buffer: 0, byteOffset: count * 12, byteLength: idx.length * 2, target: 34963 }],
    accessors: [{ bufferView: 0, componentType: 5122, normalized: true, count, type: 'VEC3', min: min.map((x) => x / 32767), max: max.map((x) => x / 32767) }, { bufferView: 0, byteOffset: 8, componentType: 5121, normalized: true, count, type: 'VEC4' }, { bufferView: 1, componentType: 5123, count: idx.length, type: 'SCALAR' }] };
  let text = JSON.stringify(head); while (text.length % 4) text += ' '; const pad = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + text.length + pad.length, 8); h.writeUInt32LE(text.length, 12); h.write('JSON', 16); h2.writeUInt32LE(pad.length, 0); h2.write('BIN\0', 4);
  writeFileSync(`${out}${name}.glb`, Buffer.concat([h, Buffer.from(text), h2, pad]));
  console.log(name, `${b.length} -> ${28 + text.length + pad.length} bytes, ${idx.length / 3} triangles, x ${(min[0] / 32767 * big).toFixed(2)}..${(max[0] / 32767 * big).toFixed(2)}, y ${(min[1] / 32767 * big).toFixed(2)}..${(max[1] / 32767 * big).toFixed(2)}, z ${(min[2] / 32767 * big).toFixed(2)}..${(max[2] / 32767 * big).toFixed(2)}`);
}
