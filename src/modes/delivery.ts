import { Vector3 } from 'three';
import type { FreeEvent } from '../race/free';
import type { Drone } from '../sim/drone';
import { Load } from '../sim/load';
import { headingVec, seeded, type MapDef, type V3 } from '../sim/world';
import { ModeFlight } from './types';

/** Places that send and receive parcels. Open ground, or an open roof, with free air above. */
export const STOPS: { name: string; at: V3 }[] = [
  { name: 'clinic', at: [-9, 0, 0] }, { name: 'health post', at: [98, 0, -90] }, { name: 'school roof', at: [-45, 7, -62] }, { name: 'water tower', at: [-90, 0, -34] },
  { name: 'pond', at: [96, 0, -36] }, { name: 'temple', at: [45, 0, -70] }, { name: 'bus stop', at: [0, 0, -124] }, { name: 'market', at: [-60, 0, -90] },
];
export const MARKS = [{ mark: 'A', color: '#ffc52e' }, { mark: 'B', color: '#58c4ff' }, { mark: 'C', color: '#ff8fc8' }];
export interface Order { slot: number; from: number; to: number; pay: number; left: number; /** Where the parcel is now. */ at: V3 }

export const RUSH = { time: 300, ring: 2.2, fine: 20, every: 16, minutes: 1.7 };

/** Delivery rush: orders keep coming. The pilot takes one, brings it, and is paid. The battery is small, so charging is part of the plan. */
export class Delivery extends ModeFlight {
  orders: Order[] = []; carrying: Order | null = null; chosen: Order | null = null;
  load: Load | null = null;
  money = 0; delivered = 0; late = 0; left = RUSH.time;
  private let = 0; private near = 0; private next = 0; private note = ''; private noteFor = 0;
  private readonly r: () => number; private readonly v = new Vector3();

  constructor(map: MapDef, drone: Drone, emit?: (e: FreeEvent) => void, seed = Date.now()) {
    super(map, drone, emit);
    drone.spec = { ...drone.spec, hoverMinutes: RUSH.minutes };
    this.r = seeded(seed); this.add(0); this.add();
  }
  /** Back at the helipad: the parcel is where it was fetched, and the battery is as empty as it was. */
  override reset() {
    const d = this.drone, started = this.started, charge = d.charge, crashed = d.crashed;
    super.reset(); if (!started) return;
    d.charge = charge; if (!crashed) this.fine('Back to the helipad.');
  }
  override crashed() { this.fine('Crash!'); }
  private fine(why: string) {
    const lost = Math.min(RUSH.fine, this.money), o = this.carrying; this.money -= lost;
    this.say(`${why}${lost ? ` It cost Rs ${lost}.` : ''}${o ? ' The parcel is back at its start.' : ''}`);
    if (o) o.at = STOPS[o.from].at; this.drop(); this.sound('bad');
  }
  private drop() { this.carrying = this.load = this.drone.load = null; this.let = this.near = 0; }
  private say(t: string) { this.note = t; this.noteFor = 4; }

  private add(from?: number) {
    const slot = MARKS.findIndex((_, i) => !this.orders.some((o) => o.slot === i)); if (slot < 0) return;
    const used = new Set(this.orders.flatMap((o) => [o.from, o.to])), free = STOPS.map((_, i) => i).filter((i) => !used.has(i) && i !== from);
    const take = () => free.splice(Math.floor(this.r() * free.length), 1)[0], a = from ?? take(), b = take();
    const far = Math.hypot(STOPS[a].at[0] - STOPS[b].at[0], STOPS[a].at[2] - STOPS[b].at[2]), rush = this.r() < 0.3;
    // A rush order pays more and waits less.
    this.orders.push({ slot, from: a, to: b, pay: Math.round((15 + far * 0.35) * (rush ? 1.6 : 1) / 5) * 5, left: (rush ? 45 : 75) + far * 0.5 + this.r() * 20, at: STOPS[a].at });
    this.next = RUSH.every;
  }
  /** The order the nose points at. Turning the drone is the choice, so it works with every kind of controller. */
  private choose() {
    const p = this.drone.pos, f = headingVec(this.drone.heading, this.v); let best = Infinity, pick: Order | null = null;
    for (const o of this.orders) {
      const x = o.at[0] - p.x, z = o.at[2] - p.z, far = Math.hypot(x, z) || 1, off = far < 8 ? -1 : Math.acos(Math.max(-1, Math.min(1, (x * f.x + z * f.z) / far))) - (o === this.chosen ? 0.4 : 0);
      if (off < best) { best = off; pick = o; }
    }
    this.chosen = pick;
  }
  override release() { if (!this.canRelease || !this.load?.held) return; this.load.release(); this.let = 0.001; this.sound('tick'); }

