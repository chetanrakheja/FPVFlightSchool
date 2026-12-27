import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { stickForRate } from './rates';
import { Drone, G, throttleForThrust, type Sticks } from './drone';
import { headingVec, rad, type Gate } from './world';
import type { Trolley } from '../lessons/jobs';
import type { LessonRunner } from '../lessons/runner';

const N = -1;
/**
 * The demo pilot. It moves the same four sticks a person does and has no other access to the drone,
 * so a lesson it can finish is a lesson that can be finished. Used for "Show me" and by the tests.
 */
export class DemoPilot {
  readonly sticks: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  /** What the arm switch should do now. */
  wantArm: boolean | null = null;
  /** True when it wants to let the load go. */
  wantRelease = false;
  private phase = 0;
  private t = 0;
  private step = N;
  private crashes = 0;
  private readonly e = new Euler(0, 0, 0, 'YXZ');
  private readonly anchor = new Vector3();
  private heading = 0;
  private turned = 0;

  fly(run: LessonRunner, dt: number): Sticks {
    const d = run.drone, s = run.step;
    if (this.step !== run.index || this.crashes !== run.crashes + run.retries) {
      this.step = run.index; this.crashes = run.crashes + run.retries; this.phase = 0; this.t = 0; this.turned = 0;
      this.anchor.copy(d.pos); this.heading = d.heading;
    }
    this.t += dt;
    this.wantArm = null; this.wantRelease = false;
    const pace = s.pace ?? 4;
    const k = this.sticks;
    if (d.freeze > 0) { this.set(0, 0, 0, 0.42); return k; }

    switch (s.kind) {
      case 'stick': {
        this.set(0, 0, 0, 0);
        if (s.axis === 'throttle') k.throttle = s.dir > 0 ? 1 : 0; else k[s.axis] = s.dir * Math.min(1, this.t * 3);
        break;
      }
      case 'quiz': if (this.t > 1) run.answer(s.answer); if (this.t > 2.5) run.continueQuiz(); break;
      case 'arm': this.set(0, 0, 0, 0); this.wantArm = this.t > 0.6; break;
      case 'disarm': this.goto(d, this.anchor, 2, d.heading); if (this.t > 1) this.wantArm = false; break;
      case 'hover': this.goto(d, new Vector3(...s.at), pace, s.look ? MathUtils.radToDeg(Math.atan2(s.look.at[0] - s.at[0], s.at[2] - s.look.at[2])) : this.heading); break;
      case 'gates': this.gate(d, s.gates[run.gateIndex], pace, s.gates[run.gateIndex + 1]); break;
      case 'altitude':
        if (s.above !== undefined) { this.attitude(d, new Vector3(0, 1, 0), this.heading); k.throttle = 1; }
        else { this.attitude(d, new Vector3(0, 1, 0), this.heading); k.throttle = d.pos.y > 20 ? 0.12 : 0.6; }
        break;
      case 'recover':
        if (this.t < 0.1) this.anchor.copy(d.pos).setY(Math.max(6, d.pos.y - 8));
        this.track(d, this.anchor.clone().setY(d.pos.y), new Vector3(), new Vector3(), this.heading); break;
      case 'signal': this.goto(d, this.anchor.clone().setY(s.up), pace, this.heading); break;
      case 'land': case 'charge': this.land(run, d, s.at, pace, s.high); break;
      case 'trick': this.trick(run, d); break;
      default: this.work(run, d, pace);
    }
    return k;
  }

