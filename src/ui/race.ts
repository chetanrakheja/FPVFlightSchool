import { builtIns, type Course } from '../race/course';
import { bestLap, seconds } from '../race/records';
import { DRONES, type FlightMode } from '../sim/drone';
import { getMap } from '../sim/maps';
import { save, store } from '../store';
import { h } from './dom';
import { coursePicture } from './plan';

type Kid = Node | string | false | null | undefined;
export interface Host {
  shell(...kids: Kid[]): void;
  /** `back` opens the page to return to after the flight. */
  fly(c: Course, o: { drone: string; mode: FlightMode }, back: () => void): void;
  field(name: string, help: string, control: Node): HTMLElement;
  lesson(id: string): void;
}

/** The Race tab: courses to fly against the clock. */
export class RacePages {
  /** The drone picked for a course during this visit. */
  private readonly picked = new Map<string, string>();
  constructor(private readonly host: Host) {}

  home() {
    this.host.shell(h('h2', {}, 'Race'), h('p', {}, 'Fly through the gates in order, as fast as you can. Your best lap on every course is saved.'),
      h('section', { class: 'module' }, h('h3', {}, 'Race tracks'), h('div', { class: 'courses' }, builtIns().map((c) => this.card(c)))));
  }
  private card(c: Course) {
    const best = bestLap(c);
    return h('button', { class: 'course', onclick: () => this.course(c) }, coursePicture(c, 104, 78), h('span', {}, h('b', {}, c.name), h('span', { class: 'goal' }, `${c.gates.length} gates. ${getMap(c.map).name === c.name ? '' : `${getMap(c.map).name}. `}${best ? `Best lap: ${seconds(best)}` : 'No lap yet.'}`)));
  }

  course(c: Course) {
    const best = bestLap(c), own = this.picked.get(c.id) ?? c.drone ?? store.free.drone, drone = DRONES[own] ? own : 'trainer', mode = store.free.mode, again = () => this.course(c);
    const pick = <T extends string>(now: T, list: [T, string][], set: (v: T) => void) => h('div', { class: 'seg' }, list.map(([v, t]) => h('button', { 'aria-pressed': String(v === now), onclick: () => { set(v); save(); again(); } }, t)));
    this.host.shell(h('p', { class: 'muted' }, `Course, ${getMap(c.map).name}, ${c.gates.length} gates`), h('h2', {}, c.name),
      coursePicture(c, 560, 300, 'plan big'),
      h('p', {}, 'The clock starts when you fly through gate 1. Fly the gates in order. The next gate is orange. Go through gate 1 again to finish the lap.'),
      h('p', {}, best ? h('strong', {}, `Your best lap: ${seconds(best)}`) : 'No lap yet. The first time, just try to get round.'),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.host.fly(c, { drone, mode }, again) }, 'Fly'), h('button', { class: 'btn', onclick: () => this.home() }, 'Back')),
      h('div', { class: 'mt' },
        this.host.field('Drone', c.drone && drone === c.drone ? `Best for this course. ${DRONES[drone].note}` : DRONES[drone].note, pick(drone, Object.values(DRONES).map((d) => [d.id, d.name]), (v) => this.picked.set(c.id, v))),
        this.host.field('Mode', { angle: 'Levels itself. Easiest for your first laps.', horizon: 'Levels itself, but full stick flips.', acro: 'No levelling at all. The fastest, once you know it.' }[mode], pick<FlightMode>(mode, [['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']], (v) => { store.free.mode = v; })),
        this.host.field('Ghost', 'Your best lap flies with you as a see-through pink drone. You cannot hit it.', pick(store.settings.ghost ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], (v) => { store.settings.ghost = v === 'on'; }))),
      !store.stars.forward && h('p', { class: 'small muted mt' }, 'New to gates? This lesson helps: ', h('button', { class: 'link', onclick: () => this.host.lesson('forward') }, 'Fly out and stop')));
  }
}
