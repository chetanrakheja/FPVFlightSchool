import { Group, type Mesh, type MeshBasicMaterial } from 'three';
import { store } from '../store';
import { h } from '../ui/dom';
import { dispose, frameOf } from './draw';
import { POINTS, Precision } from './precision';
import { bestScore, recordScore } from './scores';
import { TIGHT, tightMap, type Tight } from './tight';
import type { Mode, ModeView, Play } from './types';

const key = (t: Tight) => `precision-${t.id}`;
function view(f: Precision): ModeView {
  const root = new Group(), frames = f.course.gates.map((g) => { const o = frameOf(g, '#fffaf0'); root.add(o); return o; });
  return {
    root,
    update() { frames.forEach((o, i) => { o.visible = i >= f.gate && i < f.gate + 2; const m = (o.children[0] as Mesh).material as MeshBasicMaterial; m.color.set(i === f.gate ? '#37e07a' : '#fffaf0'); m.opacity = i === f.gate ? 0.95 : 0.4; }); },
    dispose: () => dispose(root),
  };
}
const play = (t: Tight): Play => ({
  title: t.name, map: tightMap(t), drone: t.drone, mode: store.free.mode, time: 'day', wind: 0,
  flight: (d, emit) => new Precision(t, d, emit), view: (f) => view(f as Precision),
  done: (f) => { const p = f as Precision; if (p.finished) p.result!.best = recordScore(key(t), p.points); },
});
export const precision: Mode = {
  id: 'precision', title: 'Precision', about: 'Pipes, windows, carriages and a house. Touch nothing.', map: 'house',
  note: () => { const n = TIGHT.filter((t) => bestScore(key(t)) !== null).length; return n ? `Finished: ${n} of ${TIGHT.length} courses` : ''; },
  page(host) {
    host.backdrop('house');
    host.shell(h('h2', {}, 'Precision'), h('p', {}, `Fly through every opening in order. The next one is green. You start with ${POINTS.full} points. Each touch costs ${POINTS.touch}, each second costs ${POINTS.second}. A crash ends the run.`),
      h('div', { class: 'maps' }, TIGHT.map((t) => { const b = bestScore(key(t)); return h('button', { class: 'map', onclick: () => host.start(play(t)) }, h('img', { src: host.picture(t.map), alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, t.name), t.about, h('span', { class: 'best' }, b === null ? 'Not finished yet' : `Best: ${b} points`))); })),
      h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
  },
};