  /** Practical jobs: fly to the place the job points at, the same one the pilot sees on the small map. */
  private work(run: LessonRunner, d: Drone, pace: number) {
    const s = run.step, j = run.job!, g = j.guide;
    if (!g) return this.goto(d, this.anchor, 2, this.heading);
    const to = new Vector3(...g.at), flat = Math.hypot(to.x - d.pos.x, to.z - d.pos.z);
    switch (s.kind) {
      case 'football': return this.goto(d, to, pace, g.heading!);
      case 'trolley': {
        const v = to.sub(d.pos).multiplyScalar(1.1).clampLength(0, pace);
        v.y = MathUtils.clamp(v.y, -0.85, 1);
        return this.track(d, null, v.add((j as Trolley).vel), new Vector3(), g.heading!);
      }
      case 'pickup': {
        if (run.load!.held) return this.goto(d, new Vector3(run.load!.pos.x, to.y, run.load!.pos.z), 1, d.heading);
        if (flat > 0.7) to.y = s.at[1] + Math.max(2.5, Math.min(d.pos.y - s.at[1], 6));
        return this.goto(d, to, pace, flat > 3 ? this.bearing(d, to) : d.heading);
      }
      case 'drop':
        this.wantRelease = run.ok && run.hold > 0.4;
        if (flat > s.r * 0.6) to.y = Math.max(to.y, Math.min(d.pos.y, s.at[1] + 12));
        return this.goto(d, to, pace, flat > 4 ? this.bearing(d, to) : d.heading);
      case 'orbit': {
        const x = d.pos.x - s.at[0], z = d.pos.z - s.at[2], r = Math.hypot(x, z) || 1, fix = ((s.near + s.far) / 2 - r) * 0.8;
        return this.track(d, null, new Vector3(((-z * s.dir) / r) * pace + (x / r) * fix, (s.at[1] - d.pos.y) * 1.1, ((x * s.dir) / r) * pace + (z / r) * fix), new Vector3(), MathUtils.radToDeg(Math.atan2(-x, z)));
      }
      case 'collect': {
        const v = to.clone().sub(d.pos), far = v.length(), ahead = flat > 2.5 ? this.bearing(d, to) : d.heading;
        const turn = Math.abs(((ahead - d.heading + 540) % 360) - 180);
        return this.track(d, null, v.normalize().multiplyScalar(Math.min(turn > 60 ? pace * 0.5 : pace, 2 + far)), new Vector3(), ahead);
      }
      case 'follow': case 'film': {
        const { vel, pos } = j as unknown as { vel: Vector3; pos: Vector3 }, v = to.sub(d.pos).multiplyScalar(1.2);
        if (v.length() > pace) v.setLength(pace);
        return this.track(d, null, v.add(vel), new Vector3(), Math.hypot(pos.x - d.pos.x, pos.z - d.pos.z) > 3 ? this.bearing(d, pos) : d.heading);
      }
      default: this.goto(d, to, pace, g.heading ?? d.heading);
    }
  }

  private set(roll: number, pitch: number, yaw: number, throttle: number) { Object.assign(this.sticks, { roll, pitch, yaw, throttle }); }

  private goto(d: Drone, target: Vector3, pace: number, heading: number) {
    const to = target.clone().sub(d.pos);
    const v = to.clone().multiplyScalar(1.1);
    const flat = Math.hypot(v.x, v.z);
    if (flat > pace) { v.x *= pace / flat; v.z *= pace / flat; }
    v.y = MathUtils.clamp(v.y, -1.6, 2.5);
    this.track(d, null, v, new Vector3(), heading);
  }

  private land(run: LessonRunner, d: Drone, at: [number, number], pace: number, high?: number) {
    const target = new Vector3(at[0], d.pos.y, at[1]);
    // Go round any closed airspace: aim beside the zone until it is behind us.
    for (const z of run.lesson.zones ?? []) {
      if (z.kind === 'red' && d.pos.z > z.at[1] - z.r) target.set(z.at[0] - z.r - 6, d.pos.y, Math.min(d.pos.z - 8, z.at[1]));
    }
    const off = Math.hypot(target.x - d.pos.x, target.z - d.pos.z);
    if (d.onGround && Math.hypot(at[0] - d.pos.x, at[1] - d.pos.z) < 3) {
      this.set(0, 0, 0, 0);
      if (d.power < 0.08) this.wantArm = false;
      return;
    }
    const ground = run.world.heightAt(at[0], at[1]);
    target.y = off > 0.8 ? ground + Math.max(2.5, Math.min(d.pos.y - ground, 4)) : d.pos.y - 0.7;
    if (high && off > 3) { target.y = high; if (d.pos.y < high - 4) target.setX(d.pos.x).setZ(d.pos.z); }
    this.goto(d, target, pace, off > 5 ? this.bearing(d, target) : d.heading);
  }

