import { read, switchOn, type DeviceMap, type PadLike, type Src, type Switch } from './mapping';

/** What turns the camera: a knob or a switch that stays where it is put, two buttons that are held, or one button that steps on. */
export type Tilt =
  | { kind: 'dial'; src: Src; down: number; up: number }
  | { kind: 'pair'; up: Src; down: Src }
  | { kind: 'step'; button: Switch };

const same = (a: Src, b: Src) => a.k === b.k && a.i === b.i;
/** Is this input already doing something else? */
export const taken = (m: DeviceMap, s: Src) =>
  [m.roll.src, m.pitch.src, m.yaw.src, m.throttle.src, m.arm?.src, m.reset?.src, m.release?.src, m.mode].some((o) => !!o && same(o, s));

/** Up and down on the cross of a standard game controller. */
export const CROSS_TILT: Tilt = { kind: 'pair', up: { k: 'b', i: 12 }, down: { k: 'b', i: 13 } };
/** Give a standard game controller its usual tilt buttons, unless the pilot uses them for something else. */
export const withTilt = (p: PadLike, m: DeviceMap): DeviceMap =>
  m.tilt || p.mapping !== 'standard' || !m.sprung || taken(m, CROSS_TILT.up) || taken(m, CROSS_TILT.down) ? m : { ...m, tilt: CROSS_TILT };

/** Places one button steps through: level, half down, straight down. 1 is fully up. */
const STEPS = [0.82, 0.41, 0];

/** Turns that input into a speed or a place for the camera. */
export class TiltReader {
  private start: number | null = null; private moved = false; private was: boolean | null = null; private at = 0;
  reset() { this.start = this.was = null; this.moved = false; this.at = 0; }
  read(p: PadLike, t: Tilt | undefined): { tilt: number; tiltTo: number | null } {
    if (!t) return { tilt: 0, tiltTo: null };
    if (t.kind === 'pair') return { tilt: Number(read(p, t.up) > 0) - Number(read(p, t.down) > 0), tiltTo: null };
    if (t.kind === 'dial') {
      const v = read(p, t.src); this.start ??= v;
      // A knob that nobody has touched must not pull the camera away.
      if (Math.abs(v - this.start) > 0.06) this.moved = true;
      return { tilt: 0, tiltTo: this.moved ? Math.max(0, Math.min(1, (v - t.down) / (t.up - t.down || 1))) : null };
    }
    const on = switchOn(p, t.button);
    if (on !== null) { if (on && this.was === false) { this.at = (this.at + 1) % STEPS.length; this.moved = true; } this.was = on; }
    return { tilt: 0, tiltTo: this.moved ? STEPS[this.at] : null };
  }
}
