import { describe, expect, it } from 'vitest';
import { guess, isRadio, prettyName, sprungThrottle, switchOn, toSticks, type PadLike } from '../src/input/mapping';
import { Wizard } from '../src/input/wizard';

const pad = (axes: number[], buttons: number[] = [], id = 'RadioMaster Pocket Joystick (Vendor: 1209 Product: 4f54)', mapping = ''): PadLike => ({ id, mapping, axes, buttons: buttons.map((value) => ({ value })) });

describe('recognising devices', () => {
  it('knows EdgeTX radios in Chrome and Firefox', () => { expect(isRadio('RadioMaster Boxer Joystick (Vendor: 1209 Product: 4f54)')).toBe(true); expect(isRadio('1209-4f54-OpenTX')).toBe(true); expect(isRadio('Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)')).toBe(false); });
  it('shows a clean name', () => { expect(prettyName('RadioMaster Pocket Joystick (Vendor: 1209 Product: 4f54)')).toBe('RadioMaster Pocket Joystick'); expect(prettyName('1209-4f54-RadioMaster TX16S')).toBe('RadioMaster TX16S'); });
  it('asks for setup when a browser has rearranged a radio, or the device is unknown', () => { expect(guess(pad([0, 0, -1, 0]), 2).sure).toBe(true); expect(guess(pad([0, 0, 0, 0], [], 'EdgeTX', 'standard'), 2).sure).toBe(false); expect(guess(pad([0, 0, 0, 0], [], 'Odd stick'), 2).sure).toBe(false); });
});

describe('default layouts', () => {
  it('RadioMaster AETR', () => {
    const p = pad([0.5, 1, -1, -0.25, -1, 0, 0, 0]);
    const s = toSticks(p, guess(p, 2).map, 0.4, true);
    expect(s.roll).toBeCloseTo(0.5, 1); expect(s.pitch).toBe(1); expect(s.throttle).toBe(0); expect(s.yaw).toBeCloseTo(-0.25, 1);
    expect(switchOn(p, guess(p, 2).map.arm!)).toBe(false);
  });
  it('Xbox pad: up is positive, the middle is hover, and the ground is off', () => {
    const p = (y: number) => pad([0, y, 0, -1], Array(16).fill(0), 'Xbox', 'standard'), m = guess(p(0), 2).map;
    expect(toSticks(p(0), m, 0.4, false).throttle).toBeCloseTo(0.4); expect(toSticks(p(0), m, 0.4, true).throttle).toBe(0);
    expect(toSticks(p(-1), m, 0.4, false).throttle).toBeCloseTo(1); expect(toSticks(p(1), m, 0.4, false).throttle).toBeCloseTo(0); expect(toSticks(p(0), m, 0.4, false).pitch).toBe(1);
    expect(sprungThrottle(0.1, 0.4, true)).toBeGreaterThan(0.4);
  });
});

describe('setup wizard', () => {
  /** A device with any wiring: `wire` says which axis (and direction) each control really uses. */
  function drive(wire: Record<'throttle' | 'yaw' | 'pitch' | 'roll', [number, number]>, restThrottle: number, reach: number, armButton: boolean) {
    const st = { throttle: restThrottle, yaw: 0, pitch: 0, roll: 0 }; let sw = -1, btn = 0;
    const now = () => { const a = Array(8).fill(0); for (const k of ['throttle', 'yaw', 'pitch', 'roll'] as const) a[wire[k][0]] = st[k] * wire[k][1] * reach; if (!armButton) a[7] = sw; return pad(a, [0, btn, 0], 'Mystery'); };
    const w = new Wizard(), go = (sec: number) => { for (let i = 0; i < sec * 60; i++) w.update(now(), 1 / 60); };
    w.next(now());
    for (const k of ['throttle', 'yaw', 'pitch', 'roll'] as const) { expect(w.phase).toBe(k); const r = st[k]; st[k] = 1; go(0.6); st[k] = r; go(0.2); }
    expect(w.phase).toBe('range'); expect(w.canNext).toBe(false);
    for (const v of [-1, 1]) { Object.assign(st, { throttle: v, yaw: v, pitch: v, roll: v }); go(0.1); }
    Object.assign(st, { throttle: restThrottle, yaw: 0, pitch: 0, roll: 0 }); go(0.1);
    expect(w.canNext).toBe(true); w.next(now()); expect(w.phase).toBe('arm');
    if (armButton) { btn = 1; go(0.2); btn = 0; go(0.2); } else { sw = 1; go(1.2); }
    expect(w.phase).toBe('mode'); w.skip(); w.skip(); w.skip(); w.skip(); expect(w.phase).toBe('done');
    return { m: w.result(), set: (o: Partial<typeof st>) => { Object.assign(st, o); return now(); } };
  }
  it('learns a radio with scrambled, reversed and short-travel channels', () => {
    const { m, set } = drive({ throttle: [5, -1], yaw: [0, 1], pitch: [3, -1], roll: [2, 1] }, -1, 0.8, false);
    expect(m.sprung).toBe(false); expect(m.arm).toMatchObject({ src: { k: 'a', i: 7 }, momentary: false });
    const s = toSticks(set({ throttle: 1, yaw: -1, pitch: 1, roll: 0.5 }), m, 0.4, false);
    expect(s.throttle).toBeCloseTo(1); expect(s.yaw).toBeCloseTo(-1); expect(s.pitch).toBeCloseTo(1); expect(s.roll).toBeCloseTo(0.5, 1);
    expect(toSticks(set({ throttle: -1 }), m, 0.4, false).throttle).toBe(0);
  });
  it('learns a sprung game controller with an arm button', () => {
    const { m, set } = drive({ throttle: [1, -1], yaw: [0, 1], pitch: [4, -1], roll: [3, 1] }, 0, 1, true);
    expect(m.sprung).toBe(true); expect(m.arm).toMatchObject({ src: { k: 'b', i: 1 }, momentary: true });
    expect(toSticks(set({ throttle: 0 }), m, 0.4, false).throttle).toBeCloseTo(0.4);
  });
});
