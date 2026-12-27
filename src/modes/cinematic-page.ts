import { Group, InstancedMesh, Matrix4, SphereGeometry } from 'three';
import { getMap } from '../sim/maps';
import { h } from '../ui/dom';
import { Cinematic, CRASH } from './cinematic';
import { dispose, flat, hoopOf, put, Tag } from './draw';
import { FILMS, type Film } from './films';
import { bestScore, recordScore } from './scores';
import type { Mode, ModeView, Play } from './types';

const key = (f: Film) => `cinematic-${f.id}`;
function view(f: Cinematic): ModeView {
  const root = new Group(), hoop = hoopOf('#37e07a', 1.5, 0.07), tag = new Tag('START', '#37e07a'), m = new Matrix4(), most = Math.max(...f.film.shots.map((s) => s.path.length));
  const dots = new InstancedMesh(new SphereGeometry(0.09, 10, 8), flat('#ffcf5a', 0.75), most); dots.frustumCulled = false; root.add(hoop, tag.root, dots);
  return {
    root,
    update(_, camera) {
      const { path } = f.shot, go = f.stage === 'go'; let n = 0;
      hoop.visible = tag.root.visible = go; put(hoop, path[0]); hoop.quaternion.copy(camera.quaternion); put(tag.root, path[0], 2.4); tag.size(camera);
      // The line to fly along. Dots close to the camera would only spoil the picture.
      if (f.stage !== 'cut') path.forEach((p, i) => { if (i > f.point && i % 2 === 0 && Math.hypot(p[0] - camera.position.x, p[1] - camera.position.y, p[2] - camera.position.z) > 3) dots.setMatrixAt(n++, m.makeTranslation(...p)); });
      dots.count = n; dots.instanceMatrix.needsUpdate = true;
    },
    dispose: () => { dots.dispose(); dispose(root); },
  };
}
const play = (film: Film): Play => ({
  title: film.name, map: getMap(film.map), drone: 'camera', mode: 'angle', time: film.time, wind: 0, camera: 'fpv',
  flight: (d, emit) => new Cinematic(film, d, emit), view: (f) => view(f as Cinematic),
  done: (f) => { f.result!.best = recordScore(key(film), (f as Cinematic).score); },
});
export const cinematic: Mode = {
  id: 'cinematic', title: 'Cinematic', about: 'Make short films with a camera drone. Smooth hands win.', map: 'harbour',
  note: () => { const n = FILMS.filter((f) => bestScore(key(f)) !== null).length; return n ? `Finished: ${n} of ${FILMS.length} films` : ''; },
  page(host) {
    host.backdrop('harbour');
    host.shell(h('h2', {}, 'Cinematic'), h('p', {}, 'Each film has three shots: a slow reveal, a fly-past at one height, and a circle. Fly to the start ring, put the subject in the small box and hold still. Then the camera rolls.'),
      h('p', {}, `The camera drone stays where it is when you let go of the sticks. You also tilt its camera while you fly. Points are for smooth sticks, smooth movement, the subject in the picture and one steady speed. Restart gives you a new take for free. A crash during a shot costs ${CRASH} points.`),
      h('div', { class: 'maps' }, FILMS.map((f) => { const b = bestScore(key(f)); return h('button', { class: 'map', onclick: () => host.start(play(f)) }, h('img', { src: host.picture(f.map), alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, f.name), f.about, h('span', { class: 'best' }, b === null ? 'Not filmed yet' : `Best: ${b} of 100 points`))); })),
      h('p', { class: 'small muted' }, 'With a radio, the middle of the throttle keeps the height. Choose a spare knob or switch for the camera in the controller setup, or use Q and Z on the keyboard.'),
      h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
  },
};
