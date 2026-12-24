import { MathUtils } from 'three';
import { DRONES, type Drone, type Spawn, type Sticks } from '../sim/drone';
import { headingVec, World, type Gate } from '../sim/world';
import { getMap } from '../sim/maps';
import { lessonGates } from './curriculum';
import type { Axis, Lesson, Step } from './types';

export type RunnerEvent = 'step' | 'gate' | 'crash' | 'retry' | 'done' | 'missed';

/** Which side of a gate was the drone on, and did it go through the opening? */
export class GateWatch {
  private last = 0;
  private primed = false;
  reset() { this.primed = false; }
  /** 'pass' through the opening, 'miss' when crossing its plane close by but outside. */
  update(g: Gate, d: Drone): 'pass' | 'miss' | null {
    const f = headingVec(g.heading);
    const dx = d.pos.x - g.at[0], dy = d.pos.y - g.at[1], dz = d.pos.z - g.at[2];
    const along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
    const crossed = this.primed && this.last < 0 && along >= 0;
    this.last = along; this.primed = true;
    if (!crossed) return null;
    if (side < g.w / 2 && Math.abs(dy) < g.h / 2) return 'pass';
    return side < g.w * 2 && Math.abs(dy) < g.h * 2.5 ? 'miss' : null;
  }
}

/** Adds up rotation since the drone was last level and calm, so tricks can be recognised. */
export class TrickWatch {
  roll = 0; pitch = 0;
  private calm = 0;
  private startAlt = 0; peak = 0; private startHeading = 0;
  private rollAtInverted: number | null = null;
  reset(d: Drone) {
    this.roll = this.pitch = this.calm = 0;
    this.startAlt = this.peak = d.pos.y; this.startHeading = d.heading; this.rollAtInverted = null;
  }
  update(dt: number, d: Drone): { roll: boolean; flip: boolean; splits: boolean; powerloop: boolean } {
    this.roll -= MathUtils.radToDeg(d.omega.z) * dt;
    this.pitch += MathUtils.radToDeg(d.omega.x) * dt;
    this.peak = Math.max(this.peak, d.pos.y);
    if (d.up.y < -0.8 && this.rollAtInverted === null) this.rollAtInverted = this.roll;
    const level = d.up.y > 0.8;
    const turned = Math.abs(((d.heading - this.startHeading + 540) % 360) - 180);
    const res = {
      roll: level && Math.abs(this.roll) > 320,
      flip: level && Math.abs(this.pitch) > 320,
      splits: level && Math.abs(this.rollAtInverted ?? 0) > 130 && this.pitch > 110 && turned > 120 && d.pos.y < this.startAlt - 1,
      powerloop: level && this.pitch > 310 && this.peak > this.startAlt + 3,
    };
    this.calm = level && d.omega.length() < 0.7 ? this.calm + dt : 0;
    if (this.calm > 0.35 && !Object.values(res).some(Boolean)) this.reset(d);
    return res;
  }
}

/** Runs one lesson. Knows nothing about graphics or browsers, so tests can fly it too. */
export class LessonRunner {
  readonly world: World;
  index = 0;
  gateIndex = 0;
  /** Progress on holds, 0..1. */
  hold = 0;
  stepTime = 0;
  time = 0;
  crashes = 0;
  retries = 0;
  done = false;
  /** Live coaching: what is wrong right now. */
  coach = '';
  /** Set when a step was restarted, to explain why. */
  notice = '';
  noticeUntil = 0;
  /** Lets a quiz answer be shown before moving on. */
  picked: number | null = null;
  readonly gateWatch = new GateWatch();
  readonly tricks = new TrickWatch();
  private crashAt = 0;
  private touched = false;
  private lastStart: Spawn;

  constructor(readonly lesson: Lesson, readonly drone: Drone, private emit: (e: RunnerEvent) => void = () => {}) {
    const map = getMap(lesson.map);
    // The race map already contains its own gates.
    this.world = new World(map, lesson.map === 'race' ? [] : lessonGates(lesson));
    drone.spec = DRONES.trainer;
    drone.mode = lesson.mode;
    drone.batteryOn = false; drone.charge = 1;
    drone.wind.set(lesson.wind?.x ?? 0, 0, lesson.wind?.z ?? 0);
    drone.gust = lesson.wind?.gust ?? 0;
    this.lastStart = lesson.steps[0].start ?? { at: map.start.at, heading: map.start.heading };
    drone.spawn(this.lastStart, this.world);
    this.enter();
  }