  update(dt: number) {
    const d = this.drone;
    if (this.started) {
      this.left -= dt; this.next -= dt; this.noteFor -= dt;
      if (this.next <= 0) this.add();
      for (const o of this.orders) o.left -= dt;
      if (this.orders.some((o) => o.left <= 0 && o !== this.carrying)) { this.orders = this.orders.filter((o) => o.left > 0 || o === this.carrying); this.say('An order was too old and is gone.'); this.sound('bad'); }
      if (!this.orders.length) this.add();
    }
    if (d.charge <= 0 && !d.crashed && !d.onGround) { this.reset(); this.say('The battery was empty. Charge it here first.'); }
    if (this.carrying) this.bring(dt); else { this.choose(); this.fetch(dt); }
    this.show();
    if (this.left <= 0) this.result = { title: 'Time is up', rows: [['Money earned', `Rs ${this.money}`], ['Parcels delivered', String(this.delivered)], ['Of these, late', String(this.late)], ['Crashes', String(this.crashes)]] };
  }
  private fetch(dt: number) {
    const d = this.drone, o = this.chosen; this.canRelease = this.lookDown = false; this.goal = null;
    if (!o) return;
    const [x, y, z] = o.at, off = Math.hypot(d.pos.x - x, d.pos.z - z), up = d.pos.y - y - Load.R;
    this.goal = { at: [x, y + 1, z], r: 1, tall: 0.5, label: `${MARKS[o.slot].mark} ${off.toFixed(0)} m`, color: MARKS[o.slot].color };
    this.lookDown = off < 8;
    this.text = off < 5 ? (up > 1.4 ? 'Go down slowly, to 1 m above the parcel.' : 'Hold still over the parcel. The hook catches it.') : `Order ${MARKS[o.slot].mark}: from the ${STOPS[o.from].name} to the ${STOPS[o.to].name}. Turn to choose another.`;
    this.near = d.armed && !d.crashed && !d.onGround && off < 1 && up > 0.2 && up < 1.4 && d.speed < 1.3 ? this.near + dt : 0;
    if (this.near < 0.5) return;
    this.load = d.load = new Load({ what: 'parcel', name: 'parcel', grams: 150 }); this.load.place(x, y, z); this.load.held = true;
    this.carrying = o; this.near = 0; this.sound('good');
  }
  private bring(dt: number) {
    const d = this.drone, o = this.carrying!, l = this.load!, [x, y, z] = STOPS[o.to].at, off = Math.hypot(l.pos.x - x, l.pos.z - z), above = l.pos.y - Load.R - y, far = Math.hypot(d.pos.x - x, d.pos.z - z);
    if (this.let) return this.falling(dt, off, above);
    this.goal = { at: [x, y + 2, z], r: RUSH.ring * 0.7, tall: 1, label: `${MARKS[o.slot].mark} ${far.toFixed(0)} m`, color: MARKS[o.slot].color };
    this.lookDown = this.canRelease = far < 8;
    this.text = far > 8 ? `Bring it to the ${STOPS[o.to].name}. Stay above the houses.` : above > 1.5 ? 'Lower the parcel into the ring.' : 'Hold still: {release}.';
    this.near = !d.onGround && off < RUSH.ring * 0.85 && above > -0.1 && above < 1.5 && d.speed < 1.1 ? this.near + dt : 0;
    if (this.near > 1.2) this.release();
  }
  private falling(dt: number, off: number, above: number) {
    const o = this.carrying!, l = this.load!; this.let += dt; this.canRelease = false; this.text = 'Let go. Watch it land.';
    if ((!l.resting || l.vel.length() > 0.4) && this.let < 6) return;
    if (l.impact > 6) { this.orders = this.orders.filter((q) => q !== o); this.say('It fell too hard and broke. Let go from lower down.'); this.sound('bad'); }
    else if (off > RUSH.ring || Math.abs(above) > 0.6) { o.at = [l.pos.x, l.pos.y - Load.R, l.pos.z]; this.say('Outside the ring. Pick it up again.'); this.sound('bad'); }
    else {
      const late = o.left <= 0, pay = late ? Math.round(o.pay / 2) : o.pay; this.money += pay; this.delivered++; if (late) this.late++;
      this.orders = this.orders.filter((q) => q !== o); this.say(late ? `Late, so only half: Rs ${pay}.` : `Delivered! Rs ${pay}.`); this.sound('great');
    }
    this.drop();
  }
  private show() {
    const d = this.drone, s = Math.max(0, Math.ceil(this.left));
    this.status = `Rs ${this.money}   Time ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}   Battery ${Math.round(d.charge * 100)}%`;
    this.progress = Math.max(0, this.left / RUSH.time);
    this.chips = this.orders.map((o) => ({ ...MARKS[o.slot], text: `Rs ${o.pay} ${o.left > 0 ? `${Math.ceil(o.left)} s` : 'late'}`, on: o === (this.carrying ?? this.chosen) }));
    if (!this.started) this.text = '{Arm}, then {t+}. Turn towards an order to choose it.';
    else if (d.charging) this.text = d.charge > 0.95 ? 'Full. {Arm} and go.' : 'Charging. {Arm} when you have enough.';
    else if (this.noteFor > 0) this.text = this.note;
    else if (d.charge < 0.25 && !d.onGround) this.text = 'Battery low. Land on a blue pad and stop the motors.';
  }
}
