import { MathUtils, Vector3 } from 'three';
import { RAILWAY, STADIUM } from '../sim/sites';
import { Load } from '../sim/load';
import { Loop } from '../sim/loop';
import { headingVec, rad, type V3 } from '../sim/world';
import { Herds, SCARE } from './wildlife';
import { leadBoat } from './boat';
import type { LessonRunner } from './runner';
import { onTop, settle, slipped } from './stack';
import type { Step } from './types';

/** Where to fly now. The small map, the target marker and the demo pilot all use the same one. */
export interface Guide { at: V3; r: number; tall: number; look?: V3; label?: string; heading?: number; pace?: number; drift?: boolean }
export type JobEvent = 'item' | 'latch' | 'release' | 'photo' | 'scare';
type Of<K extends Step['kind']> = Extract<Step, { kind: K }>;

const clamp = MathUtils.clamp;
const angle = (a: number) => ((a + 540) % 360) - 180;
export const compass = (dx: number, dz: number) => MathUtils.radToDeg(Math.atan2(dx, -dz));

/** One practical task: watches the drone, keeps score and says what to do next. */
export abstract class Job {
  coach = '';
  ok = false;
  progress = 0;
  done = false;
  /** Set to restart the step, with the reason. */
  fail = '';
  /** Numbers worth showing, such as the area covered. */
  status = '';
  guide: Guide | null = null;
  constructor(protected readonly run: LessonRunner) {}
  protected get d() { return this.run.drone; }
  abstract update(dt: number): void;
  /** After a crash: work already finished is kept. */
  respawn() {}

  /** Push towards a compass direction, in words for the stick that does it from where the drone now points. */
  protected nudge(x: number, z: number, word: 'P' | 'p' = 'P'): string {
    const f = headingVec(this.d.heading), ahead = x * f.x + z * f.z, right = -x * f.z + z * f.x;
    const t = Math.abs(ahead) > Math.abs(right) ? (ahead > 0 ? 'p+' : 'p-') : right > 0 ? 'r+' : 'r-';
    return `{${word === 'P' ? t.toUpperCase() : t}}`;
  }
  protected ground(): string { return this.d.onGround ? (this.d.armed ? '{T+} to lift off.' : 'Motors are off. {Arm}.') : ''; }
  protected height(y: number, tall: number): string {
    const dy = this.d.pos.y - y, v = this.d.vel.y;
    if (dy > tall) return v < -1.5 ? 'Coming down. Let it sink.' : 'Too high. {T-} a little.';
    if (dy < -tall) return v > 2 ? 'Climbing. Good.' : 'Too low. {T+} a little.';
    return '';
  }
  protected dist(p: V3) { const q = this.d.pos; return Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z); }
  /** Degrees between the middle of the picture and a point. */
  protected offCentre(p: V3): number {
    const d = this.d, t = rad(this.run.step.tilt ?? this.run.lesson.tilt), q = d.pos;
    this.axis.copy(d.forward).multiplyScalar(Math.cos(t)).addScaledVector(d.up, Math.sin(t));
    return MathUtils.radToDeg(this.axis.angleTo(this.to.set(p[0] - q.x, p[1] - q.y, p[2] - q.z)));
  }
  private readonly axis = new Vector3(); private readonly to = new Vector3();
  /** Is there clear air between the camera and the point? */
  protected clear(p: V3): boolean {
    const q = this.d.pos, n = Math.ceil(this.dist(p) / 0.5); let hit = false;
    for (let i = 1; i < n - 2 && !hit; i++) this.run.world.collide(this.to.set(p[0] - q.x, p[1] - q.y, p[2] - q.z).multiplyScalar(i / n).add(q), 0.02, () => { hit = true; });
    return !hit;
  }
}

/* ------------------------------------------------------------------ cargo */
class Pickup extends Job {
  private near = 0;
  constructor(run: LessonRunner, private readonly s: Of<'pickup'>) { super(run); this.respawn(); }
  override respawn() { const l = (this.d.load = this.run.load = new Load(this.s.cargo, this.d.spec)); l.place(...this.s.at); this.near = 0; }
  update(dt: number) {
    const d = this.d, l = this.run.load!, name = this.s.cargo.name, up = d.pos.y - l.pos.y, { low, high, best, tall } = l.hook;
    if (l.held) {
      this.guide = { at: [l.pos.x, this.s.at[1] + 3 + (l.line - Load.LINE), l.pos.z], r: 2, tall: 0.8 };
      const lift = l.pos.y - l.r - this.s.at[1];
      this.ok = true; this.progress = clamp(0.5 + lift / 1.2, 0.5, 1);
      this.coach = 'Hooked on. {T+} slowly. It is heavier now.';
      this.done = lift > 0.6;
      return;
    }
    const off = Math.hypot(d.pos.x - l.pos.x, d.pos.z - l.pos.z);
    this.guide = { at: [l.pos.x, l.pos.y + best, l.pos.z], r: 1, tall, label: off > 3 ? name.toUpperCase() : undefined };
    this.ok = off < 1 && up > low && up < high && d.speed < 1.3 && d.armed;
    this.coach = this.ground() || (d.pos.y < l.pos.y + (low + 0.3) && off > 1.2 ? 'A little low. {T+} a little.' : '') || this.run.steer(l.pos.x, l.pos.z, 0.85, name, 3)
      || (up >= high ? (d.vel.y < -1.2 ? 'Too fast. {T+} a little.' : `You are over the ${name}. {T-} slowly, down to ${Math.round(best + 0.2)} m.`) : 'Good. Stay still. The hook is catching it.');
    this.near = this.ok ? this.near + dt : Math.max(0, this.near - dt * 2);
    this.progress = Math.min(0.5, this.near / 1.2);
    if (this.near > 0.6) { l.held = true; this.run.note('latch'); }
  }
}

