import type { FreeEvent } from '../race/free';
import { GateWatch } from '../lessons/runner';
import type { Drone } from '../sim/drone';
import type { Tight } from './tight';
import { tightMap } from './tight';
import { ModeFlight } from './types';

export const POINTS = { full: 1000, touch: 50, second: 10 };

/** Precision: a short course through tight openings. Every touch costs points, and so does every second. A crash ends the run. */
export class Precision extends ModeFlight {
  gate = 0; touches = 0; finished = false;
  private readonly watch = new GateWatch();
  private touching = false; private quiet = 0; private high = false; private note = 0;
  constructor(readonly course: Tight, drone: Drone, emit?: (e: FreeEvent) => void) { super(tightMap(course), drone, emit); }
  get points() { return Math.max(0, Math.round(POINTS.full - this.touches * POINTS.touch - this.clock * POINTS.second)); }
  /** Going back to the start begins the course again, with a new clock. */
  override reset() { super.reset(); this.watch?.reset(); this.gate = this.touches = this.clock = 0; this.started = this.touching = this.high = false; }

  private touch(dt: number) {
    const d = this.drone, foot = this.world.heightAt(d.pos.x, d.pos.z); let hit = false;
    this.world.collide(d.pos, d.spec.radius + 0.015, () => { hit = true; });
    // Standing on the ground before take-off is no touch. Coming back down is one.
    if (d.pos.y - foot > 0.4) this.high = true; if (d.onGround && this.high) { hit = true; this.high = false; }
    this.quiet = hit ? 0 : this.quiet + dt; this.note -= dt;
    // Scraping along a wall is one touch, until the drone has been clear of it for a moment.
    if (hit && !this.touching) { this.touching = true; this.touches++; this.note = 1.5; this.sound('bad'); }
    if (this.quiet > 0.4) this.touching = false;
  }
  update(dt: number) {
    const d = this.drone, gates = this.course.gates;
    if (this.started && !d.crashed) this.touch(dt);
    if (this.started && !d.crashed && this.watch.update(gates[this.gate], d) === 'pass') {
      this.gate++; this.watch.reset(); this.sound(this.gate < gates.length ? 'good' : 'great'); this.finished = this.gate === gates.length;
    }
    const g = gates[Math.min(this.gate, gates.length - 1)];
    this.goal = { at: g.at, r: g.w / 2, tall: g.h / 2 };
    this.text = !this.started ? '{Arm}, then {t+}. The clock starts when you lift off.' : this.note > 0 ? `Touched! ${POINTS.touch} points lost.` : `Opening ${this.gate + 1} of ${gates.length}. Slow is smooth.`;
    this.status = `Points ${this.points}   Touches ${this.touches}   ${this.clock.toFixed(1)} s`; this.progress = this.gate / gates.length;
    if (this.finished || d.crashed) this.result = { title: this.finished ? 'Course finished' : 'Crash. The run is over', rows: [['Points', this.finished ? String(this.points) : 'none'], ['Openings', `${this.gate} of ${gates.length}`], ['Touches', String(this.touches)], ['Time', `${this.clock.toFixed(1)} s`]] };
  }
}
