import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { store } from '../store';
import { getMap } from '../sim/maps';
import { h } from '../ui/dom';
import { Delivery, MARKS, RUSH, STOPS } from './delivery';
import { beamOf, dispose, parcel, put, ringOf, Tag } from './draw';
import { bestScore, recordScore } from './scores';
import type { Mode, ModeView, Play } from './types';

function view(f: Delivery): ModeView {
  const root = new Group(), down = new Vector3(0, -1, 0), dir = new Vector3();
  const line = new Mesh(new CylinderGeometry(0.012, 0.012, 1, 6).translate(0, -0.5, 0), new MeshBasicMaterial({ color: '#1b2723' })); root.add(line);
  // One set of things for each letter: the parcel, a pillar where it waits, a ring where it goes, and the letter itself.
  const sets = MARKS.map(({ mark, color }) => { const s = { box: parcel(color), beam: beamOf(color, 1, 26), ring: ringOf(color, RUSH.ring), inner: ringOf('#fffaf0', RUSH.ring * 0.5), tag: new Tag(mark, color) }; root.add(s.box, s.beam, s.ring, s.inner, s.tag.root); return s; });
  const pads = f.map.chargers!.map((c) => { const b = beamOf('#4fc3ff', c.r, 14, 0.25); put(b, c.at); root.add(b); return b; });
  return {
    root,
    update(_, camera) {
      sets.forEach((s, i) => {
        const o = f.orders.find((q) => q.slot === i), mine = !!o && o === f.carrying, l = f.load;
        s.box.visible = !!o; s.beam.visible = s.tag.root.visible = !!o; s.ring.visible = s.inner.visible = mine;
        if (!o) return;
        const goal = mine ? STOPS[o.to].at : o.at; put(s.beam, goal); put(s.ring, goal, 0.06); put(s.inner, goal, 0.06);
        // Close to the ground the pillar would only be in the way.
        s.beam.visible = Math.hypot(f.drone.pos.x - goal[0], f.drone.pos.z - goal[2]) > 5; (s.beam.material as MeshBasicMaterial).opacity = o === (f.carrying ?? f.chosen) ? 0.42 : 0.18;
        put(s.tag.root, goal, 27); s.tag.root.visible = s.beam.visible && (mine || !f.carrying); s.tag.size(camera);
        if (mine && l) { s.box.position.copy(l.pos); s.box.quaternion.identity(); if (l.held) s.box.quaternion.setFromUnitVectors(down, dir.copy(l.pos).sub(f.drone.pos).normalize()); } else { put(s.box, o.at, 0.15); s.box.quaternion.identity(); }
      });
      line.visible = !!f.load?.held;
      if (f.load?.held) { dir.copy(f.load.pos).sub(f.drone.pos); line.position.copy(f.drone.pos); line.scale.y = Math.max(0.05, dir.length() - 0.15); line.quaternion.setFromUnitVectors(down, dir.normalize()); }
      for (const b of pads) b.visible = f.drone.charge < 0.4 && !f.drone.onGround;
    },
    dispose: () => dispose(root),
  };
}
const play = (): Play => ({
  title: 'Delivery rush', map: getMap('village'), drone: 'trainer', mode: store.free.mode, time: 'day', wind: 0, battery: true,
  flight: (d, emit) => new Delivery(getMap('village'), d, emit), view: (f) => view(f as Delivery),
  done: (f) => { const m = (f as Delivery).money; f.result!.best = m > 0 && recordScore('delivery', m); },
});
export const delivery: Mode = {
  id: 'delivery', title: 'Delivery rush', about: 'Orders keep coming. Choose, carry, and earn as much as you can in five minutes.', map: 'village',
  note: () => { const b = bestScore('delivery'); return b === null ? '' : `Best: Rs ${b}`; },
  page(host) {
    host.backdrop('village');
    host.shell(h('h2', {}, 'Delivery rush'), h('p', {}, 'Up to three orders are open at a time. Each one has a letter, its pay, and the seconds it still waits. Turn the drone towards an order to choose it.'),
      h('p', {}, 'Hold still 1 m above a parcel and the hook catches it. Lower it into the ring at the other end. A late parcel pays half.'),
      h('p', {}, `The battery is small. Land on a blue pad and stop the motors to charge. A crash, a restart or an empty battery costs Rs ${RUSH.fine}.`),
      h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => host.start(play()) }, 'Start'), h('button', { class: 'btn', onclick: () => host.home() }, 'Back')));
  },
};
