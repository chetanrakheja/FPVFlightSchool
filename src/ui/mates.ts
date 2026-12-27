import { Quaternion, Vector3, type Camera, type Scene } from 'three';
import { finished, places, total, type Room } from '../friends/room';
import { GhostDrone } from '../render/ghost';
import { h } from './dom';
import { tagPlaces } from '../friends/tag';
import type { Look } from '../lessons/types';
import { COLORS, IT, raceTime, tagTime } from './friends';

/** Friends in flight: their drones in the scene, the list with the places, and the countdown. */
export class Mates {
  readonly list = h('div', { class: 'mates' }); readonly count = h('div', { class: 'count', role: 'status' });
  private readonly drones = new Map<number, { ghost: GhostDrone; look: string }>(); private readonly p = new Vector3(); private readonly q = new Quaternion();
  /** In tag: who to fly to, or who to keep away from. */
  mark: Look | null = null;
  private sent = -Infinity; private shown = ''; private last = -1;
  constructor(readonly room: Room, private readonly scene: Scene, private readonly beep: (n: number[]) => void) {}

  /** Our own place, about 20 times a second. */
  private readonly own = new Vector3();
  send(now: number, pos: Vector3, q: Quaternion, crashed: boolean) { this.own.copy(pos); if (now - this.sent < 47) return; this.sent = now; this.room.here(pos, q, crashed); }
  /** Milliseconds since the start of the race. After our finish it stands still. */
  get time() { const r = this.room, s = r.self; return s && finished(s, r.plan) ? s.at : Math.max(0, performance.now() - r.goAt); }
  get done() { return this.room.plan.mode === 'race' && this.room.passes >= total(this.room.plan); }

  draw(now: number, camera: Camera) {
    const r = this.room;
    for (const [id, d] of this.drones) if (!r.others.some((p) => p.id === id)) { d.ghost.dispose(); this.drones.delete(id); }
    const tag = r.phase === 'fly' ? r.tag : null; this.mark = null; let near = Infinity;
    for (const p of r.others) {
      const it = tag?.it === p.id, look = `${p.name}|${p.drone}|${it}`; let d = this.drones.get(p.id);
      if (d && d.look !== look) { d.ghost.dispose(); d = undefined; }
      if (!d) { d = { look, ghost: new GhostDrone({ color: it ? IT : COLORS[p.id], name: it ? `${p.name}: it` : p.name, small: p.drone === 'whoop' }) }; this.drones.set(p.id, d); this.scene.add(d.ghost.root); }
      const s = r.seen.get(p.id); if (p.flying && s?.path.at(now, this.p, this.q)) {
        d.ghost.show(this.p, this.q, camera); const far = this.p.distanceTo(this.own);
        if (tag && (it || (tag.it === r.me && far < near))) { near = far; this.mark = { at: this.p.toArray(), name: p.name, color: it ? IT : COLORS[p.id] }; }
      } else d.ghost.hide();
    }
  }
  /** "gate 4", and which lap when there is more than one. */
  private next(passes: number) { const n = this.room.plan.course!.gates.length, lap = Math.max(1, Math.ceil(passes / n)); return `${this.room.plan.laps > 1 ? `lap ${lap}, ` : ''}gate ${(passes % n) + 1}`; }
  text(now: number, armed: boolean, arm: string) {
    const r = this.room, race = r.plan.mode === 'race', tag = r.plan.mode === 'tag' && !r.over ? r.tag : null, wait = r.phase === 'fly' && r.plan.mode !== 'free' && !r.over ? r.goAt - now : -1e9, n = Math.ceil(wait / 1000), big = wait > 0 ? String(n) : wait > -1200 ? 'GO' : '';
    if (n !== this.last && wait > 0) { this.last = n; this.beep([520]); } if (big === 'GO' && this.last !== 0) { this.last = 0; this.beep([1040]); }
    const first = !tag ? '' : tag.it === r.me ? 'You are "it" first. ' : `${r.people.find((p) => p.id === tag.it)?.name ?? ''} is "it" first. `, tip = wait > 0 ? first + (armed ? 'Get ready. Wait for GO.' : arm) : '', key = `${big}|${tip}`; if (this.count.dataset.k !== key) { this.count.dataset.k = key; this.count.replaceChildren(...(big ? [h('b', {}, big), h('span', {}, tip)] : [])); }
    const left = r.closesAt === null ? 0 : Math.max(0, Math.ceil((Math.min(r.closesAt - now, r.closesAt - r.goAt)) / 1000)), close = r.closesAt === null ? '' : tag ? `Time ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `Ends in ${Math.max(0, Math.ceil((r.closesAt - now) / 1000))} s`;
    const rows = r.over ? [] : tag ? tagPlaces(r.people, tag, r.tagPassed).map((p) => [p.id, tag.it === p.id ? `${p.name}: it` : p.name, tag.out.includes(p.id) ? 'out' : tagTime(r.itTime(p.id)), p.weak] as const) : (race ? places(r.people) : r.others).map((p) => [p.id, p.name, race ? (finished(p, r.plan) ? raceTime(p.at) : p.flying ? this.next(p.passes) : 'out') : p.flying ? '' : 'in the room', p.weak] as const);
    const k = JSON.stringify([rows, close, tag?.it]); if (k === this.shown) return; this.shown = k;
    this.list.replaceChildren(...rows.map(([id, name, what, weak], i) => h('div', { class: `${id === r.me ? 'me' : ''} ${tag?.it === id ? 'it' : ''}` }, (race || tag) && h('b', {}, String(i + 1)), h('i', { style: `background:${COLORS[id]}` }), h('span', {}, name), h('em', {}, weak ? 'lost?' : what))), ...(close ? [h('small', {}, close)] : []));
  }
  dispose() { for (const d of this.drones.values()) d.ghost.dispose(); this.drones.clear(); }
}
