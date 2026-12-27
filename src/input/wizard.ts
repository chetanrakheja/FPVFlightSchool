import type { Tilt } from './tilt';
import { read, sources, srcName, type Chan, type DeviceMap, type PadLike, type Src, type Switch } from './mapping';

type Phase = 'rest' | 'throttle' | 'yaw' | 'pitch' | 'roll' | 'range' | 'arm' | 'mode' | 'reset' | 'release' | 'tilt' | 'done';
const ORDER: Phase[] = ['rest', 'throttle', 'yaw', 'pitch', 'roll', 'range', 'arm', 'mode', 'reset', 'release', 'tilt', 'done'];
const STICKS = ['throttle', 'yaw', 'pitch', 'roll'] as const;
const TEXT: Record<Phase, [string, string]> = {
  rest: ['Let go of the sticks', 'Throttle fully down, everything else centred, all switches in the off position. Then press Next.'],
  throttle: ['Throttle: push fully up', 'Hold it there for a moment.'],
  yaw: ['Yaw: push fully right', 'The stick that turns the nose. Mode 2: left stick.'],
  pitch: ['Pitch: push fully forward', 'Away from you. Mode 2: right stick.'],
  roll: ['Roll: push fully right', 'Mode 2: right stick.'],
  range: ['Move both sticks to every corner', 'Go slowly round the edges until all four bars are full.'],
  arm: ['Flip the switch you want for ARM', 'Turn it on and leave it on. Or skip, and arm with the sticks or the Space key.'],
  mode: ['Flip the switch for flight mode', 'A three-position switch is best. You can skip this.'],
  reset: ['Press the switch or button for RESET', 'Puts the drone back at the start. You can skip this.'],
  release: ['Press the switch or button for LETTING GO', 'It releases a load in the delivery jobs. You can skip this: the load also lets go when you hold steady.'],
  tilt: ['Turn the knob or flip the switch for CAMERA TILT', 'Use one that is still free. Turn it all the way to the end where the camera should look down, and leave it there. A button works too: each press moves the camera on. You can skip this.'],
  done: ['Ready', 'Move the sticks and check that the picture follows your hands.'],
};

/** Finds out which input is which by watching what moves. Assumes nothing about the device. */
export class Wizard {
  phase: Phase = 'rest';
  /** Detection progress 0..1. */
  progress = 0;
  /** Waiting for the stick to go back before the next question. */
  returning = false;
  found: Partial<Record<(typeof STICKS)[number], { src: Src; dir: number }>> = {};
  private rest = new Map<string, number>();
  private span = new Map<string, [number, number]>();
  private candidate = '';
  private held = 0;
  private arm?: Switch; private reset?: Switch; private release?: Switch; private mode?: Src; private tilt?: Tilt;
  private pending: { src: Src; value: number; t: number } | null = null;

  get title() { return this.returning && this.phase !== 'range' ? 'Good. Now let go' : TEXT[this.phase][0]; }
  get help() { return this.returning ? 'Back to the resting position.' : TEXT[this.phase][1]; }
  get number() { return ORDER.indexOf(this.phase) + 1; }
  get total() { return ORDER.length; }
  get canNext() { return this.phase === 'rest' || (this.phase === 'range' && this.coverage() >= 1); }
  get canSkip() { return ['arm', 'mode', 'reset', 'release', 'tilt'].includes(this.phase); }
  describe(k: (typeof STICKS)[number]) { const f = this.found[k]; return f ? srcName(f.src) : ''; }

  next(p: PadLike) {
    if (this.phase === 'rest') for (const s of sources(p)) this.rest.set(srcName(s), read(p, s));
    this.advance();
  }
  skip() { if (this.canSkip) this.advance(); }
  private advance() {
    this.phase = ORDER[ORDER.indexOf(this.phase) + 1] ?? 'done';
    this.returning = false; this.held = this.progress = 0; this.candidate = ''; this.pending = null;
  }

  private base(s: Src) { return this.rest.get(srcName(s)) ?? 0; }
  private used(s: Src) {
    const n = srcName(s);
    return [...Object.values(this.found).map((f) => srcName(f!.src)), this.arm && srcName(this.arm.src), this.reset && srcName(this.reset.src), this.release && srcName(this.release.src), this.mode && srcName(this.mode)].includes(n);
  }

