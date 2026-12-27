import { MathUtils } from 'three';
import { DRONES, type Drone, type Spawn, type Sticks } from '../sim/drone';
import { headingVec, World, type Gate } from '../sim/world';
import { getMap } from '../sim/maps';
import { chargerAt, recharge, type Charger } from '../sim/chargers';
import type { Cargo, Load } from '../sim/load';
import { Traffic } from '../sim/traffic';
import { lessonGates } from './curriculum';
import { inAcro } from './acro';
import { makeJob, type Job, type JobEvent } from './jobs';
import { LOST, PATIENCE, Signal, WEAK } from './signal';
import { against, trouble } from './trouble';
import type { Axis, Lesson, Step } from './types';

export type RunnerEvent = 'step' | 'gate' | 'crash' | 'retry' | 'done' | 'missed' | JobEvent;

/** Which side of a gate was the drone on, and did it go through the opening? */
export class GateWatch {
  private last = 0;
  private primed = false;
  reset() { this.primed = false; }
  /** 'pass' through the opening, 'miss' when crossing its plane close by but outside, 'back' through the opening from the wrong side. */
  update(g: Gate, d: Drone): 'pass' | 'miss' | 'back' | null {
    const f = headingVec(g.heading);
    const dx = d.pos.x - g.at[0], dy = d.pos.y - g.at[1], dz = d.pos.z - g.at[2];
    const along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
    const crossed = this.primed && this.last < 0 && along >= 0, back = this.primed && this.last >= 0 && along < 0;
    this.last = along; this.primed = true;
    if (!crossed && !back) return null;
    if (side < g.w / 2 && Math.abs(dy) < g.h / 2) return back ? 'back' : 'pass';
    if (back) return null;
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

/** Steps that may lead into the noise on purpose, to show it. */
const SHOWN = ['signal', 'gates', 'hover'];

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
  /** True while a hold is counting. */
  ok = false;
  /** How far a stick must move in the first lesson. Keys and touch sticks reach less far than a radio. */
  reach = 0.85;
  /** Sticks that rest in the middle: throttle is measured from there. Null for a radio. */
  restThrottle: number | null = null;
  /** Set when a step was restarted, to explain why. */
  notice = '';
  noticeUntil = 0;
  /** Lets a quiz answer be shown before moving on. */
  picked: number | null = null;
  /** The practical task of this step, if it is one. */
  job: Job | null = null;
  /** Cargo: the one in use, what the drone carries between steps, and loads already delivered. */
  load: Load | null = null; carrying: Cargo | null = null;
  readonly placed: Load[] = [];
  readonly gateWatch = new GateWatch();
  readonly tricks = new TrickWatch();
  /** The charging pads that work in this lesson, and the video signal if it can be lost. */
  readonly pads: Charger[];
  readonly signal: Signal | null;
  /** The picture from the camera is gone for a moment. */
  blind = false;
  private readonly rough: boolean;
  /** Moving things of the map, only when the lesson asks for them. */
  readonly traffic: Traffic | null;
  private readonly benchPose = { x: 0, y: 0, z: 0 };
  private crashAt = 0;
  private touched = false;
  /** Battery when this step began: a crash never takes away more than was used since. */
  private full = 1;
  /** How often the battery got empty in this step. */
  private empties = 0;
  /** Crashes and restarts before this try began. */
  private before = 0;
  private lastStart: Spawn;

  constructor(readonly lesson: Lesson, readonly drone: Drone, private emit: (e: RunnerEvent) => void = () => {}) {
    const map = getMap(lesson.map); this.rough = lesson.steps.some((s) => s.trouble);
    // The race map already contains its own gates.
    this.world = new World(map, lesson.map === 'race' ? [] : lessonGates(lesson));
    drone.spec = DRONES[lesson.drone ?? 'trainer']; drone.load = null;
    drone.mode = lesson.mode;
    this.traffic = lesson.traffic === undefined ? null : new Traffic(map, lesson.traffic);
    this.pads = (map.chargers ?? []).filter((_, i) => lesson.pads?.includes(i) ?? true);
    this.signal = lesson.signal ? new Signal(this.world, lesson.eye ?? map.pilot) : null; drone.drain = lesson.drain ?? 1;
    drone.batteryOn = lesson.battery !== undefined; drone.charge = this.full = lesson.battery ?? 1;
    drone.wind.set(lesson.wind?.x ?? 0, 0, lesson.wind?.z ?? 0);
    drone.gust = lesson.wind?.gust ?? 0;
    this.lastStart = lesson.steps[0].start ?? { at: map.start.at, heading: map.start.heading };
    drone.spawn(this.lastStart, this.world);
    this.enter();
  }

  get step(): Step { return this.lesson.steps[Math.min(this.index, this.lesson.steps.length - 1)]; }
  /** Numbers for the task panel. */
  get status() { return [this.signal && `Signal ${Math.round(this.signal.value * 100)}%`, this.job?.status].filter(Boolean).join('   '); }
  /** Crashes and restarts in this try. */
  get slips() { return this.crashes + this.retries - this.before; }
  get stars() { return !this.done ? 0 : 1 + (this.slips === 0 ? 1 : 0) + (this.time <= this.lesson.par ? 1 : 0); }
  get timeLeft() { return this.step.limit ? Math.max(0, this.step.limit - this.stepTime) : null; }

  private enter() {
    const s = this.step;
    this.full = this.drone.charge; this.empties = 0; this.gateIndex = 0; this.hold = 0; this.stepTime = 0; this.coach = ''; this.picked = null; this.touched = false;
    if (s.start) { this.lastStart = s.start; this.drone.spawn(s.start, this.world); }
    this.drone.shake = s.kind === 'disarm' ? s.shake ?? 0 : 0;
    this.gateWatch.reset(); this.tricks.reset(this.drone);
    this.job = makeJob(this, s); if (this.rough) trouble(this);
  }

  note(e: JobEvent) { this.emit(e); }
  /** The release switch, key or button. It is locked until the load is needed, so it cannot be lost by accident. */
  release() { const j = this.job; if (!this.done && this.drone.freeze <= 0 && !this.drone.crashed && j && 'release' in j) (j as Job & { release(): void }).release(); }

  private next() {
    // A safe place to come back to after a crash: where the last finished task ended.
    const s = this.step;
    if (s.kind === 'hover') this.lastStart = { at: s.at, heading: this.drone.heading, air: true };
    if (s.kind === 'gates') { const g = s.gates[s.gates.length - 1]; this.lastStart = { at: g.at, heading: g.heading, air: true }; }
    if (s.kind === 'pickup' || s.kind === 'drop') this.lastStart = { at: [s.at[0], s.at[1] + 4, s.at[2]], heading: this.drone.heading, air: true };
    if (s.kind === 'pickup') this.carrying = s.cargo;
    if (s.kind === 'signal') this.lastStart = { at: this.drone.pos.toArray(), heading: this.drone.heading, air: true };
    if (s.kind === 'charge') this.lastStart = { at: [s.at[0], 0, s.at[1]], heading: this.drone.heading };
    if (this.job?.guide && ['cover', 'inspect', 'search', 'collect', 'follow', 'orbit', 'football', 'trolley', 'lead', 'film'].includes(s.kind)) this.lastStart = { at: this.drone.pos.toArray(), heading: this.drone.heading, air: true };
    this.index++;
    if (this.index >= this.lesson.steps.length) { this.done = true; this.emit('done'); return; }
    this.enter();
    this.emit('step');
  }

  /** After a crash, or when the pilot asks: from the beginning if the lesson is one flight, otherwise from the last safe place. */
  again() {
    if (!this.lesson.whole) return this.respawn();
    const map = this.world.map.start;
    this.index = 0; this.time = 0; this.crashAt = 0; this.before = this.crashes + this.retries;
    this.carrying = this.load = this.drone.load = null; this.placed.length = 0; this.world.setLoose([]); this.drone.charge = this.lesson.battery ?? 1;
    this.lastStart = this.lesson.steps[0].start ?? { at: map.at, heading: map.heading };
    this.drone.spawn(this.lastStart, this.world); this.signal?.reset(); this.enter(); this.say('From the start again. The clock is back to zero.');
  }

  /** Put the drone back at the last safe place. */
  respawn() {
    const s = this.step;
    let at = s.start ?? this.lastStart;
    if (s.kind === 'gates' && this.gateIndex > 0) {
      const g = s.gates[this.gateIndex - 1];
      at = { at: g.at, heading: g.heading, air: true };
    } else { this.hold = 0; }
    this.drone.spawn(at, this.world); this.signal?.reset();
    this.drone.shake = s.kind === 'disarm' ? s.shake ?? 0 : 0;
    this.stepTime = 0; this.crashAt = 0; this.touched = false; this.drone.charge = Math.max(this.drone.charge, this.full);
    this.gateWatch.reset(); this.tricks.reset(this.drone);
    if (this.carrying && this.load) { this.drone.load = this.load; this.load.hang(this.drone); }
    // Against the clock, a restart means starting the task again. Otherwise finished work is kept.
    if (s.limit) this.job = makeJob(this, s); else this.job?.respawn();
    if (this.rough) trouble(this);
  }

  /** Bearing to a point relative to the nose: 0 ahead, positive to the right. */
  bearing(x: number, z: number) {
    const p = this.drone.pos;
    return ((MathUtils.radToDeg(Math.atan2(x - p.x, p.z - z)) - this.drone.heading + 540) % 360) - 180;
  }

  /** Where to push to reach a spot, as seen from the drone itself, so it is right in every camera view. */
  steer(x: number, z: number, r: number, name: string, cruise = 1.2): string {
    const d = this.drone, dx = x - d.pos.x, dz = z - d.pos.z, dist = Math.hypot(dx, dz);
    const f = headingVec(d.heading), side = headingVec(d.heading + 90);
    const ahead = dx * f.x + dz * f.z, right = dx * side.x + dz * side.z;
    const vf = d.vel.x * f.x + d.vel.z * f.z, vr = d.vel.x * side.x + d.vel.z * side.z;
    const closing = dist > 0.1 ? (dx * d.vel.x + dz * d.vel.z) / dist : 0;
    // A small target needs a slower arrival. On a long way, sliding past it must be stopped early.
    const slow = r < 1.5 ? 0.5 + r * 0.6 : 1.6, crossing = dist > 0.1 ? Math.abs(dx * d.vel.z - dz * d.vel.x) / dist : 0;
    if (cruise > 1.2 && dist >= r && crossing > Math.max(0.9, Math.min(2.5, dist * 0.2))) {
      const side = headingVec(d.heading + 90), sx = dz / dist, sz = -dx / dist, v = d.vel.x * sx + d.vel.z * sz, cf = -v * (sx * f.x + sz * f.z), cr = -v * (sx * side.x + sz * side.z);
      return `Sliding past it. ${Math.abs(cf) > Math.abs(cr) ? (cf > 0 ? '{P+}' : '{P-}') : cr > 0 ? '{R+}' : '{R-}'} for a moment.`;
    }
    // Too fast to stop in time, or drifting off: brake on the axis that is moving most.
    if ((dist < r * 2.5 && closing > slow + Math.max(0, dist - r) * 0.5) || (dist < r && Math.hypot(vf, vr) > Math.min(1.3, slow)))
      return Math.abs(vf) > Math.abs(vr) ? (vf > 0 ? 'Slow down: {p-} for a moment.' : 'Slow down: {p+} for a moment.') : vr > 0 ? 'Slow down: {r-} for a moment.' : 'Slow down: {r+} for a moment.';
    if (dist < r) return '';
    if (closing > Math.max(Math.min(1.2, slow * 0.75), Math.min(cruise, (dist - r) * 0.4))) return 'Good, you are getting there.';
    return Math.abs(ahead) > Math.abs(right)
      ? ahead > 0 ? `The ${name} is ahead of the nose. {P+} gently.` : `The ${name} is behind the drone. {P-} gently.`
      : right > 0 ? `The ${name} is to the drone's right. {R+} gently.` : `The ${name} is to the drone's left. {R-} gently.`;
  }

  /** Line up in front of a ring first, then go through it. */
  private through(g: Gate) {
    const f = headingVec(g.heading), x = this.drone.pos.x - g.at[0], z = this.drone.pos.z - g.at[2], along = x * f.x + z * f.z, side = Math.abs(x * f.z - z * f.x);
    const k = along > 0.3 || side > g.w * 0.35 ? -4 : 2;
    return this.steer(g.at[0] + f.x * k, g.at[2] + f.z * k, 1, 'ring', 2);
  }

  /** On a straight row, line up sideways before leaving room to brake runs out. */
  private row(g: Gate, low: boolean) {
    const d = this.drone, f = headingVec(g.heading), dx = g.at[0] - d.pos.x, dz = g.at[2] - d.pos.z;
    const left = dx * f.x + dz * f.z, side = -dx * f.z + dz * f.x, drift = -d.vel.x * f.z + d.vel.z * f.x;
    const turn = ((g.heading - d.heading + 540) % 360) - 180, v = d.vel.x * f.x + d.vel.z * f.z;
    if (Math.abs(turn) > 12) {
      if (Math.abs(v) > 0.6) return this.steer(d.pos.x, d.pos.z, 0.1, 'ring') || 'Slow down.';
      return `Turn down the row. ${turn > 0 ? '{Y+}' : '{Y-}'}.`;
    }
    const y = g.at[1] - d.pos.y - d.vel.y * 0.32;
    if (Math.abs(y) > g.h * 0.2) return y < 0 ? 'Sink a little. {T-} gently.' : 'Lift a little. {T+} gently.';
    if (left < -0.1 || (left < 1.5 && Math.abs(side) > g.w * 0.46)) return 'Back up to try again. {P-} gently.';
    const error = side - drift * 0.85;
    if (v > (low ? 3 : Math.abs(side) > 1.6 ? 1.5 : 2.5)) return 'Slow down. {P-} gently.';
    if (Math.abs(error) > 0.65) return `Slide ${error > 0 ? 'right. {R+}' : 'left. {R-}'} gently.`;
    if (Math.abs(drift) > 1.3) return `Stop the slide. ${drift > 0 ? '{R-}' : '{R+}'} gently.`;
    return v < 1.4 ? '{P+} gently through the gap.' : 'Good. Keep going.';
  }

  /** Shown instead of the coaching for four seconds. */
  say(text: string) { this.notice = text; this.noticeUntil = this.time + 4; }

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
    if (this.lesson.bench) this.bench(dt, sticks);
    this.traffic?.step(dt, d);
    if (d.freeze > 0) return;
    this.stepTime += dt;

    if (d.crashed) {
      if (!this.crashAt) { this.crashAt = this.time; this.crashes++; this.emit('crash'); }
      if (this.time - this.crashAt > 1.6) this.again();
      return;
    }
    recharge(this.pads, d, dt);
    this.signal?.update(dt, d.pos);
    if (d.batteryOn && d.charge <= 0) {
      // From the last safe place it goes on with the battery of the start, and the second time with a full one. What was left then may be too little to ever finish.
      this.retries++; if (!this.lesson.whole) this.full = this.empties++ ? 1 : Math.max(this.full, this.lesson.battery ?? 1);
      this.again(); this.say(this.lesson.whole ? 'The battery was empty. Charge earlier, or fly more gently.' : 'The battery was empty. Here is another one, but it counts as a restart.'); this.emit('retry'); return;
    }
    if (s.limit && this.stepTime > s.limit) return this.retry('Out of time. Try again.');
    if (this.breach()) return;
    if (this.signal && !SHOWN.includes(s.kind) && this.signal.gone > PATIENCE) return this.retry('No picture for too long. Turn back or climb as soon as it gets noisy.');
    if (this.rough) trouble(this, dt);

    // In the air, unarmed, with nowhere to go: treat it as a restart, not a puzzle.
    if (!d.armed && d.onGround && this.stepTime > 4 && this.lastStart.air && s.kind !== 'land' && s.kind !== 'charge' && s.kind !== 'arm' && s.kind !== 'disarm') return this.retry('You landed. Starting again from the last point.');

    switch (s.kind) {
      case 'stick': {
        const rest = this.restThrottle;
        const t = rest === null ? sticks.throttle * 2 - 1 : sticks.throttle > rest ? (sticks.throttle - rest) / (1 - rest) : (sticks.throttle - rest) / rest;
        const v = s.axis === 'throttle' ? t : sticks[s.axis];
        const other = (['yaw', 'pitch', 'roll'] as Axis[]).find((a) => a !== s.axis && Math.abs(sticks[a]) > this.reach * 0.85);
        const plain = { throttle: 'climb and sink', yaw: 'turning', pitch: 'tipping forward and back', roll: 'tipping sideways' };
        this.coach = v * s.dir < -0.6 && (s.axis !== 'throttle' || rest !== null) ? 'That is the opposite way.' : other && v * s.dir < this.reach * 0.5 ? `That one is for ${plain[other]}.` : '';
        this.keep((this.ok = v * s.dir > this.reach), 0.7, dt);
        break;
      }
      case 'arm': if (d.armed) this.next(); break;
      case 'disarm':
        if (!d.armed) this.next();
        break;
      case 'hover': {
        const dy = d.pos.y - s.at[1], off = Math.hypot(d.pos.x - s.at[0], d.pos.z - s.at[2]);
        const turn = s.look ? this.bearing(s.look.at[0], s.look.at[2]) : 0;
        this.ok = !d.onGround && Math.abs(dy) <= s.tall && off <= s.r && Math.abs(turn) <= 15;
        const steer = this.steer(s.at[0], s.at[2], s.r, 'box');
        this.coach = d.onGround ? (d.armed ? '{T+} to lift off.' : 'Motors are off. {Arm}.')
          : dy > s.tall ? 'Too high. {T-} a little.' : dy < -s.tall ? 'Too low. {T+} a little.'
          : steer || (s.look && Math.abs(turn) > 15 ? `Turn ${turn > 0 ? 'right' : 'left'} to ${s.look.name}: ${turn > 0 ? '{y+}' : '{y-}'}.` : 'Good. Hold it there.');
        this.keep(this.ok, s.hold, dt);
        break;
      }
      case 'gates': {
        const g = s.gates[this.gateIndex];
        const dy = d.pos.y - g.at[1], turn = this.bearing(g.at[0], g.at[2]), far = Math.hypot(d.pos.x - g.at[0], d.pos.z - g.at[2]);
        this.coach = d.onGround ? (d.armed ? '{T+} to lift off.' : 'Motors are off. {Arm}.')
          : s.drill ? this.row(g, s.drill === 'limbo')
          : Math.abs(turn) > 50 && far > 3 ? `The next one is to the ${turn > 0 ? 'right' : 'left'}: ${turn > 0 ? '{y+}' : '{y-}'} to turn.`
          : dy > g.h * 0.8 ? 'You are high. {T-} a little.' : dy < -g.h * 0.8 ? 'You are low. {T+} a little.' : this.job === null && (this.signal || this.rough || this.lesson.steps.some((x) => x.kind === 'inspect')) ? this.through(g) : '';
        const r = this.gateWatch.update(g, d);
        if (r === 'back') { this.say('That was the red side. Turn round and come back through the green side.'); this.emit('missed'); }
        if (r === 'miss') { this.say('Missed it. Go round and enter from the green side.'); this.emit('missed'); }
        if (r === 'pass') {
          this.gateIndex++; this.gateWatch.reset(); this.emit('gate');
          if (this.gateIndex >= s.gates.length) this.next();
        }
        break;
      }
      case 'signal': {
        const g = this.signal?.value ?? 1; this.ok = g > 0.85;
        this.coach = this.ok ? 'Good. The picture is clear again.' : d.pos.y > s.up + 2 ? 'High enough. {T-} a little.' : d.vel.y > 4 ? 'Climbing. Good.' : 'Climb straight up until the picture is clear. {T+}.';
        this.keep(this.ok, s.hold, dt);
        break;
      }
      case 'altitude':
        if ((s.above !== undefined && d.pos.y > s.above) || (s.below !== undefined && d.pos.y < s.below)) this.next();
        break;
      case 'recover': {
        this.coach = d.up.y < 0 ? 'Upside down. No power until you are level.' : d.up.y < 0.9 ? 'Level the horizon.' : Math.abs(d.vel.y) > 2 ? (d.vel.y < 0 ? 'Sinking: {t+}.' : 'Climbing: {t-} a little.') : '';
        this.keep(this.ok = d.up.y > 0.9 && Math.abs(d.vel.y) < 2 && !d.onGround, s.hold, dt);
        break;
      }
      case 'trick': {
        this.coach = d.up.y < -0.2 && s.trick !== 'powerloop' && sticks.throttle > 0.5 ? 'Power off while upside down.' : '';
        if (this.tricks.update(dt, d)[s.trick]) this.next();
        break;
      }
      case 'land': {
        const off = Math.hypot(d.pos.x - s.at[0], d.pos.z - s.at[1]);
        if (!d.onGround) { this.touched = false; this.coach = this.over(s.high, off) || this.steer(s.at[0], s.at[1], s.r * 0.7, 'pad', s.high && off > 12 ? 5 : s.r < 2 ? 2 : 1.2) || (d.vel.y < -1.6 && d.pos.y < 4 ? 'Too fast. {T+} a little.' : 'Over the pad. {T-} slowly.'); }
        else if (off > s.r) this.coach = d.armed ? 'Not on the pad. {T+} and try again.' : 'Not on the pad. {Arm} and lift off again.';
        else { this.touched = true; this.coach = 'You are down. Now {disarm}.'; }
        if (this.touched && !d.armed) this.next();
        break;
      }
      case 'charge': {
        const off = Math.hypot(d.pos.x - s.at[0], d.pos.z - s.at[1]);
        this.hold = MathUtils.clamp(d.charge / s.to, 0, 1); this.ok = d.charging;
        if (!d.onGround) this.coach = this.over(s.high, off) || this.steer(s.at[0], s.at[1], s.r * 0.7, 'charging pad', off > 12 ? 5 : 2) || (d.vel.y < -1.6 && d.pos.y < 4 + this.world.heightAt(d.pos.x, d.pos.z) ? 'Too fast. {T+} a little.' : 'Over the pad. {T-} slowly.');
        else if (off > s.r) this.coach = (chargerAt(this.world.map.chargers ?? [], d) ? 'This pad has no power. ' : 'Not on the pad. ') + (d.armed ? '{T+} and try again.' : '{Arm} and lift off again.');
        else this.coach = d.armed ? 'You are down. Now {disarm} to charge.' : `Charging: ${Math.round(d.charge * 100)}%.`;
        if (d.charge >= s.to && !d.armed && d.onGround && off <= s.r) this.next();
        break;
      }
      case 'quiz': break;
      default: {
        const j = this.job!; j.update(dt);
        this.coach = j.coach; this.ok = j.ok; this.hold = j.progress;
        if (j.fail) { const why = j.fail; j.fail = ''; this.retry(why); if (s.kind === 'cover') this.job = makeJob(this, s); } else if (j.done) this.next();
      }
    }
    // Losing the picture comes before everything else, except in the steps that are about it.
    if (this.signal && !this.done && this.step === s && !SHOWN.includes(s.kind) && !d.onGround && this.signal.value < WEAK)
      this.coach = `${this.signal.value < LOST ? 'No picture!' : 'The picture is going.'} {T+} to climb above the building.`;
    if (d.weak && (s.kind === 'hover' || s.kind === 'land')) this.coach = against(this.coach, d, { x: s.at[0], z: s.kind === 'land' ? s.at[1] : s.at[2] });
    if (d.mode === 'acro') this.coach = inAcro(this.coach, d);
  }

  /** On a long way to a pad, stay above what stands between. */
  private over(high: number | undefined, off: number) { return high && off > 6 && this.drone.pos.y < high - 2.5 ? 'Stay above the buildings and trees. {T+}.' : ''; }

  /** Show the effect of each stick without flying: the drone tips, turns, climbs and sinks on the spot. */
  private bench(dt: number, s: Sticks) {
    const d = this.drone, k = Math.min(1, dt * 7), rest = this.restThrottle ?? 0.5;
    const lift = s.throttle >= rest ? (s.throttle - rest) / (1 - rest) : (s.throttle - rest) / rest;
    this.benchPose.x += (-s.pitch * 0.5 - this.benchPose.x) * k; this.benchPose.z += (-s.roll * 0.5 - this.benchPose.z) * k;
    this.benchPose.y -= s.yaw * 1.8 * dt;
    if (Math.abs(s.yaw) < 0.1) this.benchPose.y *= 1 - Math.min(1, dt * 1.5);
    d.pos.set(0, d.pos.y + (2.3 + lift * 1.2 - d.pos.y) * k * 0.5, 0);
    d.pose(this.benchPose.x, this.benchPose.y, this.benchPose.z);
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
