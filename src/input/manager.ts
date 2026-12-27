import type { FlightMode, Sticks } from '../sim/drone';
import { save, store } from '../store';
import { TiltReader, withTilt } from './tilt';
import { guess, isRadio, prettyName, read, sprungThrottle, switchOn, toSticks, type DeviceMap, type PadLike } from './mapping';

export type Source = 'controller' | 'keyboard' | 'touch';
export type Action = 'arm' | 'disarm' | 'toggleArm' | 'reset' | 'camera' | 'mode' | 'pause' | 'release' | 'replay';
export interface FlightContext { hover: number; onGround: boolean; armed: boolean; playing: boolean; /** Throttle for a sprung stick at y, when the drone helps with height. */ lift?: (y: number) => number }

const FLY = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const TILT = new Set(['KeyQ', 'KeyZ']);
const KEYS: Record<string, Action> = { Space: 'toggleArm', KeyR: 'reset', KeyC: 'camera', KeyM: 'mode', KeyE: 'release', KeyV: 'replay', Escape: 'pause', KeyP: 'pause' };

/** Turns any controller, the keyboard or touch into the same four sticks. */
export class Input {
  readonly sticks: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  source: Source = 'keyboard';
  pad: Gamepad | null = null;
  map: DeviceMap | null = null;
  /** False when the mapping is only a guess. */
  sure = true;
  chosen: number | null = null;
  /** Position of the flight-mode switch, once it has been moved. */
  modeSwitch: FlightMode | null = null;
  /** The camera buttons on the screen: 1 up, -1 down. */
  touchTilt = 0;
  private readonly tilting = new TiltReader();
  readonly touch = { active: false, l: [0, 0] as [number, number], r: [0, 0] as [number, number] };
  onAction: (a: Action) => void = () => {};
  onLost: () => void = () => {};
  onFound: () => void = () => {};

