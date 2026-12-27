import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { actualRate, RATE_PRESETS, type Rates } from './rates';
import type { Load } from './load';
import { Hold } from './hold';
import { DRONES, throttleForThrust, thrustCurve, type DroneSpec } from './fleet';
import { headingVec, rad, type V3, type World } from './world';

export const G = 9.81;
export const STEP = 1 / 500;

/** roll right, pitch forward and yaw right are positive; throttle is 0..1. */
export interface Sticks {
  roll: number; pitch: number; yaw: number; throttle: number;
  /** Turns the camera of a drone that has one on a gimbal: up is positive, -1..1. */
  tilt?: number;
  /** Where a knob or switch wants that camera: 0 is fully down, 1 fully up. */
  tiltTo?: number | null;
}
/** angle = self-levelling with a tilt limit, horizon = self-levelling that can flip, acro = no levelling. */
export type FlightMode = 'angle' | 'horizon' | 'acro';

export { DRONES, throttleForThrust, thrustCurve, type DroneSpec };

export const MAX_ANGLE = 45;

export const hoverThrottle = (s: DroneSpec) => throttleForThrust(1 / s.twr);

/**
 * Throttle that holds height, for sticks that spring back to the middle (game controllers, keyboard, touch).
 * Used in self-level mode only. An RC radio never gets this help: its throttle is what the pilot must learn.
 */
export const holdThrottle = (d: Drone) =>
  d.holds ? 0.5 : d.mode === 'angle' ? throttleForThrust(MathUtils.clamp((1 + (d.load?.share ?? 0)) / Math.max(0.6, d.up.y) - (d.vel.y * 1.6) / G, 0.3, 1.8) / d.spec.twr) : hoverThrottle(d.spec);

/**
 * The same help for a sprung stick that is not in the middle: the stick asks for a climb speed, not for power.
 * A short push then means a small climb. y is -1..1, giving about 3 m/s down to 8 m/s up.
 */
export const liftThrottle = (d: Drone, y: number) => {
  if (d.holds) return 0.5 + y / 2;
  const want = y > 0 ? y * 3 + y ** 3 * 5 : y * 3;
  return throttleForThrust(MathUtils.clamp((1 + (d.load?.share ?? 0)) / Math.max(0.6, d.up.y) + ((want - d.vel.y) * 3) / G, 0.2, 2.6) / d.spec.twr);
};

export interface Spawn { at: V3; heading: number; air?: boolean; roll?: number; pitch?: number; speed?: number }

/** What the drone was doing at the moment it crashed, just before the bounce. */
export interface Crash { ground: boolean; /** Points away from the thing it hit. */ normal: Vector3; vel: Vector3; up: Vector3; heading: number; /** A moving vehicle, and whether it did the hitting. */ by?: { name: string; ran: boolean } }

export class Drone {
  spec: DroneSpec;
  rates: Rates = structuredClone(RATE_PRESETS.gentle.rates);
  mode: FlightMode = 'angle';
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  readonly q = new Quaternion();
  /** Body rates in rad/s: x = nose up, y = nose left, z = roll left. */
  readonly omega = new Vector3();
  /** Actual motor output 0..1, after lag. */
  power = 0;
  armed = false;
  crashed = false;
  onGround = true;
  /** Seconds of "get ready" left. The drone is held still in the air. */
  freeze = 0;
  /** Battery left, 0..1. */
  charge = 1;
  batteryOn = false;
  /** How many times faster than normal the battery runs down. */
  drain = 1;
  /** Standing on a charging pad and filling up. Set by `recharge`. */
  charging = false;
  /** Mean wind in m/s. */
  readonly wind = new Vector3();
  gust = 0;
  /** Emergency lesson: the drone shakes as if a prop is damaged. */
  shake = 0;
  /** Drill: a weak motor, -1..1. Above 0 it is on the left, so the drone leans and pulls to the left. */
  weak = 0;
  /** Cargo on a line, or lying where it was let go. Null for all ordinary flying. */
  load: Load | null = null;
  lastImpact = 0;
  crash: Crash | null = null;
  time = 0;
  /** Angle of a camera on a gimbal, in degrees. Below zero looks down. */
  camera = 0;
  private cameraSpeed = 0;
  private readonly hold = new Hold();

