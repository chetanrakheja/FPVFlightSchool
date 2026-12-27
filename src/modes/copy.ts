import { Quaternion, Vector3 } from 'three';
import type { LessonRunner } from '../lessons/runner';
import type { Step } from '../lessons/types';
import { ghostAt, Recorder, type Ghost } from '../race/ghost';
import type { FreeEvent } from '../race/free';
import { Drone, STEP, type Sticks } from '../sim/drone';
import { getMap, type MapId } from '../sim/maps';
import { DemoPilot } from '../sim/pilot';
import { headingVec, World, type MapDef, type V3 } from '../sim/world';
import { ModeFlight } from './types';

/** One leg: where to, which way the nose looks at the end, and how to say it. Legs with the same words are one move. */
interface Leg { say: string; at: V3; turn: number; /** Close enough to go on, in metres. Small means that the drone stops there. */ near?: number; pace?: number }
export type Level = 'easy' | 'medium' | 'hard';
export interface Show { id: string; name: string; about: string; map: MapId; level: Level; legs: Leg[] }

const leg = (say: string, x: number, y: number, z: number, turn = 0, o: Partial<Leg> = {}): Leg => ({ say, at: [x, y, z], turn, ...o });
/** Half of an eight: `side` 1 goes round to the right. */
const loop = (side: 1 | -1, say: string): Leg[] => Array.from({ length: 8 }, (_, i) => { const a = ((i + 1) / 8) * Math.PI * 2; return leg(say, side * 9 * (1 - Math.cos(a)), 4, -14 - 9 * Math.sin(a), side * (((i + 1) * 45) % 360), { near: 2.2, pace: 4.5 }); });

export const SHOWS: Show[] = [
  { id: 'out', name: 'Out and back', about: 'Up, forward, and back again.', map: 'field', level: 'easy', legs: [leg('Climb to 3 m.', 0, 3, 0), leg('Fly forward 14 m and stop.', 0, 3, -14), leg('Fly backward to the start.', 0, 3, 0)] },
  { id: 'square', name: 'Square', about: 'Four sides. The nose always looks the same way.', map: 'field', level: 'easy', legs: [leg('Climb to 3 m.', 0, 3, 0), leg('Fly forward 12 m.', 0, 3, -12), leg('Slide right 12 m.', 12, 3, -12), leg('Fly backward 12 m.', 12, 3, 0), leg('Slide left to the start.', 0, 3, 0)] },
  { id: 'corners', name: 'Corners', about: 'A square again, but the nose turns at every corner.', map: 'field', level: 'medium', legs: [leg('Climb to 3 m.', 0, 3, 0), leg('Fly forward 14 m.', 0, 3, -14), leg('Turn right.', 0, 3, -14, 90), leg('Fly forward 14 m.', 14, 3, -14, 90), leg('Turn right again.', 14, 3, -14, 180), leg('Fly forward 14 m.', 14, 3, 0, 180), leg('Turn right once more.', 14, 3, 0, 270), leg('Fly forward to the start.', 0, 3, 0, 270)] },
  { id: 'stairs', name: 'Stairs', about: 'Three steps up, a slide, and one long way down.', map: 'field', level: 'medium', legs: [leg('Climb to 2 m.', 0, 2, 0), leg('Fly forward 8 m.', 0, 2, -8), leg('Climb to 5 m.', 0, 5, -8), leg('Fly forward 8 m.', 0, 5, -16), leg('Climb to 8 m.', 0, 8, -16), leg('Slide right 10 m.', 10, 8, -16), leg('Sink backward to 3 m, over to the start.', 0, 3, 0, 0, { pace: 3 })] },
  { id: 'eight', name: 'Figure eight', about: 'One round to the right, one to the left, without a stop.', map: 'field', level: 'hard', legs: [leg('Climb to 4 m.', 0, 4, 0), leg('Fly forward.', 0, 4, -11, 0, { near: 2.2, pace: 4.5 }), ...loop(1, 'Fly a round to the right.'), ...loop(-1, 'Fly a round to the left.'), leg('Fly backward to the start.', 0, 4, 0)] },
  { id: 'shaft', name: 'Through the building', about: 'In at the front, up through the shaft, and back over the roof.', map: 'bando', level: 'hard', legs: [leg('Climb to 2 m.', 0, 2, 0), leg('Fly into the building and stop under the hole.', 0, 2, -40, 0, { near: 0.3 }), leg('Climb through the hole, up over the roof.', 0, 17, -40), leg('Turn round.', 0, 17, -40, 180), leg('Fly back over the roof.', 0, 17, -14, 180), leg('Sink to 3 m, over to the start.', 0, 3, 0, 180, { pace: 3 })] },
];

