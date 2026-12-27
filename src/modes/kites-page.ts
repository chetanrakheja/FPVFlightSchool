import { BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { getMap } from '../sim/maps';
import { PARTS } from '../sim/kites';
import { ROOFTOPS } from '../sim/sites';
import { store } from '../store';
import { h } from '../ui/dom';
import { dispose } from './draw';
import { FEST, KiteFest, LEVELS, type Level } from './kites';
import { bestScore, recordScore } from './scores';
import type { Mode, ModeHost, ModeView, Play } from './types';

const PAPER = ['#ff2f6d', '#ffd21f', '#19c37d', '#8a4dff', '#ff7a1a', '#23b5ff', '#fff4e0', '#e02424'];
const shape = (...p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); return g; };

function view(f: KiteFest): ModeView {
  const root = new Group(), all = f.kites.all, n = all.length, m = new Matrix4(), q = new Quaternion(), at = new Vector3(), size = new Vector3(), c = new Color(), up = new Vector3(0, 1, 0), dir = new Vector3(), x = new Vector3(), y = new Vector3();
  const paper = () => new MeshBasicMaterial({ side: DoubleSide }), add = (g: BufferGeometry, k: number, mat = paper()) => { const o = new InstancedMesh(g, mat, k); o.frustumCulled = false; root.add(o); return o; };
  // An Indian kite: a square on its corner, a second colour in the middle, two sticks, and a small fan of paper at the foot.
  const body = add(shape(-1, 0, 0, 0, -1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, -1, 0), n), patch = add(shape(-1, 0, 0.012, 0, 0, 0.012, 0, 1, 0.012, 1, 0, 0.012, 0, 0, 0.012, 0, -1, 0.012), n);
  const fan = add(shape(0, -0.95, 0, 0.3, -1.4, 0, -0.3, -1.4, 0), n), stick = add(shape(-0.02, -1, 0.02, 0.02, -1, 0.02, 0, 1, 0.02, -1, -0.02, 0.02, 1, -0.02, 0.02, 0, 0.05, 0.02), n, new MeshBasicMaterial({ color: '#4a3420', side: DoubleSide }));
  all.forEach((k, i) => { body.setColorAt(i, c.set(PAPER[k.color % 8])); patch.setColorAt(i, c.set(PAPER[(k.color * 3 + 2) % 8])); fan.setColorAt(i, c.set(PAPER[(k.color * 3 + 2) % 8])); });
  const strings = add(new CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), n * PARTS);
  const flyers = add(new CapsuleGeometry(0.2, 0.9, 4, 8), ROOFTOPS.flyers.length, new MeshLambertMaterial() as never), heads = add(new SphereGeometry(0.15, 10, 8), ROOFTOPS.flyers.length, new MeshLambertMaterial({ color: '#8d5c3c' }) as never);
  ROOFTOPS.flyers.forEach(([a, b, z], i) => { flyers.setMatrixAt(i, m.makeTranslation(a + 0.4, b + 0.66, z)); flyers.setColorAt(i, c.set(PAPER[(i * 5) % 8])); heads.setMatrixAt(i, m.makeTranslation(a + 0.4, b + 1.5, z)); });
  const ring = new Mesh(new TorusGeometry(2.3, 0.1, 8, 44), new MeshBasicMaterial({ color: '#ff5a1f' })); root.add(ring); let time = 0;
  return {
    root,
    update(dt, camera) {
      time += dt;
      all.forEach((k, i) => {
        // The kite faces the wind and the hand that holds it, and leans back a little.
        dir.set(...k.hand).sub(k.pos); dir.y *= 0.3; dir.normalize(); x.crossVectors(up, dir).normalize(); y.crossVectors(dir, x); m.makeBasis(x, y, dir); q.setFromRotationMatrix(m);
        m.compose(k.pos, q, size.setScalar(1.25)); for (const o of [body, fan, stick]) o.setMatrixAt(i, m); patch.setMatrixAt(i, m);
        if (i === f.target) { ring.position.copy(k.pos); ring.quaternion.copy(q); }
        const near = i === f.close.i && f.close.far < FEST.warn * 2.4;
        for (let s = 0; s < PARTS; s++) {
          const a = k.line[s], b = k.line[s + 1]; dir.subVectors(b, a); const long = dir.length(); q.setFromUnitVectors(up, dir.divideScalar(long));
          // Never thinner than the eye can follow, however far away it is.
          at.addVectors(a, b).multiplyScalar(0.5); const wide = Math.max(near ? 0.035 : 0.014, at.distanceTo(camera.position) * (near ? 0.0024 : 0.0011));
          strings.setMatrixAt(i * PARTS + s, m.compose(a, q, size.set(wide, long, wide))); strings.setColorAt(i * PARTS + s, c.set(near ? '#ff1f3d' : i % 2 ? '#ffffff' : '#ff9ad0'));
        }
      });
      for (const o of [body, patch, fan, stick, strings]) o.instanceMatrix.needsUpdate = true; strings.instanceColor!.needsUpdate = true;
      ring.scale.setScalar(1 + 0.06 * Math.sin(time * 5)); (ring.material as MeshBasicMaterial).color.set(f.filming ? '#37e07a' : '#ff5a1f');
    },
    dispose: () => dispose(root),
  };
}

const id = (l: Level) => `kites-${l}`, NAMES: Record<Level, string> = { few: `${LEVELS.few} kites`, many: `${LEVELS.many} kites` };
let level: Level = 'few';
const play = (l: Level): Play => ({
  title: 'Kite festival', map: getMap('rooftops'), drone: 'trainer', mode: store.free.mode, time: 'day', wind: FEST.wind,
  flight: (d, emit) => new KiteFest(getMap('rooftops'), d, emit, l), view: (f) => view(f as KiteFest),
  done: (f) => { const n = (f as KiteFest).filmed; f.result!.best = n > 0 && recordScore(id(l), n); },
});
function page(host: ModeHost) {
  host.backdrop('rooftops'); const b = bestScore(id(level));
  host.shell(h('h2', {}, 'Kite festival'), h('p', {}, `It is festival day, and the sky over the old city is full of kites. Film the kite with the ring: stay ${FEST.near} to ${FEST.far} m away and keep it in the picture for ${FEST.hold} seconds. Then the next one is marked. You have three minutes.`),
    h('p', {}, 'Every kite hangs on a string down to a roof. The nearest string turns red, and you hear a beep that gets faster. Touch a string or a kite and you lose the drone. You have three drones.'),
    h('p', {}, 'Come from above, or from behind the kite. The string is always on the side of the wind.'),
    h('p', {}, 'Real kite string is called manjha. It is often coated with crushed glass, it injures birds and people every year, and it can bring down a drone. So never fly a real drone near kites.'),
    host.field('Kites', 'More kites, more strings.', host.seg(level, Object.entries(NAMES) as [Level, string][], (v) => { level = v; page(host); })), b !== null && h('p', { class: 'best' }, `Best: ${b} filmed`),
    h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => host.start(play(level)) }, 'Start'), h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
}
export const kites: Mode = {
  id: 'kites', title: 'Kite festival', about: 'Film the marked kites, and keep away from every string.', map: 'rooftops', page,
  note: () => { const best = (Object.keys(LEVELS) as Level[]).map((l) => bestScore(id(l))).filter((b) => b !== null); return best.length ? `Best: ${Math.max(...best)} filmed` : ''; },
};