  readonly up = new Vector3(0, 1, 0);
  readonly forward = new Vector3(0, 0, -1);
  private readonly e = new Euler(0, 0, 0, 'YXZ');
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly dq = new Quaternion();

  constructor(spec: DroneSpec = DRONES.trainer) { this.spec = spec; }

  spawn(s: Spawn, world: World) {
    const ground = world.heightAt(s.at[0], s.at[2]);
    this.pos.set(s.at[0], s.air ? s.at[1] : Math.max(s.at[1], ground) + 0.05, s.at[2]);
    this.e.set(rad(-(s.pitch ?? 0)), -rad(s.heading), -rad(s.roll ?? 0), 'YXZ');
    this.q.setFromEuler(this.e);
    headingVec(s.heading, this.vel).multiplyScalar(s.speed ?? 0);
    this.omega.set(0, 0, 0);
    this.crashed = this.charging = false;
    this.onGround = !s.air;
    this.armed = !!s.air;
    this.power = s.air ? hoverThrottle(this.spec) : 0;
    this.freeze = s.air ? 2 : 0;
    this.shake = this.weak = 0; this.crash = null;
    this.camera = this.spec.gimbal?.start ?? 0; this.cameraSpeed = 0; this.hold.reset();
    this.axes();
  }

  /** True when the sticks ask for a speed and the drone keeps its place without them, as camera drones do. */
  get holds() { return !!this.spec.hold && this.mode === 'angle'; }
  /** The steepest lean in self-level mode, in degrees. */
  get lean() { return this.spec.lean ?? MAX_ANGLE; }
  /** The camera starts and stops softly, so that the picture never jumps. */
  private turnCamera(dt: number, s: Sticks) {
    const g = this.spec.gimbal; if (!g) return;
    const to = s.tiltTo === undefined || s.tiltTo === null ? null : g.min + (g.max - g.min) * s.tiltTo;
    const want = s.tilt || to === null ? (s.tilt ?? 0) * g.speed : MathUtils.clamp((to - this.camera) * 4, -g.speed, g.speed);
    this.cameraSpeed += (want - this.cameraSpeed) * Math.min(1, dt / 0.12);
    this.camera = MathUtils.clamp(this.camera + this.cameraSpeed * dt, g.min, g.max);
  }

  /** Hold the drone still in the air at a given attitude (radians). Used to show what the sticks do. */
  pose(pitchUp: number, yawLeft: number, rollLeft: number) {
    this.q.setFromEuler(this.e.set(pitchUp, yawLeft, rollLeft, 'YXZ')); this.vel.set(0, 0, 0); this.omega.set(0, 0, 0); this.onGround = false; this.axes();
  }

  /** Put the drone somewhere, only to be looked at. Used by the replay. */
  show(pos: Vector3, q: Quaternion) { this.pos.copy(pos); this.q.copy(q); this.axes(); }

  /** Returns why arming was refused, or null when armed. The same check a real flight controller makes. */
  arm(throttle: number): string | null {
    if (this.crashed) return 'Reset first';
    if (throttle > 0.06) return 'Throttle not low';
    if (this.onGround && this.up.y < 0.8) return 'Drone not level';
    this.armed = true;
    return null;
  }
  disarm() { this.armed = false; }

  /** The wind at this moment, with its gusts. */
  windNow(out: Vector3) {
    const t = this.time, g = this.gust; out.copy(this.wind);
    if (g > 0) { out.x += g * (Math.sin(t * 0.9) + 0.6 * Math.sin(t * 2.3 + 1)); out.z += g * (Math.sin(t * 0.7 + 2) + 0.6 * Math.sin(t * 1.9)); }
    return out;
  }