  private bearing(d: Drone, to: Vector3) { return MathUtils.radToDeg(Math.atan2(to.x - d.pos.x, -(to.z - d.pos.z))); }

  private gate(d: Drone, g: Gate, pace: number, next?: Gate) {
    const f = headingVec(g.heading), c = new Vector3(...g.at);
    const rel = d.pos.clone().sub(c);
    const along = rel.dot(f);
    const side = rel.clone().addScaledVector(f, -along);
    let aim: Vector3, v = pace;
    if (along > 0.3 || (side.length() > 1 && along > -2.5)) {
      // On the wrong side or too close: step back to a clean line-up point.
      aim = c.clone().addScaledVector(f, -5);
      if (along > 0.3) aim.addScaledVector(side.clone().setY(0).normalize(), g.w);
    } else {
      // Pure pursuit along the gate's centre line, so we arrive straight.
      const ahead = Math.max(2.5, -along * 0.55);
      aim = c.clone().addScaledVector(f, Math.min(along + ahead, 3));
      if (next && along > -2) v = pace * 0.9;
    }
    const dir = aim.sub(d.pos);
    const dist = dir.length();
    dir.normalize().multiplyScalar(Math.min(v, 1 + dist * (pace > 6 ? 3 : 1.2)));
    const look = along < -1.5 ? this.bearing(d, c) : g.heading;
    this.track(d, null, dir, new Vector3(), look);
  }

  private trick(run: LessonRunner, d: Drone) {
    const s = run.step; if (s.kind !== 'trick') return;
    const k = this.sticks;
    if (s.trick === 'roll' || s.trick === 'flip') {
      const second = run.index % 2 === 1 ? -1 : 1;
      if (this.phase === 0) { // settle, then pop
        if (this.t < 1.2) return this.goto(d, this.anchor, 3, this.heading);
        this.attitude(d, new Vector3(0, 1, 0), this.heading); k.throttle = 0.8;
        if (this.t > 1.75) { this.phase = 1; this.turned = 0; }
      } else if (this.phase === 1) {
        this.set(s.trick === 'roll' ? second : 0, s.trick === 'flip' ? second : 0, 0, 0.05);
        const w = s.trick === 'roll' ? d.omega.z : d.omega.x;
        this.turned += Math.abs(MathUtils.radToDeg(w)) / 500;
        if (this.turned > 335) this.phase = 2;
      } else this.track(d, null, new Vector3(0, 0, 0), new Vector3(), this.heading);
      return;
    }
    if (s.trick === 'splits') {
      if (this.phase === 0) {
        this.track(d, null, headingVec(this.heading).multiplyScalar(6), new Vector3(), this.heading);
        if (this.t > 1) { this.phase = 1; this.turned = 0; }
      } else if (this.phase === 1) {
        this.set(this.turned < 165 ? 1 : 0, 0, 0, 0.1);
        this.turned += Math.abs(MathUtils.radToDeg(d.omega.z)) / 500;
        if (d.up.y < -0.93 && this.turned > 150) this.phase = 2;
      } else if (this.phase === 2) {
        this.set(0, -0.72, 0, d.up.y < 0 ? 0.15 : 0.6);
        if (d.up.y > 0.93) { this.phase = 3; this.heading = d.heading; }
      } else this.track(d, null, new Vector3(), new Vector3(), this.heading);
      return;
    }
    // Power loop: follow a real circle, nose along the path, thrust towards its centre.
    const R = 3.6, f = headingVec(this.heading);
    if (this.phase === 0) {
      const v = f.clone().multiplyScalar(9);
      this.track(d, null, v, new Vector3(), this.heading);
      if (this.t > 0.25) { this.phase = 1; this.anchor.copy(d.pos); this.turned = 0; }
    } else if (this.phase === 1) {
      const sp = 9; this.turned += (sp / R) / 500;
      const a = this.turned, up = new Vector3(0, 1, 0);
      const p = this.anchor.clone().addScaledVector(f, R * Math.sin(a)).addScaledVector(up, R * (1 - Math.cos(a)));
      const v = f.clone().multiplyScalar(Math.cos(a) * sp).addScaledVector(up, Math.sin(a) * sp);
      const acc = f.clone().multiplyScalar(-Math.sin(a)).addScaledVector(up, Math.cos(a)).multiplyScalar((sp * sp) / R);
      this.track(d, p, v, acc, this.heading, v);
      if (a > Math.PI * 2) this.phase = 2;
    } else this.track(d, null, f.clone().multiplyScalar(2), new Vector3(), this.heading);
  }