class Drop extends Job {
  private steady = 0;
  private let = false;
  private settled = 0;
  constructor(run: LessonRunner, readonly s: Of<'drop'>) {
    super(run);
    if (s.cargo) run.carrying = s.cargo;
    this.respawn();
  }
  override respawn() {
    this.steady = this.settled = 0; this.let = false;
    if (this.run.carrying && !this.d.load?.held) { this.d.load = this.run.load = new Load(this.run.carrying, this.d.spec); this.run.load.hang(this.d); }
  }
  release() { const l = this.run.load; if (this.let || !l?.held) return; this.let = true; l.release(); this.run.note('release'); }
  update(dt: number) {
    const d = this.d, l = this.run.load!, { at, r, soft, high, stack } = this.s, name = this.s.name ?? 'target';
    const off = Math.hypot(l.pos.x - at[0], l.pos.z - at[2]), above = l.pos.y - l.r - at[1];
    if (this.let) {
      this.ok = true; this.coach = 'Let go. Watch it land.';
      this.settled += l.resting && l.vel.length() < 0.4 ? dt : 0; this.steady += dt;
      if (this.settled < 0.3 && this.steady < 7) return;
      if (stack && (off > r || Math.abs(above) > 0.15)) this.fail = slipped(off, !this.run.placed.length);
      else if (off > r || Math.abs(above) > 0.6) this.fail = `It landed ${off.toFixed(0)} m from the middle, outside the ring. Try again.`;
      else if (l.impact > Math.sqrt(19.6 * soft) * 1.12) this.fail = 'It hit too hard. Let go from lower down.';
      else { this.done = true; this.run.carrying = null; this.run.placed.push(l); if (stack) settle(this.run); }
      return;
    }
    const wantY = at[1] + l.line + l.r + Math.min(soft * 0.45, 4), dx = d.pos.x - at[0], dz = d.pos.z - at[2], far = Math.hypot(dx, dz);
    const travel = far > r + 3, long = l.line - Load.LINE, cruise = travel ? Math.max(wantY, high ?? at[1] + 3.4 + long) : wantY;
    this.guide = { at: [at[0], cruise, at[2]], r: r * 0.7, tall: travel ? 2.5 : Math.max(0.4, soft * 0.4), label: far > 8 ? name.toUpperCase() : undefined };
    const low = far > r && d.pos.y < at[1] + 2 + long;
    // Where would it land if it were let go now? It keeps its speed while it falls.
    const fall = Math.sqrt(Math.max(0, above) / 4.9), lands = Math.hypot(l.pos.x + l.vel.x * fall - at[0], l.pos.z + l.vel.z * fall - at[2]);
    this.ok = far < r * 0.8 && off < r * 0.8 && lands < r * 0.75 && above < soft && d.speed < 1.1;
    this.coach = this.ground() || (travel && high && d.pos.y < high - 2.5 ? 'Stay above the buildings and trees. {T+}.' : '') || (low ? (at[1] > 2 ? `Lower than the ${name}. {T+} and climb above it first.` : 'Too low for the load. {T+} a little.') : '')
      || this.run.steer(at[0], at[2], r * 0.65, name, far > 60 ? 7 : 4)
      || (above >= soft ? (d.vel.y < -1.4 ? 'Too fast. {T+} a little.' : `Over the ${name}. {T-} slowly.`) : !this.ok ? 'Wait for the load to stop swinging.' : 'Hold steady: {release}.');
    this.steady = this.ok ? this.steady + dt : Math.max(0, this.steady - dt * 2);
    // Over a small crate a long wait would only let it drift away again.
    const wait = stack ? 1.2 : 2.5; this.progress = clamp(this.steady / wait, 0, 1);
    if (this.steady >= wait) this.release();
  }
}

/* ------------------------------------------------------------------ covering a plot */
export class Cover extends Job {
  readonly cell: number; readonly nx: number; readonly nz: number;
  /** Per cell: photographs that show it, or seconds of spray. */
  readonly n: Float32Array;
  readonly good: Uint8Array;
  private readonly lo: Float32Array; private readonly hi: Float32Array;
  readonly way: [number, number][] = [];
  leg = 1;
  /** Changes when the picture of the plot must be redrawn. */
  version = 0;
  photos = 0; covered = 0;
  /** Seconds sprayed, and the part of it that fell outside. */
  sprayed = 0; wasted = 0;
  spraying = false;
  /** Where the spray lands, or the middle of the last photograph. */
  readonly spot = { x: 0, z: 0 };
  private clock = 0; private work = 0; private front = 0; private side = 0;
  private last: [number, number] | null = null;
  private readonly rows: number[] = [];
  /** False until the drone is over the first row: before that it cannot be off it. */
  private begun = false;

  constructor(run: LessonRunner, readonly s: Of<'cover'>) {
    super(run);
    const a = s.area, w = a.x1 - a.x0, h = a.z1 - a.z0;
    this.cell = s.job === 'map' ? 2.5 : 1; this.nx = Math.round(w / this.cell); this.nz = Math.round(h / this.cell);
    const len = this.nx * this.nz;
    this.n = new Float32Array(len); this.good = new Uint8Array(len); this.lo = new Float32Array(len).fill(1e9); this.hi = new Float32Array(len).fill(-1e9);
    const ns = s.along === 'ns', wide = ns ? w : h, count = Math.round(wide / s.gap), first = (wide - (count - 1) * s.gap) / 2, end = s.job === 'map' ? 0 : 1;
    for (let i = 0; i < count; i++) {
      const c = first + i * s.gap, flip = i % 2 === 1;
      const line: [number, number][] = ns ? [[a.x0 + c, a.z1 - end], [a.x0 + c, a.z0 + end]] : [[a.x0 + end, a.z1 - c], [a.x1 - end, a.z1 - c]];
      this.way.push(...(flip ? line.reverse() : line));
    }
  }
  /** Size of the ground in one photograph: across the row, and along it. */
  get shot(): [number, number] { return [this.d.pos.y * 1.5, this.d.pos.y]; }
  /** Wind carries the drops sideways while they fall. Lower is better. */
  get drift(): [number, number] {
    if (this.s.job === 'map') return [0, 0];
    const t = Math.max(0, this.d.pos.y - this.s.floor) / 2; return [this.d.wind.x * t, this.d.wind.z * t];
  }
  get outside() { return this.sprayed > 0 ? this.wasted / this.sprayed : 0; }

