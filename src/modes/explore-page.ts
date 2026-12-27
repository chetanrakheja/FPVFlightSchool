import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry, SphereGeometry } from 'three';
import { suits } from '../race/course';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { save, store } from '../store';
import { h } from '../ui/dom';
import { dispose, flat, put } from './draw';
import { Explore } from './explore';
import { PLACES } from './places';
import type { Mode, ModeHost, ModeView, Play } from './types';

const maps = () => MAP_IDS.filter((id) => PLACES[id]?.length);
/** Ids of the places found, for each map. */
const saved = () => { const s = store.modes.explore; return (s && typeof s === 'object' ? s : {}) as Record<string, string[]>; };
const found = (id: string) => { const s = saved()[id]; return Array.isArray(s) ? PLACES[id].filter((p) => s.includes(p.id)).map((p) => p.id) : []; };
function keep(map: string, id: string) { const f = found(map); if (f.includes(id)) return; store.modes.explore = { ...saved(), [map]: [...f, id] }; save(); }

function view(f: Explore): ModeView {
  const root = new Group(), k = f.reach > 1 ? 1 : 0.35; let time = 0;
  const gems = f.places.map((p) => { const g = new Group(); g.add(new Mesh(new OctahedronGeometry(0.42 * k), new MeshBasicMaterial({ color: '#ffd035' })), new Mesh(new SphereGeometry(0.75 * k, 20, 14), flat('#fff1a8', 0.22))); put(g, p.at); root.add(g); return g; });
  return { root, update(dt) { time += dt; gems.forEach((g, i) => { g.visible = !f.got[i]; g.rotation.y = time * 1.6 + i; g.scale.setScalar(1 + 0.08 * Math.sin(time * 3 + i)); }); }, dispose: () => dispose(root) };
}
function play(id: MapId): Play {
  const map = getMap(id), places = PLACES[id];
  return {
    title: `Explore: ${map.name}`, map, drone: suits(map) ?? 'trainer', mode: store.free.mode, time: 'day', wind: 0,
    // A map that is complete can be searched again. What was found stays counted.
    flight: (d, emit) => { const f = found(id); return new Explore(map, places, d, emit, f.length < places.length ? f : [], (p) => keep(id, p)); },
    view: (f) => view(f as Explore),
  };
}
function page(host: ModeHost) {
  host.backdrop('valley');
  host.shell(h('h2', {}, 'Explore'), h('p', {}, 'Five golden stones are hidden on every map. Take your time: there is no clock. Read the hint, look around, and fly into a stone to collect it.'),
    h('p', {}, 'What you find is kept, so you can leave and come back.'),
    h('div', { class: 'maps' }, maps().map((id) => h('button', { class: 'map', onclick: () => host.start(play(id)) }, h('img', { src: host.picture(id), alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, getMap(id).name), h('span', { class: 'best' }, `${found(id).length} of ${PLACES[id].length} found`))))),
    h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
}
export const explore: Mode = {
  id: 'explore', title: 'Explore', about: 'Hidden stones on every map. No clock, only hints.', map: 'valley', page,
  note: () => { const all = maps(), n = all.reduce((s, id) => s + found(id).length, 0); return n ? `Found: ${n} of ${all.reduce((s, id) => s + PLACES[id].length, 0)}` : ''; },
};
