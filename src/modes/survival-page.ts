import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry } from 'three';
import { store } from '../store';
import { getMap } from '../sim/maps';
import { h } from '../ui/dom';
import { beamOf, dispose, hoopOf, put, ringOf } from './draw';
import { bestScore, recordScore } from './scores';
import { RUN, Survival } from './survival';
import type { Mode, ModeView, Play } from './types';

function view(f: Survival): ModeView {
  const root = new Group(), hoop = hoopOf('#ff5a1f', RUN.ring), land = new Group(), pads = new Group(); let time = 0;
  land.add(beamOf('#37e07a', RUN.land, 9), put(ringOf('#37e07a', RUN.land), [0, 0.05, 0]));
  const stars = [0, 1, 2].map(() => new Mesh(new OctahedronGeometry(0.55), new MeshBasicMaterial({ color: '#ffd035' })));
  for (const c of f.map.chargers!) pads.add(put(beamOf('#4fc3ff', c.r, 14, 0.28), c.at));
  root.add(hoop, land, pads, ...stars);
  return {
    root,
    update(dt) {
      const t = f.task; time += dt; hoop.visible = t.kind === 'ring'; land.visible = t.kind === 'land'; pads.visible = f.drone.charge < 0.5;
      if (t.kind === 'ring') { put(hoop, t.at); hoop.rotation.y = (-t.heading * Math.PI) / 180; } else if (t.kind === 'land') put(land, t.at);
      stars.forEach((m, i) => { m.visible = t.kind === 'collect' && !t.got[i]; if (t.kind === 'collect') { put(m, t.items[i]); m.rotation.y = time * 2 + i; } });
    },
    dispose: () => dispose(root),
  };
}
const play = (): Play => ({
  title: 'Battery run', map: getMap('arena'), drone: 'trainer', mode: store.free.mode, time: 'dusk', wind: 0, battery: true,
  flight: (d, emit) => new Survival(getMap('arena'), d, emit), view: (f) => view(f as Survival),
  done: (f) => { const n = (f as Survival).tasks; f.result!.best = n > 0 && recordScore('survival', n); },
});
export const survival: Mode = {
  id: 'survival', title: 'Battery run', about: 'Small tasks, growing wind, and a battery that never stops draining. How long can you last?', map: 'arena',
  note: () => { const b = bestScore('survival'); return b === null ? '' : `Best: ${b} tasks`; },
  page(host) {
    host.backdrop('arena', 'dusk');
    host.shell(h('h2', {}, 'Battery run'), h('p', {}, 'Fly through a ring, land on a spot, collect three stars. When one task is done, the next one appears at once.'),
      h('p', {}, `After every ${RUN.step} tasks the wind grows. Each task also makes the battery a little weaker. Land on a blue pad and stop the motors to charge.`),
      h('p', {}, 'The run ends when the battery is empty, or after the third crash. A restart in the air counts as a crash.'),
      h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => host.start(play()) }, 'Start'), h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
  },
};