export interface Track { ghost: Ghost; /** Each move with the second it begins. */ moves: { say: string; from: number; to: V3 }[]; /** Ten places a second. */ path: Vector3[];
  /** How much each of these moments counts. Moving counts more than standing still, or a drone that only hangs over the pad would do well. */ worth: number[]; full: number }
const RATE = 0.1, made = new Map<string, Track>();
/** Lets the demo pilot fly it once, with the same physics as everybody, and keeps the flight. */
export function track(s: Show): Track {
  const old = made.get(s.id); if (old) return old;
  const map = getMap(s.map), world = new World(map), d = new Drone(), pilot = new DemoPilot(), rec = new Recorder(), moves: Track['moves'] = [];
  d.spawn(map.start, world); d.arm(0);
  const run = { drone: d, index: 0, crashes: 0, retries: 0, lesson: {}, step: null as unknown as Step }; let off = 0, still = 0;
  const now = () => (off ? d.time - off : 0);
  for (const [i, l] of s.legs.entries()) {
    const f = headingVec(l.turn), to = new Vector3(...l.at), near = l.near ?? 0.35; run.index = i; still = 0;
    if (moves.at(-1)?.say !== l.say) moves.push({ say: l.say, from: now(), to: l.at }); else moves.at(-1)!.to = l.at;
    run.step = { kind: 'hover', text: '', at: l.at, r: 1, tall: 1, hold: 1, pace: l.pace ?? 3.5, look: { at: [l.at[0] + f.x * 500, l.at[1], l.at[2] + f.z * 500], name: '', color: '' } };
    for (let t = 0; t < 40; t += STEP) {
      d.step(STEP, pilot.fly(run as unknown as LessonRunner, STEP), world); if (!off && !d.onGround) off = d.time; if (off) rec.add(now(), d);
      const turned = Math.abs(((d.heading - l.turn + 540) % 360) - 180) < (near > 1 ? 180 : 6); still = d.pos.distanceTo(to) < near && turned ? still + STEP : 0; if (still > (near > 1 ? 0 : 0.6)) break;
    }
  }
  const ghost = rec.finish(now(), [], d.spec.id), q = new Quaternion(), path = Array.from({ length: Math.floor(ghost.time / RATE) + 1 }, (_, i) => { const p = new Vector3(); ghostAt(ghost, i * RATE, p, q); return p; });
  const worth = path.slice(1).map((p, i) => 0.2 + p.distanceTo(path[i]) / RATE / 3), t = { ghost, moves, path, worth, full: worth.reduce((a, b) => a + b, 0) }; made.set(s.id, t); return t;
}

/** Metres and seconds: this near counts in full, and this much more counts for nothing. The time is worth 40 of 100 points. */
export const RULE = { near: 1, far: 2.5, soon: 0.3, late: 0.9, time: 0.4, window: 1.2 };
const part = (v: number, full: number, none: number) => Math.max(0, Math.min(1, 1 - (v - full) / none));

/** Copy the pilot: watch a short flight, then repeat it. Points for being at the same places, at the same times. */
export class Copy extends ModeFlight {
  readonly track: Track; phase: 'watch' | 'fly' = 'watch';
  /** Seconds into the shown flight. It begins a little below zero. */
  seen = -1;
  /** Metres to where the pilot was at this moment. */
  off = 0; private place = 0; private late = 0; private sum = 0; private flown = 0; private n = 0; private move = -1;
  private readonly q = new Quaternion(); private readonly p = new Vector3(); private readonly was = new Vector3();
  constructor(map: MapDef, drone: Drone, emit: ((e: FreeEvent) => void) | undefined, readonly show: Show, /** Fly behind the see-through drone. */ readonly help: boolean) { super(map, drone, emit); this.track = track(show); }

  private get total() { return this.track.path.length - 1; }
  /** Points up to now, of 100, as if the rest were missed. */
  get score() { return Math.round((this.sum / this.track.full) * 100); }
  /** The part of the points for the place and for the time, over what was flown so far. */
  get parts(): [number, number] { return this.flown ? [this.place / this.flown, this.late / this.flown] : [0, 0]; }

