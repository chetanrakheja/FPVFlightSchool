import { Group, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry, Quaternion, Vector3 } from 'three';
import { getMap } from '../sim/maps';
import { ghostAt } from '../race/ghost';
import { GhostDrone } from '../render/ghost';
import { store } from '../store';
import { h } from '../ui/dom';
import { Copy, SHOWS, type Level, type Show } from './copy';
import { dispose } from './draw';
import { bestScore, recordScore } from './scores';
import type { Mode, ModeHost, ModeView, Play } from './types';

const GAP = 4;
function view(f: Copy): ModeView {
  const root = new Group(), ghost = new GhostDrone(), path = f.track.path, n = Math.floor((path.length - 1) / GAP) + 1, dots = new InstancedMesh(new SphereGeometry(0.035, 8, 6), new MeshBasicMaterial({ color: '#ff2fa8', transparent: true, opacity: 0.6 }), n), m = new Matrix4(), p = new Vector3(), q = new Quaternion();
  for (let i = 0; i < n; i++) dots.setMatrixAt(i, m.makeTranslation(path[i * GAP])); dots.frustumCulled = false; root.add(dots, ghost.root);
  return {
    root,
    update(_dt, camera) {
      // The way behind the pilot during the show, and the whole way when flying with help.
      const watch = f.phase === 'watch'; dots.visible = watch || f.help; dots.count = watch ? Math.max(0, Math.min(n, Math.floor((f.seen * 10) / GAP))) : n;
      if (!watch && f.help && f.started && ghostAt(f.track.ghost, Math.min(f.track.ghost.time, f.clock), p, q)) ghost.show(p, q, camera); else ghost.hide();
    },
    dispose() { ghost.dispose(); dispose(root); },
  };
}

const key = (s: Show, help: boolean) => `copy-${s.id}${help ? '-help' : ''}`, NAMES: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
let help = true;
const play = (s: Show, h: boolean): Play => ({
  title: `Copy: ${s.name}`, map: getMap(s.map), drone: 'trainer', mode: store.free.mode, time: 'day', wind: 0,
  flight: (d, emit) => new Copy(getMap(s.map), d, emit, s, h), view: (f) => view(f as Copy),
  done: (f) => { const n = (f as Copy).score; f.result!.best = n > 0 && recordScore(key(s, h), n); },
});
function page(host: ModeHost) {
  host.backdrop('field');
  host.shell(h('h2', {}, 'Copy the pilot'), h('p', {}, 'Watch a short flight. Then fly the same way, at the same speed. You get points for the same place and for the same time.'),
    h('p', {}, 'In the easy flights a see-through drone can fly in front of you. In the medium ones you read the next move. In the hard ones you need your memory.'),
    host.field('Help in easy flights', 'The see-through drone and its way. Best points are kept apart.', host.seg(help ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], (v) => { help = v === 'on'; page(host); })),
    ...(Object.keys(NAMES) as Level[]).map((l) => h('section', { class: 'module' }, h('h3', {}, NAMES[l]), h('div', { class: 'copies' }, SHOWS.filter((s) => s.level === l).map((s) => {
      const own = help && l === 'easy', b = bestScore(key(s, own)); return h('button', { class: 'lesson copy', onclick: () => host.start(play(s, own)) }, h('span', {}, h('b', {}, s.name), h('span', { class: 'goal' }, s.about)), h('span', { class: 'best' }, b === null ? 'Fly' : `Best: ${b}`));
    })))),
    h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
}
export const copy: Mode = {
  id: 'copy', title: 'Copy the pilot', about: 'Watch a short flight, then repeat it: same places, same times.', map: 'field', page,
  note: () => { const done = SHOWS.filter((s) => bestScore(key(s, false)) !== null || bestScore(key(s, true)) !== null).length; return done ? `Flown: ${done} of ${SHOWS.length}` : ''; },
};