  get step(): Step { return this.lesson.steps[Math.min(this.index, this.lesson.steps.length - 1)]; }
  get stars() { return !this.done ? 0 : 1 + (this.crashes + this.retries === 0 ? 1 : 0) + (this.time <= this.lesson.par ? 1 : 0); }
  get timeLeft() { return this.step.limit ? Math.max(0, this.step.limit - this.stepTime) : null; }

  private enter() {
    const s = this.step;
    this.gateIndex = 0; this.hold = 0; this.stepTime = 0; this.coach = ''; this.picked = null; this.touched = false;
    if (s.start) { this.lastStart = s.start; this.drone.spawn(s.start, this.world); }
    this.drone.shake = s.kind === 'disarm' ? s.shake ?? 0 : 0;
    this.gateWatch.reset(); this.tricks.reset(this.drone);
  }

  private next() {
    // A safe place to come back to after a crash: where the last finished task ended.
    const s = this.step;
    if (s.kind === 'hover') this.lastStart = { at: s.at, heading: s.heading ?? this.drone.heading, air: true };
    if (s.kind === 'gates') { const g = s.gates[s.gates.length - 1]; this.lastStart = { at: g.at, heading: g.heading, air: true }; }
    this.index++;
    if (this.index >= this.lesson.steps.length) { this.done = true; this.emit('done'); return; }
    this.enter();
    this.emit('step');
  }

  /** Put the drone back at the last safe place. */
  respawn() {
    const s = this.step;
    let at = s.start ?? this.lastStart;
    if (s.kind === 'gates' && this.gateIndex > 0) {
      const g = s.gates[this.gateIndex - 1];
      at = { at: g.at, heading: g.heading, air: true };
    } else { this.hold = 0; }
    this.drone.spawn(at, this.world);
    this.drone.shake = s.kind === 'disarm' ? s.shake ?? 0 : 0;
    this.stepTime = 0; this.crashAt = 0; this.touched = false;
    this.gateWatch.reset(); this.tricks.reset(this.drone);
  }

  private say(text: string) { this.notice = text; this.noticeUntil = this.time + 4; }

  private retry(why: string) { this.retries++; this.say(why); this.respawn(); this.emit('retry'); }

  answer(i: number) {
    const s = this.step;
    if (s.kind !== 'quiz' || this.picked === s.answer) return;
    if (i !== s.answer && this.picked === null) this.retries++;
    this.picked = i;
  }
  continueQuiz() { const s = this.step; if (s.kind === 'quiz' && this.picked === s.answer) this.next(); }

