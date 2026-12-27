import type { Sticks } from '../sim/drone';
import { CROSS_TILT, type Tilt } from './tilt';

/** One physical input: an axis, or a button (some browsers report a radio channel as an analogue button). */
export interface Src { k: 'a' | 'b'; i: number }
/** Raw values at full left/down/back, at rest, and at full right/up/forward. */
export interface Chan { src: Src; lo: number; mid: number; hi: number }
export interface Switch { src: Src; off: number; on: number; momentary: boolean }
export interface DeviceMap {
  roll: Chan; pitch: Chan; yaw: Chan; throttle: Chan;
  arm?: Switch; mode?: Src; reset?: Switch;
  /** Lets go of a load. */
  release?: Switch;
  /** Tilts the camera of a camera drone. */
  tilt?: Tilt;
  /** Game controllers: the throttle stick springs back to the middle. */
  sprung: boolean;
  deadband: number;
}
/** The parts of a Gamepad we use, so tests can pass a plain object. */
export interface PadLike { id: string; mapping: string; axes: readonly number[]; buttons: readonly { value: number }[] }

export const read = (p: PadLike, s: Src) => (s.k === 'a' ? p.axes[s.i] ?? 0 : (p.buttons[s.i]?.value ?? 0) * 2 - 1);
export const sources = (p: PadLike): Src[] => [
  ...p.axes.map((_, i) => ({ k: 'a' as const, i })), ...p.buttons.map((_, i) => ({ k: 'b' as const, i })),
];
export const srcName = (s: Src) => (s.k === 'a' ? `axis ${s.i + 1}` : `button ${s.i + 1}`);

/** 1209:4f54 is the USB id shared by EdgeTX and OpenTX radios in joystick mode. */
export const isRadio = (id: string) => /1209.{0,14}4f54|edgetx|opentx|radiomaster|jumper|frsky|taranis|tx16|tx12|boxer|zorro|betafpv|flysky|tbs|tango/i.test(id);
export const prettyName = (id: string) =>
  id.replace(/\((?:STANDARD GAMEPAD\s*)?Vendor:.*?\)/i, '').replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, '').trim() || 'Controller';

const chan = (i: number, flip = false): Chan => ({ src: { k: 'a', i }, lo: flip ? 1 : -1, mid: 0, hi: flip ? -1 : 1 });

/** EdgeTX "Classic" joystick with the default AETR order: channels 1 to 8 arrive as axes, right/forward/up positive. */
export const radioMap = (order: 'AETR' | 'TAER' = 'AETR'): DeviceMap => {
  const at = (c: string) => chan(order.indexOf(c));
  return {
    roll: at('A'), pitch: at('E'), throttle: at('T'), yaw: at('R'), sprung: false, deadband: 0.01,
    arm: { src: { k: 'a', i: 4 }, off: -1, on: 1, momentary: false }, mode: { k: 'a', i: 5 },
  };
};
/** Xbox, PlayStation and similar pads, laid out like a Mode 2 or Mode 1 radio. Browsers report stick up as negative. */
export const padMap = (mode: 1 | 2): DeviceMap => ({
  yaw: chan(0), roll: chan(2), sprung: true, deadband: 0.08,
  throttle: chan(mode === 2 ? 1 : 3, true), pitch: chan(mode === 2 ? 3 : 1, true),
  arm: { src: { k: 'b', i: 0 }, off: -1, on: 1, momentary: true },
  reset: { src: { k: 'b', i: 3 }, off: -1, on: 1, momentary: true },
  release: { src: { k: 'b', i: 1 }, off: -1, on: 1, momentary: true }, tilt: CROSS_TILT,
});

/** Best first guess for a device, and whether the pilot should confirm it with the setup wizard. */
export function guess(p: PadLike, mode: 1 | 2): { map: DeviceMap; sure: boolean } {
  if (isRadio(p.id)) return { map: radioMap(), sure: p.mapping !== 'standard' && p.axes.length >= 4 };
  if (p.mapping === 'standard') return { map: padMap(mode), sure: true };
  return { map: radioMap(), sure: false };
}

export function normal(p: PadLike, c: Chan, deadband = 0): number {
  const v = read(p, c.src);
  const up = c.hi - c.mid, down = c.mid - c.lo;
  const t = v - c.mid;
  const towardsHi = up !== 0 && Math.sign(t) === Math.sign(up);
  const n = towardsHi ? t / up : down !== 0 ? t / down : 0;
  const x = Math.max(-1, Math.min(1, n)), a = Math.abs(x);
  return a <= deadband ? 0 : (Math.sign(x) * (a - deadband)) / (1 - deadband);
}
export const switchOn = (p: PadLike, s: Switch): boolean | null => {
  const t = (read(p, s.src) - s.off) / (s.on - s.off || 1);
  return t > 0.7 ? true : t < 0.3 ? false : null;
};

/** On a sprung stick the middle means "hover", and on the ground the middle means "off", so arming just works. */
export const sprungThrottle = (y: number, hover: number, onGround: boolean, lift?: (y: number) => number) =>
  onGround && y <= 0.05 ? 0 : lift ? lift(y) : y >= 0 ? hover + y * (1 - hover) : hover * (1 + y);

export function toSticks(p: PadLike, m: DeviceMap, hover: number, onGround: boolean, lift?: (y: number) => number): Sticks {
  let throttle: number;
  if (m.sprung) throttle = sprungThrottle(normal(p, m.throttle, m.deadband), hover, onGround, lift);
  else {
    const { lo, hi } = m.throttle;
    throttle = Math.max(0, Math.min(1, (read(p, m.throttle.src) - lo) / (hi - lo || 1)));
    if (throttle < 0.02) throttle = 0;
  }
  return { roll: normal(p, m.roll, m.deadband), pitch: normal(p, m.pitch, m.deadband), yaw: normal(p, m.yaw, m.deadband), throttle };
}