  /** Restart: skips the show, begins the try again, or shows the flight once more when the try has not begun. */
  override reset() {
    if (!this.track) return super.reset(); // While the flight is being made.
    const again = this.phase === 'fly' && !this.started; this.turn(); if (again) { this.phase = 'watch'; this.seen = -1; }
  }
  private turn() { super.reset(); this.phase = 'fly'; this.started = false; this.clock = this.flown = this.sum = this.n = this.place = this.late = this.off = 0; this.move = -1; }
  override crashed() { this.sound('bad'); }

  override tick(sticks: Sticks) {
    if (this.phase === 'fly' || this.result) return super.tick(sticks);
    // The pilot's own drone shows the flight, so every camera can watch it.
    const d = this.drone, g = this.track.ghost; this.seen += STEP; d.time += STEP;
    ghostAt(g, Math.max(0, Math.min(g.time, this.seen)), this.p, this.q); d.vel.copy(this.p).sub(this.was).divideScalar(STEP).clampLength(0, 12); this.was.copy(this.p); d.show(this.p, this.q);
    d.onGround = this.seen < 0; d.armed = true; d.power = 0.35; this.goal = null; this.progress = Math.max(0, this.seen / g.time);
    this.text = this.seen < 0 ? 'Watch this flight. Then you repeat it.' : `Watch: ${this.say(this.seen)}`; this.status = `Move ${this.at(this.seen) + 1} of ${this.track.moves.length}`;
    if (this.seen > g.time + 0.8) { this.turn(); this.sound('good'); }
  }
  private at(t: number) { const m = this.track.moves; let i = m.length - 1; while (i > 0 && m[i].from > t) i--; return i; }
  private say(t: number) { return this.track.moves[this.at(t)].say; }

  update() {
    const t = this.clock, { path, ghost, moves } = this.track, d = this.drone, i = this.at(t);
    if (this.started && i !== this.move) { if (this.move >= 0 && this.show.level !== 'hard') this.sound('tick'); this.move = i; }
    if (this.started && !d.crashed && t >= this.n * RATE && this.n < this.total) this.judge(this.n);
    ghostAt(ghost, Math.min(ghost.time, t), this.p, this.q); this.off = this.started ? d.pos.distanceTo(this.p) : 0;
    this.goal = this.help ? { at: this.p.toArray(), r: RULE.near, tall: RULE.near, label: `pilot ${this.off.toFixed(0)} m`, color: '#ff2fa8' } : this.show.level === 'hard' ? null : { at: moves[i].to, r: 1.2, tall: 1, label: 'next place' };
    const hint = this.show.level === 'hard' ? 'Repeat the flight from memory.' : moves[i].say;
    this.text = !this.started ? `Your turn. ${this.show.level === 'hard' ? 'Remember the way. ' : ''}{Arm}, then {t+}. Restart shows the flight again.` : d.crashed ? 'Crash. The try begins again.' : hint;
    this.status = `Points ${this.score}   ${this.show.level === 'hard' ? '' : `Off ${this.off.toFixed(1)} m   `}${t.toFixed(0)}/${ghost.time.toFixed(0)} s`; this.progress = t / ghost.time;
    if (t >= path.length * RATE - RATE && this.started) {
      const [a, b] = this.parts, s = this.score; this.sound(s >= 70 ? 'great' : 'good');
      this.result = { title: s >= 85 ? 'Just like the pilot' : s >= 60 ? 'A good copy' : 'Try it once more', rows: [['Points of 100', String(s)], ['Same place', `${Math.round(a * 100)}%`], ['Same time', `${Math.round(b * 100)}%`], ['Crashes', String(this.crashes)]] };
    }
  }
  /** Look for the nearest place of the pilot a little earlier or later. How far it is gives the place, how much earlier or later gives the time. */
  private judge(k: number) {
    const { path } = this.track, w = Math.round(RULE.window / RATE), p = this.drone.pos; let best = Infinity, dist = 0, late = 0; this.n++;
    for (let i = Math.max(0, k - w); i <= Math.min(path.length - 1, k + w); i++) { const m = p.distanceTo(path[i]), s = Math.abs(i - k) * RATE, cost = m + s * 0.5; if (cost < best) { best = cost; dist = m; late = s; } }
    const a = part(dist, RULE.near, RULE.far), b = part(late, RULE.soon, RULE.late) * (a > 0 ? 1 : 0); const g = this.track.worth[k]; this.flown += g; this.place += a * g; this.late += b * g; this.sum += g * a * (1 - RULE.time + RULE.time * b);
  }
}
