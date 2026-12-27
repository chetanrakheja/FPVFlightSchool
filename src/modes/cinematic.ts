import type { FreeEvent } from '../race/free';
import type { Drone, Sticks } from '../sim/drone';
import { inPicture } from '../sim/gimbal';
import { getMap } from '../sim/maps';
import { headingVec, type V3 } from '../sim/world';
import type { Film } from './films';
import { BOX, LABEL, PARTS, Reel, WORTH, type Part } from './reel';
import { ModeFlight } from './types';

/** What a crash during a shot costs, out of 100. */
export const CRASH = 5;
const far = (a: V3, p: { x: number; y: number; z: number }) => Math.hypot(a[0] - p.x, a[1] - p.y, a[2] - p.z);

/** Film three shots with a camera drone. Each take is judged by how smooth it is and by what is in the picture. */
export class Cinematic extends ModeFlight {
  index = 0; stage: 'go' | 'film' | 'cut' = 'go';
  readonly reels: Reel[] = [];
  reel: Reel | null = null;
  /** How far along the path the drone is, as a point of it. */
  point = 0; takes = 1; spoiled = 0;
  private ready = 0; private wait = 0; private last: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  constructor(readonly film: Film, drone: Drone, emit?: (e: FreeEvent) => void) { super(getMap(film.map), drone, emit); }
  get shot() { return this.film.shots[Math.min(this.index, this.film.shots.length - 1)]; }

  override tick(s: Sticks) { this.last = s; super.tick(s); }
  /** A new take: the drone is put back in the air at the start of the shot. */
  override reset() {
    super.reset(); if (!this.started || !this.film) return;
    this.toMark();
    if (this.stage === 'film') this.takes++;
    if (this.stage !== 'cut') this.stage = 'go';
    this.reel = null; this.ready = this.point = 0;
  }
  /** Between two shots there is a cut: the drone waits in the air at the next start. */
  private toMark() { const [at] = this.shot.path; this.drone.spawn({ at, heading: this.bearing(at), air: true }, this.world); }
  override crashed() { if (this.stage === 'film') this.spoiled++; this.sound('bad'); }
  private bearing([x, , z]: V3) { const [a, , b] = this.shot.subject; return (Math.atan2(a - x, z - b) * 180) / Math.PI; }

  /** Where the subject is in the picture now. */
  get view() { return inPicture(this.drone, this.shot.subject); }
  get score() {
    const n = this.film.shots.length; return Math.max(0, Math.round(this.reels.reduce((s, r) => s + r.total, 0) / n) - CRASH * this.spoiled);
  }

  /** The nearest point of the path, never going back. */
  private along() {
    const { path } = this.shot, p = this.drone.pos; let best = far(path[this.point], p);
    for (let i = this.point + 1; i < Math.min(path.length, this.point + 8); i++) { const d = far(path[i], p); if (d < best) { best = d; this.point = i; } }
    return best;
  }
  /** Bring the subject back to the middle: which way to turn or tilt. */
  private aim(slack: number): string {
    const v = this.view, { what, place: [px, py] } = this.shot, x = v.x - px, y = v.y - py;
    if (!v.front || Math.abs(x) > slack) return `The ${what} is to the ${v.side > 0 ? 'right' : 'left'}. ${v.side > 0 ? '{Y+}' : '{Y-}'} gently.`;
    return Math.abs(y) > slack ? `The ${what} is too ${y > 0 ? 'high' : 'low'} in the picture. ${y > 0 ? '{C+}' : '{C-}'} for a moment.` : '';
  }

  update(dt: number) {
    const d = this.drone, { path, what, name } = this.shot, n = this.film.shots.length, v = this.view;
    this.status = `Shot ${Math.min(this.index + 1, n)} of ${n}   ${d.speed.toFixed(1)} m/s`; this.progress = null;
    this.chips = this.film.shots.map((s, i) => ({ mark: this.reels[i] ? String(this.reels[i].total) : String(i + 1), color: this.reels[i] ? '#7ff0b0' : '#b9b6aa', text: s.name, on: i === this.index })).filter((_, i) => i === this.index || !!this.reels[i]);
    const ok = v.front && Math.max(Math.abs(v.x - this.shot.place[0]), Math.abs(v.y - this.shot.place[1])) <= BOX;
    this.finder = { rec: this.reel ? this.reel.time : null, place: this.shot.place, box: BOX, at: v, ok, name: what };
    if (this.stage === 'go') this.toStart(dt, ok, name);
    else if (this.stage === 'film') { if (!d.crashed) this.roll(dt); }
    else if ((this.wait -= dt) <= 0) {
      this.index++; this.point = this.ready = 0; this.stage = 'go';
      if (this.index === n) this.finish(); else this.toMark();
    }
    if (this.stage === 'go') { const [x, y, z] = path[0]; this.goal = { at: [x, y, z], r: 1.5, tall: 1.2, label: far(path[0], d.pos) > 4 ? `START ${far(path[0], d.pos).toFixed(0)} m` : undefined }; }
  }