  private paint(cx: number, cz: number, hx: number, hz: number, add: number, row: number) {
    const { area: a, strips } = this.s, map = this.s.job === 'map', c = this.cell; let inside = 0;
    for (let k = Math.max(0, Math.ceil((cz - hz - a.z0) / c - 0.5)); k < this.nz && a.z0 + (k + 0.5) * c <= cz + hz; k++)
      for (let i = Math.max(0, Math.ceil((cx - hx - a.x0) / c - 0.5)); i < this.nx && a.x0 + (i + 0.5) * c <= cx + hx; i++) {
        const j = k * this.nx + i; inside++;
        this.n[j] += add; this.lo[j] = Math.min(this.lo[j], row); this.hi[j] = Math.max(this.hi[j], row);
        if (this.good[j]) continue;
        if (map ? this.n[j] >= 4 && (strips === 1 || this.hi[j] - this.lo[j] > this.s.gap * 0.6) : this.n[j] >= 0.27) { this.good[j] = 1; this.covered++; }
      }
    this.version++;
    return inside * c * c / (4 * hx * hz);
  }

  update(dt: number) {
    const d = this.d, s = this.s, a = s.area, ns = s.along === 'ns', map = s.job === 'map', [wx, wz] = this.drift;
    const x = (this.spot.x = d.pos.x + wx), z = (this.spot.z = d.pos.z + wz), flat = Math.hypot(d.vel.x, d.vel.z);
    const margin = map ? 4 : 0, over = x > a.x0 - margin && x < a.x1 + margin && z > a.z0 - margin && z < a.z1 + margin, level = Math.abs(d.pos.y - s.y) <= s.tall;
    this.clock += dt;
    if (map) {
      if (this.clock >= 0.8) {
        this.clock = 0;
        if (over && level && flat > 0.8 && !d.onGround) {
          const [w, l] = this.shot, row = ns ? x : z;
          const before = this.last;
          this.front = this.last ? Math.max(0, 1 - Math.hypot(x - this.last[0], z - this.last[1]) / l) : 0;
          const near = this.rows.filter((r) => Math.abs(r - row) > s.gap * 0.5).reduce((m, r) => Math.min(m, Math.abs(r - row)), 1e9);
          this.side = Math.max(0, 1 - near / w);
          if (!this.rows.some((r) => Math.abs(r - row) < 1)) this.rows.push(row);
          this.last = [x, z]; this.photos++;
          // A photograph taken too fast is smeared and has too little overlap, so it does not count.
          if (d.up.y > 0.85 && (!before || this.front >= 0.65)) this.paint(x, z, (ns ? w : l) / 2, (ns ? l : w) / 2, 1, row);
          this.run.note('photo');
        } else this.last = null;
      }
    } else {
      this.spraying = over && level && !d.onGround && flat > 0.5;
      if (this.spraying) this.work += dt;
      if (this.clock >= 0.02) {
        this.clock = 0;
        if (this.work > 0) { const [hx, hz] = ns ? [2.8, 1] : [1, 2.8], inside = Math.min(1, this.paint(x, z, hx, hz, this.work, ns ? x : z)); this.sprayed += this.work; this.wasted += this.work * (1 - inside); this.work = 0; }
      }
    }
    const total = this.nx * this.nz, part = this.covered / total;
    this.progress = clamp(part / s.need, 0, 1); this.done = part >= s.need;
    const pc = (v: number) => `${Math.round(v * 100)}%`;
    this.status = map ? `Mapped ${pc(part)}   photos ${this.photos}   overlap: front ${this.last ? pc(this.front) : '--'}, side ${this.side ? pc(this.side) : '--'}`
      : `Sprayed ${pc(part)}   outside the crop ${pc(this.outside)}`;
    if (!map && this.sprayed > 8 && this.outside > 0.2) { this.fail = 'Too much spray fell outside the crop. Keep it inside the edges.'; return; }
    this.lead(x, z, wx, wz, flat);
  }