  /** Compass heading in degrees, 0..360. */
  get heading() {
    // When pitched far over, the nose alone is a bad compass; blend in the top of the drone.
    const f = this.forward, u = this.up;
    const s = f.y > 0 ? -1 : 1;
    const x = f.x + u.x * s * Math.abs(f.y), z = f.z + u.z * s * Math.abs(f.y);
    return (MathUtils.radToDeg(Math.atan2(x, -z)) + 360) % 360;
  }
  get speed() { return this.vel.length(); }
  get volts() {
    const cell = 3.5 + 0.68 * this.charge ** 0.8 - 0.25 * this.power;
    return Math.max(3, this.charge <= 0 ? 3 : cell) * this.spec.cells;
  }
  get cellVolts() { return this.volts / this.spec.cells; }

  private axes() {
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    this.forward.set(0, 0, -1).applyQuaternion(this.q);
  }

  private targetRates(s: Sticks, out: Vector3) {
    const d = MathUtils.degToRad;
    const acro = out.set(
      -d(actualRate(s.pitch, this.rates.pitch)),
      -d(actualRate(s.yaw, this.rates.yaw)),
      -d(actualRate(s.roll, this.rates.roll)),
    );
    if (this.mode === 'acro') return acro;
    this.e.setFromQuaternion(this.q, 'YXZ');
    const max = rad(this.lean), k = 7 * (this.spec.quick ?? 1);
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    // Yaw turns about the vertical, so a banked drone in angle mode still turns flat.
    const level = this.tmp.set(0, acro.y, 0).applyQuaternion(this.dq.copy(this.q).invert());
    const ax = MathUtils.clamp(k * wrap(-s.pitch * max - this.e.x), -8, 8);
    const az = MathUtils.clamp(k * wrap(-s.roll * max - this.e.z), -8, 8);
    level.x += ax; level.z += az;
    if (this.mode === 'horizon') {
      const mix = MathUtils.smoothstep(Math.max(Math.abs(s.roll), Math.abs(s.pitch)), 0.55, 0.9);
      return out.lerpVectors(level, acro, mix);
    }
    return out.copy(level);
  }

  step(dt: number, sticks: Sticks, world: World) {
    this.time += dt; this.turnCamera(dt, sticks);
    if (this.freeze > 0) { this.freeze = Math.max(0, this.freeze - dt); return; }
    const live = this.armed && !this.crashed;
    if (live && this.holds) sticks = this.hold.steer(this, sticks, dt);

    // Motors: idle speed when armed, a first-order lag, and less punch as the battery empties.
    const want = live ? Math.max(0.03, sticks.throttle) : 0;
    this.power += (want - this.power) * Math.min(1, dt / this.spec.motorLag);
    if (live && this.batteryOn) {
      const hover = hoverThrottle(this.spec);
      this.charge = Math.max(0, this.charge - ((this.drain * dt) / (this.spec.hoverMinutes * 60)) * (this.power / hover) ** 1.6);
    }
    const sag = !this.batteryOn ? 1 : this.charge <= 0 ? 0.55 : MathUtils.lerp(0.82, 1, Math.min(1, this.charge * 2));
    const thrust = G * this.spec.twr * thrustCurve(this.power) * sag * (1 - 0.06 * Math.abs(this.weak));

    const target = this.targetRates(sticks, this.tmp2);
    const grounded = this.onGround && thrust < G * 1.02, quick = this.spec.quick ?? 1;
    if (live && !grounded) {
      const lim = (v: number, m: number) => MathUtils.clamp(v, -m, m);
      this.omega.x += lim(((target.x - this.omega.x) / 0.035) * quick, 160) * dt;
      this.omega.z += lim(((target.z - this.omega.z) / 0.035) * quick, 160) * dt;
      this.omega.y += lim(((target.y - this.omega.y) / 0.06) * quick, 60) * dt;
      // The flight controller holds against the weak side, but not all the way: about 8 degrees of lean are left.
      if (this.weak) { const k = (this.power / hoverThrottle(this.spec)) * dt; this.omega.z += this.weak * 28 * k; this.omega.x -= Math.abs(this.weak) * 3 * k; }
    } else if (!this.crashed) this.omega.multiplyScalar(Math.exp(-(grounded ? 20 : 0.6) * dt));
    else this.omega.multiplyScalar(Math.exp(-1.5 * dt));

    // Prop wash: sinking fast through your own dirty air while adding power makes the drone wobble.
    const sink = -this.vel.dot(this.up);
    const wash = live && !this.onGround ? MathUtils.smoothstep(sink, 3, 9) * this.power * 5 : 0;
    const wobble = wash + (live ? this.shake : 0);
    if (wobble > 0) {
      const t = this.time;
      this.omega.x += wobble * Math.sin(t * 71) * 6 * dt;
      this.omega.z += wobble * Math.sin(t * 57 + 1) * 6 * dt;
    }

    const w = this.omega.length();
    if (w > 1e-6) this.q.multiply(this.dq.setFromAxisAngle(this.tmp.copy(this.omega).divideScalar(w), w * dt)).normalize();
    this.axes();

    // Air: wind plus gusts, linear and square-law drag.
    const t = this.time, g = this.gust;
    const air = this.tmp.copy(this.vel).sub(this.wind);
    if (g > 0) {
      air.x -= g * (Math.sin(t * 0.9) + 0.6 * Math.sin(t * 2.3 + 1));
      air.z -= g * (Math.sin(t * 0.7 + 2) + 0.6 * Math.sin(t * 1.9));
      air.y -= 0.3 * g * Math.sin(t * 1.3 + 4);
    }
    const drag = this.onGround ? 0 : 0.12 + this.spec.drag * air.length();
    this.vel.addScaledVector(air, -drag * dt);
    this.vel.addScaledVector(this.up, thrust * dt);
    this.vel.y -= G * dt;
    this.load?.step(dt, this, world);
    this.pos.addScaledVector(this.vel, dt);

    this.touchGround(dt, world, thrust);
    world.collide(this.pos, this.spec.radius, ({ normal, depth }) => {
      this.pos.addScaledVector(normal, depth);
      const vn = this.vel.dot(normal);
      if (vn >= 0) return;
      const flatTop = normal.y > 0.9 && this.up.y > 0.7;
      this.impact(-vn, flatTop ? 3.5 : 3, normal, false);
      this.vel.addScaledVector(normal, -vn * 1.3);
      this.vel.multiplyScalar(this.crashed ? 0.8 : 0.96);
    });
  }

