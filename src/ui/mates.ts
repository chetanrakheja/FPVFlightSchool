import { Quaternion, Vector3, type Camera, type Scene } from 'three';
import { finished, places, total, type Room } from '../friends/room';
import { GhostDrone } from '../render/ghost';
import { h } from './dom';
import { COLORS, raceTime } from './friends';

/** Friends in flight: their drones in the scene, the list with the places, and the countdown. */
export class Mates {
  readonly list = h('div', { class: 'mates' }); readonly count = h('div', { class: 'count', role: 'status' });
  private readonly drones = new Map<number, { ghost: GhostDrone; look: string }>(); private readonly p = new Vector3(); private readonly q = new Quaternion();
  private sent = -Infinity; private shown = ''; private last = -1;
  constructor(readonly room: Room, private readonly scene: Scene, private readonly beep: (n: number[]) => void) {}

  /** Our own place, about 20 times a second. */
  send(now: number, pos: Vector3, q: Quaternion, crashed: boolean) { if (now - this.sent < 47) return; this.sent = now; this.room.here(pos, q, crashed); }
  /** Milliseconds since the start of the race. After our finish it stands still. */
  get time() { const r = this.room, s = r.self; return s && finished(s, r.plan) ? s.at : Math.max(0, performance.now() - r.goAt); }
  get done() { return this.room.plan.mode === 'race' && this.room.passes >= total(this.room.plan); }

  draw(now: number, camera: Camera) {
    const r = this.room;
    for (const [id, d] of this.drones) if (!r.others.some((p) => p.id === id)) { d.ghost.dispose(); this.drones.delete(id); }
    for (const p of r.others) {
      const look = `${p.name}|${p.drone}`; let d = this.drones.get(p.id);
      if (d && d.look !== look) { d.ghost.dispose(); d = undefined; }
      if (!d) { d = { look, ghost: new GhostDrone({ color: COLORS[p.id], name: p.name, small: p.drone === 'whoop' }) }; this.drones.set(p.id, d); this.scene.add(d.ghost.root); }
      const s = r.seen.get(p.id); if (p.flying && s?.path.at(now, this.p, this.q)) d.ghost.show(this.p, this.q, camera); else d.ghost.hide();
    }
  }
  /** "gate 4", and which lap when there is more than one. */
  private next(passes: number) { const n = this.room.plan.course!.gates.length, lap = Math.max(1, Math.ceil(passes / n)); return `${this.room.plan.laps > 1 ? `lap ${lap}, ` : ''}gate ${(passes % n) + 1}`; }
  text(now: number, armed: boolean, arm: string) {
    const r = this.room, race = r.plan.mode === 'race', wait = r.phase === 'fly' && race && !r.over ? r.goAt - now : -1e9, n = Math.ceil(wait / 1000), big = wait > 0 ? String(n) : wait > -1200 ? 'GO' : '';
    if (n !== this.last && wait > 0) { this.last = n; this.beep([520]); } if (big === 'GO' && this.last !== 0) { this.last = 0; this.beep([1040]); }
    const tip = wait > 0 ? (armed ? 'Get ready. Wait for GO.' : arm) : '', key = `${big}|${tip}`; if (this.count.dataset.k !== key) { this.count.dataset.k = key; this.count.replaceChildren(...(big ? [h('b', {}, big), h('span', {}, tip)] : [])); }
    const close = r.closesAt === null ? '' : `Ends in ${Math.max(0, Math.ceil((r.closesAt - now) / 1000))} s`;
    const rows = r.over ? [] : (race ? places(r.people) : r.others).map((p) => [p.id, p.name, race ? (finished(p, r.plan) ? raceTime(p.at) : p.flying ? this.next(p.passes) : 'out') : p.flying ? '' : 'in the room', p.weak] as const);
    const k = JSON.stringify([rows, close]); if (k === this.shown) return; this.shown = k;
    this.list.replaceChildren(...rows.map(([id, name, what, weak], i) => h('div', { class: id === r.me ? 'me' : '' }, race && h('b', {}, String(i + 1)), h('i', { style: `background:${COLORS[id]}` }), h('span', {}, name), h('em', {}, weak ? 'lost?' : what))), ...(close ? [h('small', {}, close)] : []));
  }
  dispose() { for (const d of this.drones.values()) d.ghost.dispose(); this.drones.clear(); }
}