  private lead(x: number, z: number, wx: number, wz: number, flat: number) {
    const s = this.s, d = this.d, map = s.job === 'map', tol = map ? 3 : 1.2, top = map ? s.y * 0.3 : 6;
    while (this.leg < this.way.length && Math.hypot(this.way[this.leg][0] - x, this.way[this.leg][1] - z) < (map ? 3 : 1.3)) this.leg++;
    let from: [number, number], to: [number, number];
    const missed = this.leg >= this.way.length;
    if (missed) { from = [x, z]; to = this.gap(x, z); } else { from = this.way[this.leg - 1]; to = this.way[this.leg]; }
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, ux = (to[0] - from[0]) / len, uz = (to[1] - from[1]) / len;
    const on = clamp((x - from[0]) * ux + (z - from[1]) * uz, 0, len), px = from[0] + ux * on, pz = from[1] + uz * on, ex = px - x, ez = pz - z, err = Math.hypot(ex, ez);
    const reach = Math.min(len, on + Math.max(map ? 7 : 4, 0)), gx = from[0] + ux * reach, gz = from[1] + uz * reach;
    this.guide = { at: [gx - wx, s.y, gz - wz], r: tol, tall: s.tall, heading: s.along === 'ns' ? (uz > 0.5 ? 180 : uz < -0.5 ? 0 : undefined) : ux > 0.5 ? 90 : ux < -0.5 ? 270 : undefined, drift: true };
    const vOn = d.vel.x * ux + d.vel.z * uz, vEx = err > 0.1 ? (d.vel.x * ex + d.vel.z * ez) / err : 0, sideX = d.vel.x - ux * vOn, sideZ = d.vel.z - uz * vOn, slip = Math.hypot(sideX, sideZ), left = len - on;
    this.ok = !this.d.onGround && Math.abs(d.pos.y - s.y) <= s.tall && err < tol && flat < top;
    if (err <= tol && !d.onGround) this.begun = true;
    const windy = Math.hypot(wx, wz) > 0.8, way = this.run.bearing(d.pos.x + ex, d.pos.z + ez);
    const lost = this.begun ? `${windy ? 'Wind is moving the spray off the row' : 'Off the row'}. ${this.nudge(ex, ez)} a little.`
      : `The first row is ${Math.abs(way) <= 45 ? 'ahead' : Math.abs(way) >= 135 ? 'behind you' : way > 0 ? 'to the right' : 'to the left'}, ${Math.max(1, Math.round(err))} m away. ${this.nudge(ex, ez)} gently.`;
    this.coach = this.ground() || this.height(s.y, s.tall)
      || (flat > top ? `Too fast: ${map ? 'the photos will not overlap' : 'the crop gets too little'}. ${this.nudge(-d.vel.x, -d.vel.z)} for a moment.`
        : vOn > 1.6 + left * 0.45 ? `The row ends here. ${this.nudge(-ux, -uz)} to slow down.`
        : err > tol ? (vEx > 0.6 + err * 0.35 ? `Slow down: ${this.nudge(-d.vel.x, -d.vel.z, 'p')} for a moment.` : vEx > 0.5 ? `Good, coming ${this.begun ? 'back to the row' : 'to the first row'}.` : lost)
        : slip > 0.9 ? `Sliding sideways. ${this.nudge(-sideX, -sideZ)} for a moment.`
        : vOn < Math.min(map ? 2.6 : 2, 0.7 + left * 0.35) ? `${missed ? 'A patch is still bare that way' : left < 7 && len < 15 ? 'On to the next row' : 'Follow the row'}. ${this.nudge(ux, uz)} gently.`
        : 'Good speed. Stay on the row.');
  }
  /** Nearest spot still not covered. */
  private gap(x: number, z: number): [number, number] {
    let best: [number, number] = [x, z], d = 1e9;
    for (let j = 0; j < this.good.length; j++) if (!this.good[j]) {
      const a = this.s.area.x0 + ((j % this.nx) + 0.5) * this.cell, b = this.s.area.z0 + (Math.floor(j / this.nx) + 0.5) * this.cell, q = Math.hypot(a - x, b - z);
      if (q < d) { d = q; best = [a, b]; }
    }
    return best;
  }
}

/* ------------------------------------------------------------------ camera work */
class Inspect extends Job {
  index = 0; private held = 0;
  constructor(run: LessonRunner, readonly s: Of<'inspect'>) { super(run); }
  update(dt: number) {
    const { parts, near, far, hold } = this.s, p = parts[this.index], d = this.d, mid = (near + far) / 2, out = headingVec(p.side);
    // A camera that looks down needs a place higher up and closer in.
    const down = rad(-(this.run.step.tilt ?? this.run.lesson.tilt)), away0 = mid * Math.cos(down), y = p.at[1] + mid * Math.sin(down);
    const at: V3 = [p.at[0] + out.x * away0, y, p.at[2] + out.z * away0], dist = this.dist(p.at), off = this.offCentre(p.at), turn = this.run.bearing(p.at[0], p.at[2]);
    const away = Math.hypot(d.pos.x - at[0], d.pos.z - at[2]), flat = Math.hypot(d.pos.x - p.at[0], d.pos.z - p.at[2]), slack = (far - near) / 2;
    const side = Math.abs(angle(compass(d.pos.x - p.at[0], d.pos.z - p.at[2]) - p.side));
    this.guide = { at, r: slack, tall: Math.max(0.5, mid * 0.14), look: p.at, label: `${p.name}  ${dist.toFixed(dist < 5 ? 1 : 0)} m`, heading: p.side + 180 };
    this.ok = dist >= near && dist <= far && off < 11 && d.speed < 1.2 && side < 50 && !d.onGround;
    this.status = `${this.index + 1}/${parts.length}  ${p.name}  ${dist.toFixed(1)} m (${near} to ${far})`;
    const dy = d.pos.y - y, tall = Math.max(0.35, mid * 0.13);
    this.coach = this.ground()
      || (Math.abs(dy) > Math.max(tall, away * 0.4) ? this.height(y, tall) : '')
      || (flat < near * Math.cos(down) && side < 90 ? 'Too close. Back away: ' + this.nudge(out.x, out.z, 'p') + '.' : '')
      || (away > slack * 0.9 ? this.run.steer(at[0], at[2], slack * 0.9, 'photo place', 3) : d.speed > 1.1 ? `Slow down: ${this.nudge(-d.vel.x, -d.vel.z, 'p')} for a moment.` : '')
      || (Math.abs(turn) > 8 ? `Turn ${turn > 0 ? 'right' : 'left'} to put it in the middle: ${turn > 0 ? '{y+}' : '{y-}'}.` : '')
      || this.height(y, tall) || 'Hold still. The camera is taking a sharp photo.';
    this.held = clamp(this.held + (this.ok ? dt : -dt) / hold, 0, 1);
    this.progress = (this.index + this.held) / parts.length;
    if (this.held >= 1) { this.held = 0; this.index++; this.run.note('item'); if (this.index >= parts.length) { this.index = parts.length - 1; this.done = true; } }
  }
  get focus() { return this.held; }
}