  /** A knock at `v` m/s. At `limit` or more it is a crash. */
  impact(v: number, limit: number, normal: Vector3, ground: boolean, by?: Crash['by']) {
    if (v < limit) return;
    this.lastImpact = v;
    if (this.crashed) return;
    this.crash = { ground, normal: normal.clone(), vel: this.vel.clone(), up: this.up.clone(), heading: this.heading, by };
    this.crashed = true;
    this.armed = false;
    this.omega.set(Math.sin(this.time * 50) * 9, 3, Math.cos(this.time * 40) * 9);
  }

  private touchGround(dt: number, world: World, thrust: number) {
    const foot = 0.05;
    const floor = world.heightAt(this.pos.x, this.pos.z) + foot;
    if (this.pos.y > floor + 0.02) { this.onGround = false; return; }
    if (this.pos.y < floor) this.pos.y = floor;
    const n = world.normalAt(this.pos.x, this.pos.z, this.tmp2);
    const vn = this.vel.dot(n);
    const slide = Math.sqrt(Math.max(0, this.vel.lengthSq() - vn * vn));
    if (vn < 0) {
      this.impact(-vn, 3.5, n, true);
      if (!this.crashed && !this.onGround && (this.up.dot(n) < 0.6 || slide > 7)) this.impact(Math.max(4, slide), 0, n, true);
      this.vel.addScaledVector(n, -vn * (this.crashed ? 1.35 : 1));
    }
    this.onGround = true;
    const grip = Math.exp(-(this.crashed ? 2.5 : 7) * dt);
    this.vel.x *= grip; this.vel.z *= grip;
    // Standing on a slope with no power, it stays where it is.
    if (!this.crashed && thrust < G * 0.5 && slide < 0.4) this.vel.x = this.vel.z = 0;
    if (!this.crashed && thrust < G * 1.02) {
      // Settle flat on the skids, keeping the heading.
      this.e.set(0, -rad(this.heading), 0, 'YXZ');
      this.q.slerp(this.dq.setFromEuler(this.e), Math.min(1, dt * 12));
      this.axes();
    }
  }
}
