import { Vector3 } from 'three';
import type { FreeEvent } from '../race/free';
import type { Drone } from '../sim/drone';
import { Kites } from '../sim/kites';
import { headingVec, seeded, type MapDef } from '../sim/world';
import { ModeFlight } from './types';

export const FEST = { time: 180, near: 3, far: 9, hold: 2, angle: 40, lives: 3, warn: 5, own: 2, wind: 3 };
/** Kites in the sky for each level. */
export const LEVELS = { few: 14, many: 26 };
export type Level = keyof typeof LEVELS;

/** Kite festival: film the marked kites from close by. A touch of any string ends the flight, and the third time ends the game. */
export class KiteFest extends ModeFlight {
  readonly kites: Kites;
  /** The kite to film now. */
  target = 0; filmed = 0; left = FEST.time;
  /** 0..1 of the film of this kite. */
  film = 0; filming = false;
  /** The nearest string: number of its kite, distance, and where it is. */
  readonly close = { i: -1, far: Infinity, at: new Vector3() };
  private cut = false; private note = ''; private noteFor = 0; private beep = 0;
  private readonly r: () => number; private readonly f = new Vector3();
  constructor(map: MapDef, drone: Drone, emit?: (e: FreeEvent) => void, readonly level: Level = 'few', seed = Date.now()) {
    super(map, drone, emit);
    // The same wind that pushes the drone holds up the kites.
    this.kites = new Kites(LEVELS[level], (Math.atan2(drone.wind.x || 0.85, -(drone.wind.z || 0.5)) * 180) / Math.PI);
    this.r = seeded(seed); this.next(-1);
  }
  /** One of the nearer kites, but never the same again. */
  private next(last: number) {
    const p = this.drone.pos, list = this.kites.all.map((k, i) => ({ i, far: k.pos.distanceTo(p) })).filter((k) => k.i !== last && k.far > 12).sort((a, b) => a.far - b.far);
    this.target = list[Math.floor(this.r() * Math.min(6, list.length))].i; this.film = 0;
  }
  private say(t: string, sec = 3) { this.note = t; this.noteFor = sec; }
  override crashed() {
    const left = FEST.lives - this.crashes;
    this.say(`${this.cut ? 'A kite string cut a propeller.' : 'Crash.'} ${left > 1 ? `${left} drones left.` : left ? 'This is your last drone.' : ''}`, 4); this.cut = false; this.film = 0; this.sound('bad');
  }
  update(dt: number) {
    const d = this.drone, k = this.kites.all[this.target]; this.kites.update(dt); this.noteFor -= dt;
    if (this.started) this.left -= dt;
    const { i, far } = this.kites.nearest(d.pos, this.close.at); this.close.i = i; this.close.far = far;
    if (!d.crashed && far < d.spec.radius + 0.04) { this.cut = true; d.crashed = true; d.disarm(); d.omega.set(4, 9, 3); }
    const x = k.pos.x - d.pos.x, y = k.pos.y - d.pos.y, z = k.pos.z - d.pos.z, flat = Math.hypot(x, z), away = Math.hypot(flat, y), f = headingVec(d.heading, this.f);
    const turn = (Math.atan2(-x * f.z + z * f.x, x * f.x + z * f.z) * 180) / Math.PI, inView = Math.abs(turn) < FEST.angle && Math.abs(y) < flat * 1.2 + 0.5;
    this.filming = !d.crashed && !d.onGround && away > FEST.near && away < FEST.far && inView;
    this.film = Math.max(0, Math.min(1, this.film + (this.filming ? dt : -dt * 0.4) / FEST.hold));
    if (this.film >= 1) { this.filmed++; this.sound('great'); this.say('Got it! On to the next one.', 2); this.next(this.target); }
    // The string of the marked kite is always close while it is being filmed, so it warns later.
    const danger = far < (i === this.target ? FEST.own : FEST.warn) && !d.crashed && this.started; this.beep -= dt;
    if (danger && this.beep <= 0) { this.sound('tick'); this.beep = 0.25 + far * 0.14; }
    this.goal = { at: k.pos.toArray(), r: FEST.far, tall: 6, label: `kite ${away.toFixed(0)} m`, color: '#ffc52e' };
    this.text = !this.started ? '{Arm}, then {t+}. Climb above the roofs and look for the kite with the ring.' : danger ? `String ${Math.max(0, far).toFixed(0)} m ${this.where(this.close.at)}! Move away from it.` : this.noteFor > 0 ? this.note
      : away <= FEST.near ? 'Too close. {P-} gently.' : away >= FEST.far ? 'Fly to the marked kite. Come from above or from behind it: its string hangs on the other side.' : inView ? 'Good. Hold the kite in the picture.' : y > flat ? 'It is high above you. {T+}.' : -y > flat ? 'It is below you. {T-} gently.' : `Turn to the kite: ${turn > 0 ? '{y+}' : '{y-}'}.`;
    this.progress = this.film; const s = Math.max(0, Math.ceil(this.left));
    this.status = `Filmed ${this.filmed}   Time ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}   Drones ${Math.max(0, FEST.lives - this.crashes)}`;
    if (this.crashes >= FEST.lives || this.left <= 0) this.result = { title: this.left <= 0 ? 'Time is up' : 'No drones left', rows: [['Kites filmed', String(this.filmed)], ['Drones lost', String(this.crashes)]] };
  }
  /** Where a point is, as seen from the drone. */
  private where(p: Vector3) {
    const d = this.drone.pos, x = p.x - d.x, y = p.y - d.y, z = p.z - d.z, f = this.f, ahead = x * f.x + z * f.z, right = -x * f.z + z * f.x;
    return Math.abs(y) > Math.hypot(x, z) ? (y > 0 ? 'above you' : 'below you') : Math.abs(ahead) > Math.abs(right) ? (ahead > 0 ? 'ahead' : 'behind you') : right > 0 ? 'to the right' : 'to the left';
  }
}