class Search extends Job {
  readonly found: boolean[];
  readonly way: [number, number][] = [];
  leg = 0; focus = 0;
  /** Where the targets are now. Animals move. For smoke, a place in the column and not its hidden foot. */
  readonly at: V3[];
  readonly herds: Herds | null;
  private aimed = -1; private clock = 0; private since = 0;
  constructor(run: LessonRunner, readonly s: Of<'search'>) {
    super(run); this.found = s.targets.map(() => false);
    this.at = s.targets.map(([x, y, z]) => [x, s.what === 'smoke' ? y + 12 : y, z]); this.herds = s.herds ? new Herds(s.herds, s.calm!, s.area) : null;
    const a = s.area, w = a.x1 - a.x0, n = Math.max(1, Math.round(w / s.gap));
    for (let i = 0; i < n; i++) { const x = a.x0 + (i + 0.5) * (w / n), line: [number, number][] = [[x, a.z1], [x, a.z0]]; this.way.push(...(i % 2 ? line.reverse() : line)); }
  }
  /** The end of the row to fly to. A second pass runs between the rows of the first. */
  private lane(): [number, number] {
    const n = this.way.length, [x, z] = this.way[this.leg % n], a = this.s.area, half = Math.floor(this.leg / n) % 2 ? (a.x1 - a.x0) / n : 0;
    return [Math.min(a.x1, x + half), z];
  }
  update(dt: number) {
    const d = this.d, s = this.s, left = this.found.filter((f) => !f).length;
    this.since += dt;
    if (this.herds?.update(dt, d, this.at, this.found)) { this.run.time += SCARE; this.run.note('scare'); this.run.say(`Too close! They ran away. ${SCARE} seconds lost. Count them again.`); }
    if ((this.clock += dt) >= 0.1) {
      this.clock = 0; let best = -1, off = 24;
      this.at.forEach((t, i) => { if (this.found[i] || this.herds?.runs[i] || this.dist(t) > s.range) return; const a = this.offCentre(t); if (a < off && this.clear(t)) { off = a; best = i; } });
      if (best !== this.aimed) { this.aimed = best; this.focus = 0; }
    }
    this.ok = this.aimed >= 0;
    this.focus = this.ok ? this.focus + dt / 0.7 : 0;
    if (this.focus >= 1) { this.found[this.aimed] = true; this.aimed = -1; this.focus = 0; this.since = 0; this.ok = false; this.run.note('item'); }
    const got = this.found.filter(Boolean).length;
    this.progress = got / s.targets.length; this.done = got === s.targets.length;
    this.status = this.herds ? `Counted ${this.herds.counted(this.found)} animals   herds ${got} of ${s.targets.length}` : `Found ${got} of ${s.targets.length}`;
    const [gx, gz] = this.lane(), far = Math.hypot(gx - d.pos.x, gz - d.pos.z);
    if (far < 5) this.leg++;
    const turn = this.run.bearing(gx, gz), ahead = headingVec(d.heading), v = d.vel.x * ahead.x + d.vel.z * ahead.z;
    this.guide = { at: [gx, s.y, gz], r: 5, tall: s.tall, heading: compass(gx - d.pos.x, gz - d.pos.z) };
    const side = headingVec(d.heading + 90), slip = d.vel.x * side.x + d.vel.z * side.z;
    // After a while without a find, the team on the ground helps.
    let help = '';
    if (this.since > 40 && left) {
      const i = this.at.map((t, k) => [this.found[k] ? 1e9 : this.dist(t), k]).sort((p, q) => p[0] - q[0])[0][1], t = this.at[i], b = this.run.bearing(t[0], t[2]);
      const flat = Math.hypot(t[0] - d.pos.x, t[2] - d.pos.z), sight = d.pos.y / Math.tan(rad(Math.max(10, -(this.run.step.tilt ?? this.run.lesson.tilt))));
      help = 'Ground team: ' + (Math.abs(b) > 25 ? `${s.one} is ${Math.abs(b) > 140 ? 'behind the drone' : `to the drone's ${b > 0 ? 'right' : 'left'}`}. ${b > 0 ? '{Y+}' : '{Y-}'}.`
        : flat < sight * 0.75 ? `${s.one} is nearly under you. ${v < -2 ? 'Good, keep backing away.' : '{P-} gently, and look down.'}`
        : flat > sight * 1.3 ? `${s.one} is ahead of the nose. ${v > 3 ? 'Good, fly on.' : '{P+} gently.'}` : `${s.one} is in front of you. ${v > 1 ? '{P-} to stop, and look.' : 'Hold still and look.'}`);
      if (Math.abs(b) > 25 && Math.abs(v) > 2) help = `Stop first: ${this.nudge(-d.vel.x, -d.vel.z, 'p')} for a moment.`;
    }
    this.coach = this.ground() || (this.ok ? `You can see ${s.one}. Keep it in the picture.` : '') || this.height(s.y, s.tall)
      || (Math.abs(slip) > 1.5 ? `Sliding sideways. ${slip > 0 ? '{R-}' : '{R+}'} for a moment.` : '') || help
      || (Math.abs(turn) > 25 && far > 6 ? (Math.abs(v) > 2.5 ? `Stop first: ${v > 0 ? '{p-}' : '{p+}'} for a moment.` : `The next row is to the ${turn > 0 ? 'right' : 'left'}: ${turn > 0 ? '{y+}' : '{y-}'} to turn.`)
        : v > 7.5 ? 'Too fast to look properly. {P-} for a moment.' : v < 2.5 ? 'Follow the row and look all round the picture. {P+} gently.' : 'Good speed. Look all round the picture.');
  }
}

