import { MathUtils, Vector3 } from 'three';
import type { Drone, Sticks } from './drone';
import { throttleForThrust } from './fleet';
import { stickForRate } from './rates';
import { headingVec } from './world';

const G = 9.81, { clamp } = MathUtils;
/** A stick near its middle counts as let go. */
const rest = (v: number, dead = 0.04) => (Math.abs(v) <= dead ? 0 : (v - Math.sign(v) * dead) / (1 - dead));
/** Change a value by no more than `most`. */
const toward = (now: number, want: number, most: number) => now + clamp(want - now, -most, most);

/**
 * The autopilot inside a camera drone. The sticks ask for a speed, and it works out the lean and the power.
 * With the sticks let go it brakes and then keeps its place, also in wind. The throttle is in the middle to stay at one height.
 */
export class Hold {
  /** Where to stay, once it has stopped. */
  private spot: Vector3 | null = null;
  private level: number | null = null;
  private readonly want = new Vector3(); private turn = 0; private lift = 0;
  private readonly out: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  private readonly f = new Vector3(); private readonly r = new Vector3(); private readonly a = new Vector3(); private readonly air = new Vector3();
  reset() { this.spot = this.level = null; this.want.set(0, 0, 0); this.turn = this.lift = 0; }

  steer(d: Drone, s: Sticks, dt: number): Sticks {
    const h = d.spec.hold!, o = this.out, { f, r, a, want } = this;
    const climb = rest(s.throttle * 2 - 1, 0.08);
    // On the ground, nothing happens until the throttle is above the middle.
    if (d.onGround && climb <= 0) { this.reset(); return Object.assign(o, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }); }
    headingVec(d.heading, f); headingVec(d.heading + 90, r);

    // Speed over the ground, changed gently.
    const ahead = rest(s.pitch) * h.speed, side = rest(s.roll) * h.speed, still = !ahead && !side;
    a.copy(f).multiplyScalar(ahead).addScaledVector(r, side).sub(want);
    want.add(a.clampLength(0, 3.2 * dt));
    if (!still || want.lengthSq() > 0.01) this.spot = null; else if (!this.spot && Math.hypot(d.vel.x, d.vel.z) < 0.5) this.spot = d.pos.clone();
    a.copy(want).sub(d.vel).multiplyScalar(2.2);
    if (this.spot) { a.x += (this.spot.x - d.pos.x) * 1.4; a.z += (this.spot.z - d.pos.z) * 1.4; }
    // Lean into the wind.
    const air = d.windNow(this.air).sub(d.vel).negate();
    a.addScaledVector(air, 0.12 + d.spec.drag * air.length());
    const tip = (v: number) => clamp(MathUtils.radToDeg(Math.atan2(v, G)) / d.lean, -1, 1);
    o.pitch = tip(a.dot(f)); o.roll = tip(a.dot(r));

    // Height in the same way.
    want.y = 0; const up = climb * (climb > 0 ? h.up : h.down);
    this.lift = toward(this.lift, up, 4 * dt);
    if (climb || Math.abs(this.lift) > 0.05) this.level = null; else if (this.level === null && Math.abs(d.vel.y) < 0.3) this.level = d.pos.y;
    const push = (this.lift - d.vel.y) * 3.5 + (this.level === null ? 0 : (this.level - d.pos.y) * 2.5);
    o.throttle = Math.max(0.03, throttleForThrust(clamp((1 + (d.load?.share ?? 0) + push / G) / Math.max(0.6, d.up.y), 0.2, d.spec.twr) / d.spec.twr));

    this.turn = toward(this.turn, rest(s.yaw) * h.turn, 160 * dt);
    o.yaw = stickForRate(this.turn, d.rates.yaw);
    return o;
  }
}