  /** Position and velocity controller: decide which way to push, then point the drone that way. */
  private track(d: Drone, p: Vector3 | null, v: Vector3, acc: Vector3, heading: number, nose?: Vector3) {
    if (d.holds) return this.glide(d, v, heading);
    const a = acc.clone().addScaledVector(v.clone().sub(d.vel), nose ? 5 : 2.6 * (d.spec.quick ?? 1));
    if (p) a.addScaledVector(p.clone().sub(d.pos), nose ? 12 : 1.5);
    const air = d.vel.clone().sub(d.wind);
    a.addScaledVector(air, 0.12 + d.spec.drag * air.length());
    if (!nose) {
      const flat = Math.hypot(a.x, a.z), max = (d.load?.held ? 2.6 : 7) * (d.spec.quick ?? 1) ** 0.5; // A swinging load needs a gentle hand.
      if (flat > max) { a.x *= max / flat; a.z *= max / flat; }
      a.y = MathUtils.clamp(a.y, -6, 14);
    }
    a.y += G * (1 + (d.load?.share ?? 0));
    this.attitude(d, a.clone().normalize(), heading, nose);
    this.sticks.throttle = throttleForThrust(Math.max(0, a.dot(d.up)) / (G * d.spec.twr));
  }

  /** The sticks of a drone that holds its place ask for a speed. */
  private glide(d: Drone, v: Vector3, heading: number) {
    const h = d.spec.hold!, f = headingVec(d.heading), r = headingVec(d.heading + 90), turn = ((heading - d.heading + 540) % 360) - 180, lim = (x: number) => MathUtils.clamp(x, -1, 1);
    const past = (x: number, dead: number) => (Math.abs(x) < 0.005 ? 0 : lim(x * (1 - dead) + Math.sign(x) * dead));
    this.set(past(v.dot(r) / h.speed, 0.04), past(v.dot(f) / h.speed, 0.04), past((turn * 1.6) / h.turn, 0.04), 0.5 + past(v.y / (v.y > 0 ? h.up : h.down), 0.08) / 2);
  }

  private attitude(d: Drone, up: Vector3, heading: number, nose?: Vector3) {
    const fwd = nose ? nose.clone() : headingVec(heading);
    const right = fwd.clone().cross(up).normalize();
    const back = right.clone().cross(up).normalize();
    const want = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up.clone(), back));
    const k = this.sticks, deg = MathUtils.radToDeg;
    if (d.mode === 'angle') {
      this.e.setFromQuaternion(want, 'YXZ');
      const m = rad(d.lean);
      k.pitch = MathUtils.clamp(-this.e.x / m, -1, 1);
      k.roll = MathUtils.clamp(-this.e.z / m, -1, 1);
      const turn = ((heading - d.heading + 540) % 360) - 180;
      k.yaw = stickForRate(MathUtils.clamp(turn * 2.5, -140, 140), d.rates.yaw);
      return;
    }
    const err = d.q.clone().invert().multiply(want);
    const s = err.w < 0 ? -2 : 2, gain = nose ? 14 : 9;
    k.pitch = stickForRate(-deg(err.x * s * gain), d.rates.pitch);
    k.roll = stickForRate(-deg(err.z * s * gain), d.rates.roll);
    k.yaw = stickForRate(MathUtils.clamp(-deg(err.y * s * 5), -200, 200), d.rates.yaw);
  }
}