class Follow extends Job {
  readonly loop: Loop;
  gone = 0; readonly pos = new Vector3(); readonly vel = new Vector3(); private kept = 0; private moving = false;
  private readonly was = new Vector3();
  constructor(run: LessonRunner, readonly s: Of<'follow'>) { super(run); this.loop = new Loop(s.path); this.loop.point(0, this.pos); }
  override respawn() { this.moving = false; }
  update(dt: number) {
    const s = this.s, d = this.d, p = this.pos, dist = this.dist([p.x, p.y, p.z]), off = this.offCentre([p.x, p.y, p.z]);
    this.ok = !d.onGround && dist >= s.near && dist <= s.far && (!s.film || off < 27);
    // It waits until the drone is ready, and again if the drone is left far behind.
    if (this.ok) this.moving = true; else if (dist > s.far * 1.4) this.moving = false;
    this.was.copy(p); if (this.moving) this.gone += s.speed * dt;
    this.loop.point(this.gone, p); this.vel.copy(p).sub(this.was).divideScalar(dt);
    this.kept = clamp(this.kept + (this.ok ? dt : -dt * 0.3), 0, s.hold); this.progress = this.kept / s.hold; this.done = this.kept >= s.hold;
    this.status = `${s.film ? 'Filmed' : 'Light caught'} ${Math.round(this.progress * 100)}%   distance ${dist.toFixed(0)} m (${s.near ? `${s.near} to ${s.far}` : `under ${s.far}`})`;
    const name = s.what, back = s.film ? (s.near + s.far) / 2 - 2 : 3.4, h = this.loop.point(this.gone - back), lost = s.film && dist > s.far * 1.6, y = lost ? 12 : s.film ? s.y : p.y;
    this.guide = { at: [h.x, y, h.z], r: s.film ? 4 : 2, tall: 1.6, look: [p.x, p.y, p.z], label: name.toUpperCase(), heading: compass(p.x - d.pos.x, p.z - d.pos.z) };
    const dx = p.x - d.pos.x, dz = p.z - d.pos.z, flat = Math.hypot(dx, dz) || 1, cut = ((d.vel.x - this.vel.x) * dz - (d.vel.z - this.vel.z) * dx) / flat, sx = (cut * dz) / flat, sz = (-cut * dx) / flat, slip = Math.abs(cut);
    const turn = this.run.bearing(p.x, p.z), rel = ((d.vel.x - this.vel.x) * dx + (d.vel.z - this.vel.z) * dz) / flat;
    this.coach = this.ground() || (Math.abs(d.pos.y - y) > 1.8 ? this.height(y, 1.5) : '')
      || (Math.abs(turn) > 18 && flat > 1.5 ? `The ${name} is to the ${turn > 0 ? 'right' : 'left'}. ${turn > 0 ? '{Y+}' : '{Y-}'} to turn with it.` : '')
      || (slip > 2.5 ? `Sliding sideways. ${this.nudge(-sx, -sz)} for a moment.` : '')
      || (dist < s.near ? 'Too close. {P-} gently.' : rel > 1.5 + Math.max(0, dist - s.far) * 0.3 ? 'Closing in too fast. {P-} for a moment.' : dist > s.far * 0.85 ? (rel > 1 ? 'Good, you are catching up.' : `${this.moving ? `The ${name} is getting away` : `The ${name} waits for you`}. {P+}.`) : 'Good distance. Match its speed.');
  }
}

class Collect extends Job {
  readonly got: boolean[]; cur = -1;
  constructor(run: LessonRunner, readonly s: Of<'collect'>) { super(run); this.got = s.items.map(() => false); }
  update() {
    const s = this.s, d = this.d;
    s.items.forEach((p, i) => { if (!this.got[i] && this.dist(p) < s.r + d.spec.radius) { this.got[i] = true; if (i === this.cur) this.cur = -1; this.run.note('item'); } });
    const n = this.got.filter(Boolean).length, name = s.what;
    this.progress = n / s.items.length; this.done = n === s.items.length; this.status = `${s.what === 'coin' ? 'Coins' : 'Balloons'} ${n} of ${s.items.length}`; this.ok = false;
    if (this.done) return;
    if (this.cur < 0) this.cur = s.items.map((p, i) => [this.got[i] ? 1e9 : this.dist(p) * (1 + Math.abs(this.run.bearing(p[0], p[2])) / 240), i]).sort((a, b) => a[0] - b[0])[0][1];
    const p = s.items[this.cur], turn = this.run.bearing(p[0], p[2]), flat = Math.hypot(p[0] - d.pos.x, p[2] - d.pos.z);
    this.guide = { at: p, r: s.r, tall: s.r, label: flat > 4 ? `${name.toUpperCase()}  ${this.dist(p).toFixed(0)} m` : undefined };
    const height = this.height(p[1], s.r * 0.7);
    this.coach = this.ground() || (flat < 5 || Math.abs(d.pos.y - p[1]) > flat * 0.4 ? height : '')
      || (Math.abs(turn) > 35 && flat > 3 && Math.hypot(d.vel.x, d.vel.z) > 1.6 ? `Stop first: ${this.nudge(-d.vel.x, -d.vel.z, 'p')} for a moment.` : '')
      || (Math.abs(turn) > 35 && flat > 3 ? `The next ${name} is to the ${turn > 0 ? 'right' : 'left'}: ${turn > 0 ? '{y+}' : '{y-}'} to turn.` : '') || this.run.steer(p[0], p[2], s.r * 0.8, name, 4) || height;
  }
}