  private toStart(dt: number, ok: boolean, name: string) {
    const d = this.drone, [at] = this.shot.path, off = far(at, d.pos);
    if (!this.started) { this.text = '{Arm}, then {t+} and fly to the start.'; return; }
    const dy = at[1] - d.pos.y, near = off < 2.2;
    this.text = off > 6 ? `Next: ${name}. Fly to the start ring${dy > 3 ? '. {T+} to climb' : ''}.` : !near ? `Into the start ring. ${Math.abs(dy) > 1.5 ? (dy > 0 ? '{T+} a little.' : '{T-} a little.') : 'Slowly.'}`
      : this.aim(BOX) || (d.speed > 0.6 ? 'Let go of the sticks. The drone stops by itself.' : 'Hold still. Camera ready ...');
    if (d.freeze > 0) this.text = `Shot ${this.index + 1}: ${name}. Get ready.`;
    this.ready = near && d.freeze <= 0 && ok && d.speed < 0.6 && !d.crashed ? this.ready + dt : 0;
    if (this.ready > 1) { this.stage = 'film'; this.reel = new Reel(this.shot); this.point = 0; this.sound('good'); }
  }

  private roll(dt: number) {
    const d = this.drone, { path, how, speed: [lo, hi], subject } = this.shot, r = this.reel!, off = this.along(), v = this.view;
    r.add(dt, d, this.last, v, off);
    const last = path.length - 1, next = path[Math.min(last, this.point + 4)], dy = path[this.point][1] - d.pos.y; this.progress = this.point / last;
    this.goal = { at: next, r: 1.5, tall: 1.2, label: '' };
    const flat = Math.hypot(d.vel.x, d.vel.z), gap = Math.hypot(d.pos.x - subject[0], d.pos.z - subject[2]) - Math.hypot(path[this.point][0] - subject[0], path[this.point][2] - subject[2]);
    this.text = (Math.abs(v.x) > 0.65 || Math.abs(v.y) > 0.75 || !v.front ? this.aim(BOX) : '')
      || (Math.abs(dy) > 1.8 ? (dy > 0 ? 'Too low. {T+} gently.' : 'Too high. {T-} gently.') : '')
      || (d.speed > hi * 1.1 ? 'Too fast. Let the stick come back a little.' : '')
      || (off > 2.5 && Math.abs(gap) > 2 ? (gap > 0 ? 'Too far away. {P+} gently.' : 'Too close. {P-} gently.') : '')
      || (r.time < 5 || flat < lo * 0.6 ? this.start() || how : r.time < 9 ? how : 'Good. One speed, soft hands.');
    if (this.point >= last - 1) return this.cut();
    if (r.time > 100) { this.reset(); this.text = 'That took too long. Another take.'; }
  }
  /** Which stick sets the drone moving along the line. */
  private start() {
    const { path } = this.shot, a = path[this.point], b = path[Math.min(path.length - 1, this.point + 4)], f = headingVec(this.drone.heading), x = b[0] - a[0], z = b[2] - a[2], ahead = x * f.x + z * f.z, right = -x * f.z + z * f.x, up = b[1] - a[1];
    const go = Math.abs(ahead) > Math.abs(right) ? (ahead > 0 ? '{P+}' : '{P-}') : right > 0 ? '{R+}' : '{R-}';
    return `Rolling! ${go}${up > 0.4 ? ', and {t+} a little' : ''}. Stay under ${this.shot.speed[1]} m/s.`;
  }
  private cut() {
    const r = this.reel!; this.reels.push(r); this.reel = null; this.stage = 'cut'; this.wait = 3.5; this.goal = null; this.sound('great');
    this.text = `Cut! ${r.total} points. ${this.weakest([r])[0] ?? 'A very clean shot.'}`;
  }

  /** The parts that cost most, in words. Small losses are not worth a sentence. */
  private weakest(reels: Reel[], most = 1): string[] {
    const all: [number, Part, Reel][] = [];
    for (const p of PARTS) { const lost = reels.reduce((n, r) => n + WORTH[p] - r.points[p], 0) / reels.length, worst = [...reels].sort((a, b) => a.points[p] - b.points[p])[0]; if (lost > WORTH[p] * 0.2) all.push([lost, p, worst]); }
    return all.sort((a, b) => b[0] - a[0]).slice(0, most).map(([, p, r]) => (reels.length > 1 ? `${r.shot.name}: ` : '') + r.why(p));
  }
  private finish() {
    const n = this.reels.length, part = (p: Part) => this.reels.reduce((s, r) => s + r.points[p], 0) / n, notes = this.weakest(this.reels, 3);
    if (this.spoiled) notes.push(`${this.spoiled} ${this.spoiled === 1 ? 'shot' : 'shots'} ended in a crash. Each one costs ${CRASH} points.`);
    this.result = {
      title: `Your film: ${this.score} points`, rows: [...PARTS.map((p): [string, string] => [LABEL[p], `${Math.round(part(p))} of ${WORTH[p]}`]), ['Takes', String(n + this.takes - 1)]],
      notes: notes.length ? notes : ['Nothing cost you many points. That is a clean film.'],
    };
  }
}
