import type { Cinematic } from '../src/modes/cinematic';
import { Drone, DRONES, STEP, type Sticks } from '../src/sim/drone';
import { headingVec, type V3 } from '../src/sim/world';

/** Films with the sticks alone. `jerky` pushes hard, lets go and pushes again, about as far on average. `look` false forgets the subject. */
export class FilmPilot {
  readonly s: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0, tilt: 0 };
  constructor(readonly f: Cinematic, private readonly o: { jerky?: boolean; look?: boolean; surge?: boolean; high?: number } = {}) {}
  static drone() { const d = new Drone(DRONES.camera); d.mode = 'angle'; return d; }
  step() {
    const f = this.f, d = f.drone, h = d.spec.hold!, { path, subject, speed } = f.shot, s = this.s; if (!d.armed && !d.crashed) d.arm(0);
    const lim = (v: number, m = 1) => Math.max(-m, Math.min(m, v)), film = f.stage === 'film';
    const a = path[f.point], b = path[Math.min(path.length - 1, f.point + 3)], long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, to: V3 = film ? b : path[0];
    let pace = film ? (speed[0] + speed[1]) / 2 : 0; if (this.o.surge && film) pace *= 1 + 0.6 * Math.sin(f.clock * 1.1);
    const v = [0, 1, 2].map((k) => (film ? ((b[k] - a[k]) / long) * pace + (a[k] - d.pos.getComponent(k)) * 0.35 : lim((to[k] - d.pos.getComponent(k)) * 0.6, 6)));
    if (film && this.o.high) v[1] += (path[f.point][1] + this.o.high - d.pos.y) * 0.5 - (path[f.point][1] - d.pos.y) * 0.35;
    if (!film && d.pos.y < 9 && Math.hypot(v[0], v[2]) > 1) { v[0] *= 0.1; v[2] *= 0.1; v[1] = 2.5; }
    const fw = headingVec(d.heading), r = headingVec(d.heading + 90), turn = ((((Math.atan2(subject[0] - d.pos.x, d.pos.z - subject[2]) * 180) / Math.PI - d.heading + 540) % 360) + 360) % 360 - 180;
    const past = (x: number, dead: number) => (Math.abs(x) < 0.004 ? 0 : lim(x * (1 - dead) + Math.sign(x) * dead));
    const look = !film || this.o.look !== false, want = [past((v[0] * r.x + v[2] * r.z) / h.speed, 0.04), past((v[0] * fw.x + v[2] * fw.z) / h.speed, 0.04), look ? past(lim((turn * 1.2) / h.turn), 0.04) : 0, past(v[1] / (v[1] > 0 ? h.up : h.down), 0.08)];
    if (this.o.jerky && film) { const on = Math.sin(f.clock * 5) > -0.5; want.forEach((w, i) => { want[i] = on ? lim(w * 2.2) : 0; }); }
    // A smooth hand needs a moment to move a stick.
    const k = this.o.jerky ? 1 : STEP / 0.3; s.roll += (want[0] - s.roll) * k; s.pitch += (want[1] - s.pitch) * k; s.yaw += (want[2] - s.yaw) * k; s.throttle += (0.5 + want[3] / 2 - s.throttle) * k;
    if (d.onGround) s.throttle = 0.9;
    s.tilt = look ? lim((f.view.y - f.shot.place[1]) * 1.5) : 0; f.tick(s);
  }
  /** Fly until the film is finished. */
  run(seconds = 400) { for (let t = 0; t < seconds && !this.f.result; t += STEP) this.step(); return this.f; }
}