class Orbit extends Job {
  private last: number | null = null; swept = 0;
  constructor(run: LessonRunner, readonly s: Of<'orbit'>) { super(run); }
  override respawn() { this.last = null; }
  update() {
    const { at, near, far, tall, turns, dir } = this.s, d = this.d, dx = d.pos.x - at[0], dz = d.pos.z - at[2], r = Math.hypot(dx, dz) || 1, now = compass(dx, dz), turn = this.run.bearing(at[0], at[2]);
    const tx = (-dz / r) * dir, tz = (dx / r) * dir, round = d.vel.x * tx + d.vel.z * tz, out = (d.vel.x * dx + d.vel.z * dz) / r;
    this.ok = r >= near && r <= far && Math.abs(turn) < 28 && Math.abs(d.pos.y - at[1]) <= tall && !d.onGround;
    if (this.last !== null && this.ok) this.swept = Math.max(0, this.swept + angle(now - this.last) * dir);
    this.last = now; this.progress = clamp(this.swept / (360 * turns), 0, 1); this.done = this.progress >= 1;
    this.status = `Round the ball ${Math.round(this.progress * 100)}%   distance ${r.toFixed(0)} m (${near} to ${far})`;
    const mid = (near + far) / 2, b = rad(now + dir * 25);
    this.guide = { at: [at[0] + Math.sin(b) * mid, at[1], at[2] - Math.cos(b) * mid], r: (far - near) / 2, tall, look: at, heading: now + 180 };
    const go = dir > 0 ? '{R-}' : '{R+}', stop = dir > 0 ? '{R+}' : '{R-}';
    this.coach = this.ground() || this.height(at[1], tall * 0.8)
      || (Math.abs(turn) > 12 ? `Keep the nose on the ball: ${turn > 0 ? '{y+}' : '{y-}'}.` : '')
      || (r > far - 0.8 && out > -0.8 ? 'Too far out. {P+} a little.' : r < near + 0.8 && out < 0.8 ? 'Too close. {P-} a little.' : Math.abs(out) > 1.4 ? (out < 0 ? 'Drifting in. {P-} for a moment.' : 'Drifting out. {P+} for a moment.') : '')
      || (round > 3.4 ? `A little fast. ${stop} for a moment.` : round < 1.7 ? `${go} gently to slide round it.` : 'Good. Slide round and keep turning.');
  }
}

/** Match the velocity of the deck as well as its position. The trolley runs under the wires. */
export class Trolley extends Job {
  readonly pos = new Vector3(RAILWAY.trolley, 0.96, 1);
  readonly vel = new Vector3();
  private held = 0;
  constructor(run: LessonRunner, readonly s: Of<'trolley'>) { super(run); }
  override respawn() { this.held = 0; this.pos.z = 1; this.guide = null; }
  /** Is the deck straight below this place? */
  under(p: Vector3) { return Math.abs(p.x - this.pos.x) < 1.2 && Math.abs(p.z - this.pos.z) < 2 && p.y >= this.pos.y; }
  update(dt: number) {
    const p = this.pos, d = this.d, speed = this.s.speed, along = (9 + this.run.stepTime * speed) % 146;
    p.z = 10 - Math.min(along, 146 - along);
    this.vel.z = along < 73 ? -speed : speed;
    const dx = p.x - d.pos.x, dz = p.z - d.pos.z, up = d.pos.y - p.y, vx = this.vel.x - d.vel.x, vz = this.vel.z - d.vel.z;
    const over = Math.abs(dx) < 1.2 && Math.abs(dz) < 2, slip = Math.hypot(vx, vz);
    // The deck supports the skids. It does not move the drone sideways.
    if (over && up >= 0 && up < 0.05 && d.vel.y <= 0) {
      if (d.vel.y < -2) { this.fail = 'Hard landing. Come down more slowly.'; return; }
      d.pos.y = p.y + 0.05; d.vel.y = 0;
    }
    const steady = over && slip < 0.85;
    this.ok = steady && up >= 0 && up < 0.42 && Math.abs(d.vel.y) < 0.85 && d.armed;
    this.held = this.ok ? this.held + dt : 0;
    this.progress = Math.min(1, this.held / 0.55); this.done = this.progress >= 1;
    this.status = `Speed difference ${slip.toFixed(1)} m/s`;
    this.guide = { at: [p.x, p.y + (steady ? 0.18 : 1.8), p.z], r: 1.2, tall: 0.4, heading: this.vel.z < 0 ? 0 : 180,
      look: p.toArray(), label: over ? undefined : 'TROLLEY' };
    const ax = dx + vx, az = clamp(dz, -2, 2) + vz + this.vel.z * 0.18;
    this.coach = this.ground() || (up > 3.4 || (!over && up < 0.65) ? this.height(p.y + 1.8, 0.55) : '')
      || (Math.abs(ax) > 0.48 ? `Line up. ${this.nudge(ax, 0)} gently.` : '')
      || (Math.abs(az) > 0.5 || !steady ? `Match its speed. ${this.nudge(0, az)} gently.` : '')
      || (up > 0.38 ? (d.vel.y < -0.8 ? 'Let it sink slowly.' : 'Speed matched. {T-} gently.') : 'Hold that speed.');
  }
}