  update(dt: number, sticks: Sticks) {
    if (this.done) return;
    const d = this.drone, s = this.step;
    this.time += dt;
    if (d.freeze > 0) return;
    this.stepTime += dt;

    if (d.crashed) {
      if (!this.crashAt) { this.crashAt = this.time; this.crashes++; this.emit('crash'); }
      if (this.time - this.crashAt > 1.6) this.respawn();
      return;
    }
    if (s.limit && this.stepTime > s.limit) return this.retry('Out of time. Try again.');
    if (this.breach()) return;

    // In the air, unarmed, with nowhere to go: treat it as a restart, not a puzzle.
    if (!d.armed && d.onGround && this.stepTime > 4 && this.lastStart.air && s.kind !== 'land' && s.kind !== 'disarm') return this.retry('You landed. Starting again from the last point.');

    switch (s.kind) {
      case 'stick': {
        const v = s.axis === 'throttle' ? sticks.throttle * 2 - 1 : sticks[s.axis];
        const other = (['yaw', 'pitch', 'roll'] as Axis[]).find((a) => a !== s.axis && Math.abs(sticks[a]) > 0.75);
        this.coach = v * s.dir < -0.6 && s.axis !== 'throttle' ? 'That is the opposite way.' : other && v * s.dir < 0.4 ? `That is ${other}. Try the other stick.` : '';
        this.keep(v * s.dir > 0.85, 0.3, dt);
        break;
      }
      case 'arm': if (d.armed) this.next(); break;
      case 'disarm':
        if (!d.armed) this.next();
        break;
      case 'hover': {
        const dx = d.pos.x - s.at[0], dy = d.pos.y - s.at[1], dz = d.pos.z - s.at[2];
        const off = Math.hypot(dx, dz);
        const turn = s.heading === undefined ? 0 : ((s.heading - d.heading + 540) % 360) - 180;
        this.coach = d.onGround && d.armed ? 'More throttle.' : d.onGround ? 'Arm first: throttle down, then the arm switch.'
          : dy > s.tall ? 'Too high. Ease the throttle.' : dy < -s.tall ? 'Too low. A little more throttle.'
          : off > s.r ? (off > s.r * 3 ? 'Fly to the box.' : 'Drifting out of the box.')
          : Math.abs(turn) > 25 ? `Turn the nose ${turn > 0 ? 'right' : 'left'}.` : '';
        this.keep(!this.coach, s.hold, dt);
        break;
      }
      case 'gates': {
        const g = s.gates[this.gateIndex];
        const dy = d.pos.y - g.at[1];
        this.coach = d.onGround && !d.armed ? 'Arm first: throttle down, then the arm switch.' : dy > g.h * 0.8 ? 'You are high.' : dy < -g.h * 0.8 ? 'You are low.' : '';
        const r = this.gateWatch.update(g, d);
        if (r === 'miss') { this.say('Missed it. Go round and try that one again.'); this.emit('missed'); }
        if (r === 'pass') {
          this.gateIndex++; this.gateWatch.reset(); this.emit('gate');
          if (this.gateIndex >= s.gates.length) this.next();
        }
        break;
      }
      case 'altitude':
        if ((s.above !== undefined && d.pos.y > s.above) || (s.below !== undefined && d.pos.y < s.below)) this.next();
        break;
      case 'recover': {
        this.coach = d.up.y < 0 ? 'Upside down: throttle off.' : d.up.y < 0.9 ? 'Level the horizon.' : Math.abs(d.vel.y) > 2 ? (d.vel.y < 0 ? 'Sinking: add power.' : 'Climbing: ease off.') : '';
        this.keep(d.up.y > 0.9 && Math.abs(d.vel.y) < 2 && !d.onGround, s.hold, dt);
        break;
      }
      case 'trick': {
        this.coach = d.up.y < -0.2 && s.trick !== 'powerloop' && sticks.throttle > 0.5 ? 'Power off while upside down.' : '';
        if (this.tricks.update(dt, d)[s.trick]) this.next();
        break;
      }
      case 'land': {
        const off = Math.hypot(d.pos.x - s.at[0], d.pos.z - s.at[1]);
        if (!d.onGround) { this.touched = false; this.coach = off < s.r ? 'Over the pad. Come down slowly.' : ''; }
        else if (off > s.r) this.coach = d.armed ? 'Not on the pad. Lift off and try again.' : 'Not on the pad. Arm and lift off again.';
        else { this.touched = true; this.coach = 'Down. Throttle to zero and disarm.'; }
        if (this.touched && !d.armed) this.next();
        break;
      }
      case 'quiz': break;
    }
  }

  private breach(): boolean {
    const { zones, ceiling } = this.lesson, p = this.drone.pos;
    if (this.drone.onGround) return false;
    for (const z of zones ?? []) if (Math.hypot(p.x - z.at[0], p.z - z.at[1]) < z.r) {
      this.retry(z.kind === 'red' ? 'Red zone. Only the Central Government can allow a flight there.' : 'Yellow zone. You need permission from air traffic control.');
      return true;
    }
    if (ceiling && p.y > ceiling) { this.retry('Above the ceiling. That airspace is yellow.'); return true; }
    return false;
  }

  private keep(ok: boolean, seconds: number, dt: number) {
    this.hold = MathUtils.clamp(this.hold + (ok ? dt : -dt * 1.5) / seconds, 0, 1);
    if (this.hold >= 1) this.next();
  }
}