  /** How much of every stick's travel has been seen, 0..1. */
  coverage() {
    let worst = 1;
    for (const k of STICKS) {
      const f = this.found[k]; if (!f) return 0;
      const [a, b] = this.span.get(srcName(f.src)) ?? [0, 0], r = this.base(f.src);
      // Throttle rests at one end on a radio, so one side is enough there.
      const sides = k === 'throttle' ? [Math.max(b - r, r - a)] : [b - r, r - a];
      worst = Math.min(worst, ...sides.map((v) => Math.min(1, v / 0.6)));
    }
    return worst;
  }

  update(p: PadLike, dt: number) {
    if (this.phase === 'rest' || this.phase === 'done') return;
    for (const s of sources(p)) {
      const v = read(p, s), n = srcName(s), r = this.span.get(n);
      if (r) { r[0] = Math.min(r[0], v); r[1] = Math.max(r[1], v); } else this.span.set(n, [v, v]);
    }
    if (this.phase === 'range') { this.progress = this.coverage(); return; }

    if (this.returning) {
      const f = this.found[this.phase as (typeof STICKS)[number]];
      if (!f || Math.abs(read(p, f.src) - this.base(f.src)) < 0.25) this.advance();
      return;
    }
    if (this.pending) return this.settleSwitch(p, dt);

    let best: Src | null = null, size = 0.55;
    for (const s of sources(p)) {
      if (this.used(s)) continue;
      const d = Math.abs(read(p, s) - this.base(s));
      if (d > size) { best = s; size = d; }
    }
    const name = best ? srcName(best) : '';
    this.held = best && name === this.candidate ? this.held + dt : 0;
    this.candidate = name;
    const isStick = (STICKS as readonly string[]).includes(this.phase);
    const need = isStick ? 0.4 : 0.05;
    this.progress = Math.min(1, this.held / need);
    if (!best || this.held < need) return;
    if (isStick) {
      this.found[this.phase as (typeof STICKS)[number]] = { src: best, dir: Math.sign(read(p, best) - this.base(best)) };
      this.returning = true;
    } else if (this.phase === 'mode') { this.mode = best; this.advance(); }
    else this.pending = { src: best, value: read(p, best), t: 0 };
  }

  /** A switch stays where it is put. A button springs back, so it must toggle. */
  private settleSwitch(p: PadLike, dt: number) {
    const w = this.pending!;
    w.t += dt;
    // A knob takes a moment to reach its end.
    if (this.phase === 'tilt' && Math.abs(read(p, w.src) - w.value) > 0.03 && Math.abs(read(p, w.src) - this.base(w.src)) >= 0.3) { w.value = read(p, w.src); w.t = 0; }
    const back = Math.abs(read(p, w.src) - this.base(w.src)) < 0.3;
    if (!back && w.t < 0.9) return;
    const sw: Switch = { src: w.src, off: this.base(w.src), on: back ? w.value : read(p, w.src), momentary: back };
    if (this.phase === 'tilt') {
      const at = sw.on, rest = sw.off;
      // A knob that rested in the middle has its other end just as far away.
      this.tilt = back ? { kind: 'step', button: sw } : { kind: 'dial', src: w.src, down: at, up: Math.abs(rest) > 0.3 && rest * at < 0 ? rest : -at };
    } else if (this.phase === 'arm') this.arm = sw; else if (this.phase === 'reset') this.reset = sw; else this.release = sw;
    this.advance();
  }

  result(): DeviceMap {
    const c = (k: (typeof STICKS)[number]): Chan => {
      const f = this.found[k]!, [a, b] = this.span.get(srcName(f.src))!, r = this.base(f.src);
      const trim = (v: number) => r + (v - r) * 0.98;
      return { src: f.src, mid: r, lo: trim(f.dir > 0 ? a : b), hi: trim(f.dir > 0 ? b : a) };
    };
    const throttle = c('throttle');
    const sprung = Math.abs(throttle.lo - throttle.mid) > 0.5;
    return {
      roll: c('roll'), pitch: c('pitch'), yaw: c('yaw'), throttle, sprung, deadband: sprung ? 0.08 : 0.01,
      arm: this.arm, mode: this.mode, reset: this.reset, release: this.release, tilt: this.tilt,
    };
  }
}
