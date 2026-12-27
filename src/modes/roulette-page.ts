import { CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';
import { getMap } from '../sim/maps';
import { h } from '../ui/dom';
import { store } from '../store';
import { Roulette } from './roulette';
import { bestScore, recordScore } from './scores';
import type { Mode, ModeView, Play } from './types';

function view(f: Roulette): ModeView {
  const root = new Group(), tops = f.pads.map((p) => { const m = new Mesh(new CircleGeometry(p.r, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#8f8a7c' })); m.position.set(p.at[0], 0.03, p.at[2]); root.add(m); return m; });
  const beam = new Mesh(new CylinderGeometry(1.5, 1.5, 12, 32, 1, true), new MeshBasicMaterial({ color: '#37e07a', transparent: true, opacity: 0.32, side: DoubleSide, depthWrite: false })); root.add(beam);
  return {
    root,
    update() { tops.forEach((m, i) => m.material.color.set(i === f.target ? '#37e07a' : '#8f8a7c')); const c = f.pads[f.target]; beam.position.set(c.at[0], 6, c.at[2]); },
    dispose() { root.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
}
const play = (): Play => ({
  title: 'Landing roulette', map: getMap('field'), drone: 'trainer', mode: store.free.mode, time: 'day', wind: 0,
  flight: (d, emit) => new Roulette(getMap('field'), d, emit), view: (f) => view(f as Roulette),
  done: (f) => { f.result!.best = recordScore('roulette', (f as Roulette).landed); },
});
export const roulette: Mode = {
  id: 'roulette', title: 'Landing roulette', about: 'A random pad lights up. Land on it before the time runs out.', map: 'field',
  note: () => { const b = bestScore('roulette'); return b === null ? '' : `Best: ${b} pads`; },
  page(host) {
    host.backdrop('field');
    host.shell(h('h2', {}, 'Landing roulette'), h('p', {}, 'Six pads stand in a ring. One of them lights up. Touch down on it gently and the next one lights at once.'),
      h('p', {}, 'Each landing gives you more time, but a little less than the one before. A crash costs you the way back from the start.'),
      h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => host.start(play()) }, 'Start'), h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
  },
};