/** A goal is a forward crossing, never a touch from behind. */
export class Football extends Job {
  readonly keeper = new Vector3(...STADIUM.goal);
  goals = 0; returning = false;
  private lastZ: number;
  private shooting = false;
  private blocked = 0;
  constructor(run: LessonRunner, readonly s: Of<'football'>) { super(run); this.lastZ = this.d.pos.z; this.keeper.z += 1.3; }
  override respawn() { this.lastZ = this.d.pos.z; this.shooting = false; this.blocked = 0; }
  update(dt: number) {
    const d = this.d, p = d.pos, { goal: [x, y, z], half, radius } = STADIUM;
    const phase = this.run.stepTime * Math.PI / 4;
    this.keeper.x = x + 2.65 * Math.sin(phase);
    this.blocked = Math.max(0, this.blocked - dt);
    if (this.keeper.distanceTo(p) < 0.8 + d.spec.radius) {
      p.z = this.keeper.z + 1; d.vel.z = 2.2;
      this.blocked = 1.2; this.shooting = false;
    }
    if (this.returning && p.z >= half) this.returning = false;
    if (!this.returning && !this.blocked && this.lastZ > z && p.z <= z && Math.hypot(x - p.x, y - p.y) < radius - d.spec.radius) {
      this.goals++; this.returning = true; this.shooting = false; this.run.note('item');
    }
    this.lastZ = p.z;
    this.progress = this.goals / this.s.goals; this.done = this.goals >= this.s.goals;
    this.ok = this.done || this.returning;
    const dx = x - p.x, side = dx - d.vel.x, dy = y - p.y, approach = z + 6;
    // Leave enough time for a gentle push to reach the opening before the keeper comes back.
    if (p.z <= z || p.z > approach + 3) this.shooting = false;
    if (!this.returning && !this.blocked && Math.abs(p.z - approach) < 1.8 && Math.abs(dx) < 0.8 && Math.abs(dy) < 0.8
      && Math.abs(Math.sin(phase + 1.3)) > 0.72) this.shooting = true;
    const target = this.returning ? half + 2 : this.shooting ? z - 2 : approach;
    const label = this.returning ? 'BACK TO LINE' : this.shooting ? 'GO' : Math.abs(p.z - approach) < 1.25 ? 'WAIT' : 'LINE UP';
    this.guide = { at: [x, y, target], look: this.returning ? [x, y, half] : STADIUM.goal, r: 1.3, tall: 0.8, heading: 0, label };
    this.status = `Goals ${this.goals} of ${this.s.goals}`;
    if (this.done) { this.coach = 'Goal!'; return; }
    const back = this.nudge(0, 1), forward = this.nudge(0, -1);
    this.coach = this.ground() || this.height(y, 0.65)
      || (this.blocked ? 'Saved! Back up and try again.' : '')
      || (Math.abs(side) > 0.55 ? `Line up with the hoop. ${this.nudge(side, 0)} gently.` : '')
      || (this.returning ? `Go back over the line. ${back} gently.`
        : this.shooting ? `Now go! ${forward} through the hoop.`
        : this.run.steer(x, approach, 1.25, 'shooting spot', 3) || 'Wait for the keeper to move.');
  }
}

export type { LeadBoat } from './boat';
/** Keep beside the train while it drives and while it stands. It is the real, solid one of the map. */
class Film extends Job {
  readonly pos = new Vector3(); readonly vel = new Vector3(); private kept = 0;
  constructor(run: LessonRunner, readonly s: Of<'film'>) { super(run); }
  update(dt: number) {
    const s = this.s, d = this.d, m = this.run.traffic!.movers[0], p = this.pos.copy(m.pos).setY(m.pos.y + 2), look = p.toArray(), dist = this.dist(look), off = this.offCentre(look); this.vel.copy(m.vel);
    this.ok = !d.onGround && dist >= s.near && dist <= s.far && off < 27;
    this.kept = clamp(this.kept + (this.ok ? dt : -dt * 0.3), 0, s.hold); this.progress = this.kept / s.hold; this.done = this.kept >= s.hold;
    this.status = `Filmed ${Math.round(this.progress * 100)}%   distance ${dist.toFixed(0)} m (${s.near} to ${s.far})`;
    this.guide = { at: [s.x, s.y, p.z], r: 4, tall: 1.6, look, label: 'TRAIN', heading: compass(p.x - s.x, 0) };
    const dx = s.x - d.pos.x, dz = p.z - d.pos.z, vx = this.vel.x - d.vel.x, vz = this.vel.z - d.vel.z, turn = this.run.bearing(p.x, p.z), ax = dx + vx * 1.2, az = dz + vz * 1.2, side = Math.abs(ax) > Math.abs(az);
    this.coach = this.ground() || this.height(s.y, 1.5)
      || (Math.abs(turn) > 20 && Math.abs(dz) < 25 ? `The train is to the ${turn > 0 ? 'right' : 'left'}. ${turn > 0 ? '{Y+}' : '{Y-}'} to turn to it.` : '')
      || (Math.max(Math.abs(ax), Math.abs(az)) > 2.5 ? `${side ? (ax * (p.x - s.x) > 0 ? 'Too far from it' : 'Too close to it') : Math.abs(dz) > 12 ? 'The train is getting away' : 'Stay beside it'}. ${side ? this.nudge(ax, 0) : this.nudge(0, az)} gently.` : 'Good. Match its speed.');
  }
}

export { Loop };
export type { Pickup, Drop, Inspect, Search, Follow, Collect, Orbit };
/** The job for a step, or null for an ordinary flying step. */
export function makeJob(run: LessonRunner, s: Step): Job | null {
  switch (s.kind) {
    case 'lead': return leadBoat(run, s);
    case 'film': return new Film(run, s);
    case 'football': return new Football(run, s); case 'trolley': return new Trolley(run, s);
    case 'pickup': return new Pickup(run, s); case 'drop': return new Drop(run, onTop(run, s)); case 'cover': return new Cover(run, s); case 'inspect': return new Inspect(run, s);
    case 'search': return new Search(run, s); case 'follow': return new Follow(run, s); case 'collect': return new Collect(run, s); case 'orbit': return new Orbit(run, s);
    default: return null;
  }
}
