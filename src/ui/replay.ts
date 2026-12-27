import type { FlightMode, Sticks } from '../sim/drone';
import { Drone } from '../sim/drone';
import type { World } from '../sim/world';
import { AFTER, clipAt, FlightMemory, lookout, moment, SLOW, speedAt, startOf, type Clip } from '../race/replay';
import type { View } from '../render/scene';
import { store } from '../store';
import { h, setText } from './dom';
import { drawSticks } from './hud';

/** What the replay needs from the game. */
export interface ReplayHost {
  drone: Drone; view: View; ui: HTMLElement;
  world(): World; speak(text: string): string;
  /** Stop the flight, and go on with it. */
  hold(): void; go(): void;
}
/** Seconds the last picture stays before the flight goes on by itself, for pilots who hold a radio and no mouse. */
const STAY = 3;

/** Offers a replay after a crash, and shows it from outside. It never stops the flight unless it is asked. */
export class Replay {
  playing = false;
  private readonly memory = new FlightMemory();
  /** The last crash of this flight. */
  clip: Clip | null = null;
  private on = false; private offer: HTMLElement | null = null; private card: HTMLElement | null = null;
  private t = 0; private stay = 0; private eye: [number, number, number] = [0, 0, 0]; private after: (() => void) | null = null;
  private readonly puppet = new Drone(); private readonly m = moment();
  private free = 0; private held = 0;
  private bar!: HTMLElement; private speed!: HTMLElement; private slow!: HTMLElement; private sticks!: CanvasRenderingContext2D;
  constructor(private readonly host: ReplayHost) {}

  /** A new flight begins. Demos, cups and flights with friends have no replay. */
  begin(on: boolean) { this.after = null; this.stop(); this.on = on; this.clip = null; this.memory.clear(); }
  /** After every physics step. */
  record(s: Sticks) { if (this.on) this.memory.add(this.host.drone, s); }
  /** Called once for each crash. Returns the reason. */
  crashed(s: Sticks) {
    if (!this.on) return null;
    this.record(s);
    const c = (this.clip = this.memory.clip()); if (!c) return null;
    this.hide(); this.free = this.held = 0;
    this.offer = h('div', { class: 'offer', role: 'status' }, h('b', {}, c.reason.text), h('button', { class: 'btn', onclick: () => this.play() }, 'Watch the replay'), h('small', {}, this.host.speak('{Replay}.')));
    this.host.ui.append(this.offer); return c.reason;
  }
  private hide() { this.offer?.remove(); this.offer = null; }

  /** Every frame in flight. The offer goes away as soon as the pilot flies again. */
  watch(dt: number, s: Sticks, controller: boolean) {
    if (!this.offer || this.playing) return;
    const d = this.host.drone; if (!d.crashed) this.keep();
    if (!d.crashed && d.freeze <= 0 && (d.armed || !d.onGround)) return this.hide();
    // No mouse in hand: let go of the stick, then hold it to the right. Holding on during the crash does not count.
    if (!controller) return;
    if (Math.abs(s.roll) < 0.3) this.free += dt;
    this.held = this.free > 0.1 && s.roll > 0.9 && Math.abs(s.pitch) < 0.5 && Math.abs(s.yaw) < 0.5 ? this.held + dt : 0;
    if (this.held > 0.6) this.play();
  }
  /** The part after the crash is written while the drone tumbles, so take the longest copy there is. */
  private keep() { const c = this.memory.clip(); if (c) this.clip = c; }

  /** The key or the gesture: only while the offer is on the screen. */
  ask() { if (this.offer) this.play(); }
  /** `after` is what to do at the end, when it was opened from the menu. */
  play(after?: () => void) {
    this.keep(); if (!this.clip || this.playing) return;
    this.hide(); this.playing = true; this.after = after ?? null; this.host.hold();
    this.eye = lookout(this.clip, this.host.world()); this.puppet.spec = this.host.drone.spec; this.puppet.mode = this.host.drone.mode as FlightMode;
    const cv = h('canvas', { width: 440, height: 200 }); this.sticks = cv.getContext('2d')!;
    this.bar = h('i'); this.speed = h('span'); this.slow = h('b', {}, 'Slow motion');
    this.card = h('div', { class: 'replay', role: 'dialog', 'aria-label': 'Replay' }, h('div', { class: 'step' }, h('span', {}, 'Replay'), this.slow, this.speed),
      cv, h('div', { class: 'say' }, h('b', {}, this.clip.reason.text), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.stop() }, after ? 'Back' : 'Fly on'), h('button', { class: 'btn', onclick: () => this.rewind() }, 'Watch again'))), h('div', { class: 'progress' }, this.bar));
    this.host.ui.append(this.card); document.body.classList.add('replaying'); this.rewind();
  }
  /** What is on the screen now: the moment, and its seconds after the crash. Null when nothing is played. */
  get past() { return this.playing ? { m: this.m, after: this.t - this.clip!.hit } : null; }
  /** How far to move the picture up, so that the card does not cover the drone. */
  get lift() { return this.playing && this.card ? this.card.offsetHeight / 2 : 0; }
  private rewind() { this.t = startOf(this.clip!); this.stay = 0; (document.activeElement as HTMLElement | null)?.blur(); }
  stop() {
    this.hide(); if (!this.playing) return;
    this.playing = false; this.card?.remove(); this.card = null; document.body.classList.remove('replaying');
    const next = this.after; this.after = null; if (next) next(); else this.host.go();
  }

  /** Move the replay on and place the picture. */
  draw(dt: number) {
    const c = this.clip!, m = this.m, end = Math.min(c.length, c.hit + AFTER), from = startOf(c), d = this.puppet, w = this.host.world();
    this.t = Math.min(end, this.t + dt * speedAt(c, this.t)); clipAt(c, this.t, m);
    d.show(m.pos, m.q); d.power = m.power; d.armed = m.armed; d.crashed = this.t >= c.hit; d.vel.copy(m.vel);
    this.host.view.update(d, 'los', this.eye, 0, 60, dt, w.heightAt(m.pos.x, m.pos.z));
    this.bar.style.width = `${((this.t - from) / Math.max(0.1, end - from)) * 100}%`; setText(this.speed, `${Math.round(m.vel.length() * 3.6)} km/h`);
    this.slow.style.visibility = this.t > c.hit - SLOW ? '' : 'hidden';
    this.sticks.clearRect(0, 0, 440, 200); drawSticks(this.sticks, 220, 100, 190, 24, m.sticks, store.settings.stickMode);
    if (this.t >= end && !this.after && (this.stay += dt) > STAY) this.stop();
  }
}
