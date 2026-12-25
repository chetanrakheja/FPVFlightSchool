import { MathUtils } from 'three';
import type { Drone } from '../sim/drone';

export type TrickId = 'roll' | 'roll2' | 'roll3' | 'flipb' | 'flipb2' | 'flipf' | 'flipf2' | 'spin' | 'spin2' | 'hang' | 'splits' | 'halfloop' | 'powerloop';
export interface TrickInfo { id: TrickId; name: string; points: number; how: string; lesson?: string }

/** In the order to learn them. */
export const TRICKS: TrickInfo[] = [
  { id: 'spin', name: 'Spin', points: 50, how: 'Hover high, then hold full yaw until you have turned all the way round.', lesson: 'nosein' },
  { id: 'roll', name: 'Roll', points: 100, how: 'Climb a little, then full roll to one side until you are level again.', lesson: 'roll' },
  { id: 'flipb', name: 'Back flip', points: 100, how: 'Climb a little, then pull the pitch stick fully back until you are level again.', lesson: 'flip' },
  { id: 'flipf', name: 'Front flip', points: 100, how: 'Climb a little, then push the pitch stick fully forward until you are level again.', lesson: 'flip' },
  { id: 'spin2', name: 'Double spin', points: 150, how: 'A spin, but keep turning for two full turns.', lesson: 'nosein' },
  { id: 'splits', name: 'Split-S', points: 150, how: 'From high up: half a roll, then pull back. You end lower, going the other way.', lesson: 'splits' },
  { id: 'hang', name: 'Inverted hang', points: 150, how: 'Climb fast, roll upside down, and stay there for a moment before you roll back.', lesson: 'recovery' },
  { id: 'halfloop', name: 'Half loop', points: 200, how: 'Fly fast, pull back until you are upside down, then roll level. You end up going the other way.', lesson: 'powerloop' },
  { id: 'powerloop', name: 'Power loop', points: 250, how: 'Fly fast, then pull back with power for one big circle in the air.', lesson: 'powerloop' },
  { id: 'roll2', name: 'Double roll', points: 250, how: 'Two rolls the same way without a stop between them. Start higher.', lesson: 'roll' },
  { id: 'flipb2', name: 'Double back flip', points: 250, how: 'Two back flips without a stop between them. Start higher.', lesson: 'flip' },
  { id: 'flipf2', name: 'Double front flip', points: 250, how: 'Two front flips without a stop between them. Start higher.', lesson: 'flip' },
  { id: 'roll3', name: 'Triple roll', points: 450, how: 'Three rolls the same way without a stop. Start very high.', lesson: 'roll' },
];
export const trick = (id: string) => TRICKS.find((t) => t.id === id);

const LEVEL = 0.7, OVER = -0.7, SLOW = MathUtils.degToRad(150), SETTLE = 0.12;
const apart = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180);

/**
 * Names a trick once it is finished and the drone is level, under control and still flying.
 * A trick starts when the drone tips well past level and must go through upside down, so banked turns never count.
 */
export class TrickFinder {
  private ready = false; private busy = false;
  private roll = 0; private pitch = 0; private at: { roll: number; pitch: number } | null = null;
  private y = 0; private top = 0; private low = 0; private heading = 0; private hang = 0; private calm = 0; private path = 0; private pathAt: number | null = null; private fx = 0; private fz = 0; private back = false;
  private yaw = 0; private track = 0; private trackAt: number | null = null; private slow = 0;
  reset() { this.ready = this.busy = false; this.endSpin(); }
  private endSpin() { this.yaw = this.track = this.slow = 0; this.trackAt = null; }

  update(dt: number, d: Drone): TrickId[] {
    if (d.crashed || d.onGround || !d.armed || d.freeze > 0) { this.reset(); return []; }
    const up = d.up.y, out: TrickId[] = [], deg = MathUtils.radToDeg(dt);
    if (!this.busy) {
      if (up >= LEVEL) { this.ready = true; const s = this.spin(dt, d); if (s) out.push(s); return out; }
      if (!this.ready) return out; // Appeared or tumbled into this position: wait until it is level once.
      this.busy = true; this.ready = false; this.endSpin();
      this.roll = this.pitch = this.hang = this.calm = this.path = 0; this.at = null; this.pathAt = null; this.back = false;
      this.y = this.top = this.low = d.pos.y; this.heading = d.heading;
      const v = Math.hypot(d.vel.x, d.vel.z) || 1; this.fx = d.vel.x / v; this.fz = d.vel.z / v;
    }
    this.roll -= d.omega.z * deg; this.pitch += d.omega.x * deg;
    this.top = Math.max(this.top, d.pos.y); this.low = Math.min(this.low, d.pos.y);
    // Which way the drone moves, seen from the side: a loop turns this all the way round, a flip does not.
    const on = d.vel.x * this.fx + d.vel.z * this.fz;
    if (Math.hypot(on, d.vel.y) > 1.5) { const a = MathUtils.radToDeg(Math.atan2(d.vel.y, on)); if (this.pathAt !== null) this.path += ((a - this.pathAt + 540) % 360) - 180; this.pathAt = a; }
    if (up < OVER) {
      this.at ??= { roll: this.roll, pitch: this.pitch };
      if (Math.hypot(d.omega.x, d.omega.y, d.omega.z) < 1.6) this.hang += dt;
      if (on < -1.5) this.back = true;
    }
    this.calm = up >= LEVEL && Math.hypot(d.omega.x, d.omega.z) < SLOW ? this.calm + dt : 0;
    if (this.calm < SETTLE) return out;
    this.busy = false; this.ready = true;
    return this.name(d);
  }