  private keys = new Set<string>();
  private armSeen: boolean | null = null;
  private resetSeen: boolean | null = null;
  private releaseSeen: boolean | null = null;
  private modeStart: number | null = null;
  private gesture = 0;
  private padId = '';
  private lastAxes: number[] = [];

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat || (e.target as HTMLElement)?.closest?.('input,select,textarea')) return;
      if (this.playing && (FLY.has(e.code) || e.code === 'Space')) e.preventDefault();
      if (FLY.has(e.code)) { this.keys.add(e.code); if (this.playing) this.source = 'keyboard'; }
      if (TILT.has(e.code)) this.keys.add(e.code);
      if (e.shiftKey || e.code.startsWith('Shift')) this.keys.add('Shift');
      const a = KEYS[e.code]; if (a) this.onAction(a);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code.startsWith('Shift')) this.keys.delete('Shift'); });
    addEventListener('blur', () => this.keys.clear());
  }
  private playing = false;

  get pads(): Gamepad[] { return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected && p.axes.length + p.buttons.length >= 4); }
  get name() { return this.pad ? prettyName(this.pad.id) : ''; }
  get radio() { return !!this.pad && isRadio(this.pad.id); }

  useMap(m: DeviceMap) {
    if (!this.pad) return;
    m = withTilt(this.pad, m); this.map = m; this.sure = true; this.tilting.reset(); this.armSeen = this.resetSeen = this.releaseSeen = null; this.modeStart = null; this.modeSwitch = null;
    store.devices[this.pad.id] = m; save();
  }
  forget() { if (this.pad) { delete store.devices[this.pad.id]; save(); this.adopt(this.pad); } }

  private adopt(p: Gamepad) {
    this.padId = p.id; this.pad = p;
    const saved = store.devices[p.id], g = guess(p, store.settings.stickMode);
    // A game controller saved before the release button existed gets the usual one.
    this.map = saved && p.mapping === 'standard' && saved.sprung && !saved.release ? { ...saved, release: g.map.release } : saved ?? g.map; this.map = withTilt(p, this.map); this.sure = !!saved || g.sure; this.tilting.reset();
    this.armSeen = this.resetSeen = this.releaseSeen = null; this.modeStart = null; this.modeSwitch = null; this.lastAxes = [...p.axes];
  }

  private findPad() {
    const pads = this.pads;
    const p = pads.find((x) => x.index === this.chosen) ?? pads.find((x) => isRadio(x.id)) ?? pads.find((x) => x.mapping === 'standard') ?? pads[0];
    if (!p) {
      if (this.pad) { this.pad = null; this.map = null; this.padId = ''; const was = this.source; if (was === 'controller') { this.source = 'keyboard'; this.onLost(); } }
      return;
    }
    if (p.id !== this.padId) { this.adopt(p); this.source = 'controller'; this.onFound(); }
    this.pad = p;
  }

  /** Call once per frame, never per physics step. */
  poll(dt: number, c: FlightContext) {
    this.playing = c.playing;
    this.findPad();
    if (this.pad && this.map) {
      if (this.source !== 'controller' && this.pad.axes.some((v, i) => Math.abs(v - (this.lastAxes[i] ?? v)) > 0.2)) this.source = 'controller';
      if (this.source === 'controller') this.lastAxes = [...this.pad.axes];
      this.switches(this.pad, this.map);
    }
    if (this.source === 'controller' && this.pad && this.map) Object.assign(this.sticks, toSticks(this.pad, this.map, c.hover, c.onGround, c.lift));
    else if (this.source === 'touch') this.fromTouch(c);
    else this.fromKeys(dt, c);
    this.stickArm(dt, c);
    // The camera listens to every device at once, so a radio without a spare knob can still use the keyboard.
    const t = this.pad && this.map ? this.tilting.read(this.pad, this.map.tilt) : { tilt: 0, tiltTo: null }, keys = Number(this.keys.has('KeyQ')) - Number(this.keys.has('KeyZ'));
    this.sticks.tilt = Math.max(-1, Math.min(1, t.tilt + keys + this.touchTilt)); this.sticks.tiltTo = t.tiltTo;
  }

  private switches(p: PadLike, m: DeviceMap) {
    if (m.arm) {
      const on = switchOn(p, m.arm);
      // Only a change counts. A switch already on when the page opens must go off first, as on a real drone.
      if (on !== null) {
        if (this.armSeen !== null && on !== this.armSeen) {
          if (m.arm.momentary) { if (on) this.onAction('toggleArm'); } else this.onAction(on ? 'arm' : 'disarm');
        }
        this.armSeen = on;
      }
    }
    if (m.reset) { const on = switchOn(p, m.reset); if (on !== null) { if (on && this.resetSeen === false) this.onAction('reset'); this.resetSeen = on; } }
    if (m.release) { const on = switchOn(p, m.release); if (on !== null) { if (this.releaseSeen !== null && on !== this.releaseSeen && (on || !m.release.momentary)) this.onAction('release'); this.releaseSeen = on; } }
    if (m.mode) {
      const v = read(p, m.mode);
      this.modeStart ??= v;
      if (this.modeSwitch !== null || Math.abs(v - this.modeStart) > 0.4) this.modeSwitch = v < -0.33 ? 'angle' : v > 0.33 ? 'acro' : 'horizon';
    }
  }

  /** Works on every device: throttle down and yaw right to arm, yaw left to disarm. On the ground only. */
  private stickArm(dt: number, c: FlightContext) {
    if (this.source !== 'controller' || !c.onGround) { this.gesture = 0; return; }
    const s = this.sticks, quiet = s.throttle < 0.04 && Math.abs(s.roll) < 0.4 && Math.abs(s.pitch) < 0.4;
    const dir = quiet && Math.abs(s.yaw) > 0.9 ? Math.sign(s.yaw) : 0;
    this.gesture = dir && (dir > 0) !== c.armed ? this.gesture + dt : 0;
    if (this.gesture > 0.8) { this.gesture = 0; this.onAction(dir > 0 ? 'arm' : 'disarm'); }
  }

  private fromKeys(dt: number, c: FlightContext) {
    const k = (code: string) => (this.keys.has(code) ? 1 : 0), full = this.keys.has('Shift');
    const s = this.sticks, amount = full ? 1 : 0.45;
    const ease = (now: number, want: number) => now + (want - now) * Math.min(1, dt * 11);
    s.roll = ease(s.roll, (k('ArrowRight') - k('ArrowLeft')) * amount);
    s.pitch = ease(s.pitch, (k('ArrowUp') - k('ArrowDown')) * amount);
    s.yaw = ease(s.yaw, (k('KeyD') - k('KeyA')) * (full ? 1 : 0.55));
    // With no key held the throttle rests at hover in the air and at zero on the ground.
    const y = (k('KeyW') - k('KeyS')) * (full ? 1 : c.lift ? 0.5 : 0.32);
    const want = sprungThrottle(y, c.hover, c.onGround, c.lift);
    s.throttle = want === 0 ? 0 : ease(s.throttle, want);
  }

  private fromTouch(c: FlightContext) {
    const { l, r } = this.touch, m2 = store.settings.stickMode === 2;
    const y = m2 ? l[1] : r[1];
    // Thumbs on glass are less precise than a radio, so the middle of the travel is made gentler.
    const soft = (v: number) => v * (0.45 + 0.55 * v * v);
    Object.assign(this.sticks, { yaw: soft(l[0]), roll: soft(r[0]), pitch: soft(m2 ? r[1] : l[1]), throttle: sprungThrottle(Math.abs(y) < 0.08 ? 0 : soft(y), c.hover, c.onGround, c.lift) });
  }
}
