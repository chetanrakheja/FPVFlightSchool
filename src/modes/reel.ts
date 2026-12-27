import { MathUtils } from 'three';
import type { Drone, Sticks } from '../sim/drone';
import type { Shot } from './films';

/** What a take is worth, part by part. Together 100 points. */
export const WORTH = { hands: 20, movement: 20, picture: 35, speed: 20, line: 5 } as const;
export type Part = keyof typeof WORTH;
export const PARTS = Object.keys(WORTH) as Part[];
export const LABEL: Record<Part, string> = { hands: 'Smooth sticks', movement: 'Smooth movement', picture: 'Subject in the picture', speed: 'Steady speed', line: 'On the line' };

/** 1 up to `good`, 0 from `bad`, and a straight line between them. */
const grade = (v: number, good: number, bad: number) => MathUtils.clamp((bad - v) / (bad - good), 0, 1);
/** Seconds between two looks at the flight. */
const LOOK = 0.05;
/** The start of a take does not count for speed: the drone begins from rest. */
const RUN_UP = 3;

/** Measures one take. It knows nothing about the screen, so tests can judge a flight with it. */
export class Reel {
  time = 0;
  private wait = 0; private looks = 0;
  private slow: number[] | null = null; private shake = 0; private steps = 0;
  private readonly v: [number, number, number, number, number][] = []; private jerk = 0; private jerks = 0;
  private seen = 0; private lost = 0;
  private n = 0; private sum = 0; private square = 0; private low = Infinity; private high = 0; private pace: number | null = null;
  private near = 0; private worst = 0;
  constructor(readonly shot: Shot) {}

  /** Every physics step: sticks. Twenty times a second: everything else. `x` and `y` are the place of the subject in the picture, `off` the metres from the line. */
  add(dt: number, d: Drone, s: Sticks, at: { x: number; y: number; front: boolean }, off: number) {
    this.time += dt;
    const now = [s.roll, s.pitch, s.yaw, s.throttle * 2 - 1]; this.slow ??= [...now];
    // The fast part of the stick movement: what is left after a slow average is taken away.
    now.forEach((v, i) => { this.slow![i] += (v - this.slow![i]) * Math.min(1, dt / 0.35); this.shake += (v - this.slow![i]) ** 2; }); this.steps++;
    if ((this.wait += dt) < LOOK) return;
    this.wait -= LOOK; this.looks++;
    // A steady change of speed or of the turn is smooth. A sudden start or stop of that change is not.
    const v = this.v; v.push([d.vel.x, d.vel.y, d.vel.z, MathUtils.radToDeg(d.omega.y) / 12, d.camera / 12]); if (v.length > 11) v.shift();
    if (v.length === 11) { const [a, b, c] = [v[0], v[5], v[10]]; this.jerk += Math.hypot(...c.slice(0, 3).map((q, i) => q - 2 * b[i] + a[i]), c[3] - 2 * b[3] + a[3], c[4] - 2 * b[4] + a[4]) ** 2; this.jerks++; }
    // Full marks inside the box in the middle, none at the edge of the picture.
    const [px, py] = this.shot.place, out = at.front ? Math.max(Math.abs(at.x - px), Math.abs(at.y - py)) : 9;
    this.seen += grade(out, BOX, 1); if (out > 1) this.lost++;
    this.near += grade(off, 1.5, 6); this.worst = Math.max(this.worst, off);
    const speed = d.speed; this.pace = this.pace === null ? speed : this.pace + (speed - this.pace) * 0.2;
    if (this.time > RUN_UP) { this.n++; this.sum += speed; this.square += speed * speed; this.low = Math.min(this.low, this.pace); this.high = Math.max(this.high, this.pace); }
  }
  get mean() { return this.n ? this.sum / this.n : 0; }
  /** The raw measures, for tuning and tests. */
  get raw() {
    const mean = this.mean, spread = this.n ? Math.sqrt(Math.max(0, this.square / this.n - mean * mean)) / Math.max(0.3, mean) : 1;
    return { shake: Math.sqrt(this.shake / Math.max(1, this.steps)), jerk: Math.sqrt(this.jerk / Math.max(1, this.jerks)), spread };
  }
  /** Points for each part. */
  get points(): Record<Part, number> {
    const { shake, jerk, spread } = this.raw, [lo, hi] = this.shot.speed, mean = this.mean, wrong = mean > hi ? (mean - hi) / hi : mean < lo ? (lo - mean) / lo : 0, looks = Math.max(1, this.looks);
    const part: Record<Part, number> = { hands: grade(shake, 0.05, 0.4), movement: grade(jerk, 0.2, 0.8), picture: this.seen / looks, speed: grade(spread, 0.12, 0.6) * grade(wrong, 0, 0.8), line: this.near / looks };
    for (const p of PARTS) part[p] *= WORTH[p]; return part;
  }
  get total() { const p = this.points; return Math.round(PARTS.reduce((n, k) => n + p[k], 0)); }

  /** What went wrong, in plain words, for a part that lost points. */
  why(p: Part): string {
    const { what, speed: [lo, hi] } = this.shot, away = Math.round((this.lost / Math.max(1, this.looks)) * 100), m = (v: number) => v.toFixed(1);
    if (p === 'hands') return 'Your sticks moved in jerks. Push slowly, hold, and let go slowly.';
    if (p === 'movement') return 'The drone or its camera started and stopped suddenly. Begin each turn and each move softly.';
    if (p === 'picture') return away >= 5 ? `The ${what} was out of the picture for ${away}% of the shot. Turn and tilt sooner.` : `The ${what} was often far from the middle of the picture. Keep it in the small box.`;
    if (p === 'line') return `You left the line by up to ${Math.round(this.worst)} m. Watch your height and your distance.`;
    if (this.mean > hi) return `Too fast: ${m(this.mean)} m/s. Stay under ${m(hi)} m/s.`;
    if (this.mean < lo) return `Too slow: ${m(this.mean)} m/s. Try at least ${m(lo)} m/s.`;
    return `Your speed changed between ${m(this.low)} and ${m(this.high)} m/s. Find one speed and keep it.`;
  }
}
/** Half the size of the small box in the middle of the picture. */
export const BOX = 0.35;