  private name(d: Drone): TrickId[] {
    const { roll, pitch, at } = this, R = Math.abs(roll), P = Math.abs(pitch), out: TrickId[] = [];
    if (!at) return out;
    const turned = apart(this.heading, d.heading), r2 = Math.abs(roll - at.roll), p2 = pitch - at.pitch;
    const rolls = Math.floor((R + 110) / 360), flips = Math.floor((P + 110) / 360);
    if (this.hang >= 0.6) out.push('hang');
    if (Math.abs(at.roll) > 70 && Math.abs(at.pitch) < 60 && p2 > 70 && r2 < 80 && turned > 120 && d.pos.y < this.y - 1) out.push('splits');
    else if (at.pitch > 70 && Math.abs(at.roll) < 60 && r2 > 70 && Math.abs(p2) < 80 && turned > 120 && this.top > this.y + 2) out.push('halfloop');
    else if (rolls && R > P * 1.6) out.push(rolls > 2 ? 'roll3' : rolls > 1 ? 'roll2' : 'roll');
    else if (flips && P > R * 1.6) {
      if (pitch > 0 && flips === 1 && this.back && this.path > 200 && this.top > this.y + 2) return ['powerloop'];
      out.push(pitch > 0 ? (flips > 1 ? 'flipb2' : 'flipb') : flips > 1 ? 'flipf2' : 'flipf');
    }
    return out;
  }

  /** A full turn on the spot, faster than anybody turns in normal flying. A tight circle does not count: there the path turns too. */
  private spin(dt: number, d: Drone): TrickId | null {
    const rate = -MathUtils.radToDeg(d.omega.y);
    if (Math.abs(rate) > 170 && (this.yaw === 0 || Math.sign(rate) === Math.sign(this.yaw))) {
      this.yaw += rate * dt; this.slow = 0;
      if (Math.hypot(d.vel.x, d.vel.z) > 3) { const a = MathUtils.radToDeg(Math.atan2(d.vel.x, -d.vel.z)); if (this.trackAt !== null) this.track += ((a - this.trackAt + 540) % 360) - 180; this.trackAt = a; } else this.trackAt = null;
      return null;
    }
    if (!this.yaw) return null;
    this.slow += dt; if (this.slow < SETTLE) return null;
    const turns = Math.floor((Math.abs(this.yaw) + 25) / 360), circling = Math.abs(this.track) > 180; this.endSpin();
    return circling || !turns ? null : turns > 1 ? 'spin2' : 'spin';
  }
}

/** Seconds to start the next trick, so that it joins the ones before. */
export const JOIN = 3;
export interface Combo { tricks: TrickId[]; score: number; left: number }
export type TrickEvent = { t: 'trick'; id: TrickId } | { t: 'bank'; tricks: TrickId[]; score: number } | { t: 'lost' };

/** All the points added up, times the number of different tricks. */
export const comboScore = (l: TrickId[]) => l.reduce((n, id) => n + trick(id)!.points, 0) * new Set(l).size;

/** Joins tricks into a score. It is safe once three seconds pass without a new one. A crash or a restart before that loses it. */
export class TrickCounter {
  combo: Combo = { tricks: [], score: 0, left: 0 };
  private readonly find = new TrickFinder();
  reset(): TrickEvent[] { const had = this.combo.tricks.length > 0; this.find.reset(); this.combo = { tricks: [], score: 0, left: 0 }; return had ? [{ t: 'lost' }] : []; }
  update(dt: number, d: Drone): TrickEvent[] {
    if (d.crashed) return this.reset();
    const out: TrickEvent[] = [], c = this.combo;
    for (const id of this.find.update(dt, d)) { c.tricks.push(id); c.score = comboScore(c.tricks); c.left = JOIN; out.push({ t: 'trick', id }); }
    // Upside down the clock stands still: the next trick has already begun.
    if (c.tricks.length && !out.length && d.up.y > LEVEL && (c.left -= dt) <= 0) { out.push({ t: 'bank', tricks: c.tricks, score: c.score }); this.combo = { tricks: [], score: 0, left: 0 }; }
    return out;
  }
}
