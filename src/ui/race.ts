import { t as tr } from '../lang';
import { builtIns, cleanCourse, suits, type Course } from '../race/course';
import type { Cup, Rival } from '../race/cup';
import { CupPages } from './cup';
import { isDaily } from '../race/daily';
import type { Draft } from '../race/edit';
import { bestLap, courses, deleteCourse, draft, MOST, saveCourse, seconds, streak, tidy, today } from '../race/records';
import { courseFrom, courseLink } from '../race/share';
import { DRONES, type FlightMode } from '../sim/drone';
import { RACERS } from '../sim/fleet';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { save, store } from '../store';
import { logLink } from './log';
import { medalMark, medalTimes } from './medals';
import { Builder } from './builder';
import { passOn } from './copy';
import { h } from './dom';
import { coursePicture } from './plan';

type Kid = Node | string | false | null | undefined;
export interface Host {
  shell(...kids: Kid[]): void;
  /** `back` opens the page to return to after the flight. */
  fly(c: Course, o: { drone: string; mode: FlightMode }, back: () => void): void;
  /** Show the map of this course behind the page. */
  place(c: Course): void;
  field(name: string, help: string, control: Node): HTMLElement;
  lesson(id: string): void;
  /** Fill the whole screen with one element. */
  screen(e: HTMLElement): void;
  modal(...kids: Kid[]): void; close(): void;
  /** The part of the page about flying with friends. */
  friends(): HTMLElement;
  log(): void; home(): void; land(): void; cup(c: Cup, rivals: Rival[]): void;
}

const dateWords = (c: Course) => new Date(`${c.id.slice(4)}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });

/** The Race tab: courses to fly against the clock. */
export class RacePages {
  /** The drone picked for a course during this visit. */
  private readonly picked = new Map<string, string>();
  builder: Builder | null = null;
  readonly cup: CupPages;
  constructor(private readonly host: Host) { this.cup = new CupPages(host); }

  home() {
    tidy(); const c = today(), best = bestLap(c), n = streak();
    this.host.shell(
      h('section', { class: 'next today' }, h('div', {}, h('p', { class: 'muted' }, `Today's course, ${dateWords(c)}`), h('h2', {}, c.name),
        h('p', {}, `${c.gates.length} gates, ${getMap(c.map).name}. A new course every day, the same for everybody.`),
        h('p', {}, medalMark(c, best), h('strong', {}, best ? `Your best today: ${seconds(best)}. ` : 'Not flown yet today. '), n > 0 && `${n} ${n === 1 ? 'day' : 'days'} in a row${best ? '' : '. Fly a lap to keep it going'}.`),
        h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.course(c) }, 'Open course'), logLink(this.host.log))), coursePicture(c, 240, 180, 'plan side')), this.cup.card(), this.host.friends(),
      h('section', { class: 'module' }, h('h3', {}, 'Race tracks'), h('p', { class: 'muted' }, 'Fly the gates in order, as fast as you can. Your best lap on every course is saved.'), h('div', { class: 'courses' }, builtIns().map((c) => this.card(c)))), this.mine());
  }
  private mine() {
    const list = courses(), d = draft(), link = h('input', { type: 'text', class: 'name', placeholder: 'Paste the link here', 'aria-label': 'Link to a course', maxlength: 5000, autocomplete: 'off', onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.open(link.value); } });
    return h('section', { class: 'module' }, h('h3', {}, 'My courses'), h('p', { class: 'muted' }, 'Put gates where you like, on any map. Then fly the course or send it to a friend.'),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.place() }, 'Build a course'), d && h('button', { class: 'btn', onclick: () => this.build(d) }, `Go on with ${d.name.trim() || 'your course'}`)),
      h('div', { class: 'courses mt' }, list.map((c) => this.card(c))),
      h('p', { class: 'mt' }, 'Did somebody send you a course?'), h('div', { class: 'row paste' }, link, h('button', { class: 'btn', onclick: () => this.open(link.value) }, 'Open')));
  }

  /** First question of the builder: where? */
  private place() {
    if (draft() && !confirm(tr('You have a course that is not saved. Throw it away and start a new one?'))) return;
    let n = courses().length + 1; while (courses().some((c) => c.name === `My course ${n}`)) n++;
    this.host.shell(h('p', { class: 'muted' }, 'Build a course'), h('h2', {}, 'Where should it be?'), h('p', {}, 'The school ground is the easiest place to begin.'),
      h('div', { class: 'maps' }, MAP_IDS.map((id: MapId) => h('button', { class: 'map', onclick: () => this.build({ map: id, name: `My course ${n}`, gates: [] }) }, h('img', { src: `./maps/${id}.jpg?v=2`, alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, getMap(id).name))))),
      h('button', { class: 'btn', onclick: () => this.home() }, 'Back'));
  }
  build(d: Draft) {
    const made = () => cleanCourse({ ...d, drone: suits(getMap(d.map)) })!, keep = (x: Draft | null) => { store.draft = x; save(); };
    this.host.screen((this.builder = new Builder(d, {
      keep, back: () => { const c = d.saved && made(); if (c && c.id === d.saved && courses().some((x) => x.id === c.id && x.name === c.name)) keep(null); this.home(); },
      fly: () => { const c = made(); this.host.fly(c, { drone: c.drone ?? store.free.drone, mode: store.free.mode }, () => this.build(d)); },
      share: () => this.share(made()),
      save: () => { const r = saveCourse(made(), d.saved); if (!r) return `You have ${MOST} courses. Delete one first.`; d.saved = r.course.id; keep(d); return r.reset ? 'Saved. The gates changed, so lap times start again.' : 'Saved in My courses.'; },
    })).root);
  }
  private share(c: Course) {
    const url = courseLink(c, location.href), { box, buttons } = passOn(url, { label: 'Link', copy: 'Copy link', share: { title: c.name, text: `Fly my drone course: ${c.name}`, url } });
    this.host.modal(h('h2', {}, 'Share this course'), h('p', {}, 'The whole course is inside this link. Anybody who opens it can fly it. Your lap times are not in it.'), box,
      h('div', { class: 'row mt' }, ...buttons, h('button', { class: 'btn', onclick: () => this.host.close() }, 'Close')));
  }
  /** A course from a link. It is checked first, and shown before anything is saved. */
  open(text: string) {
    const c = courseFrom(text);
    if (!c) return this.host.modal(h('h2', {}, 'No course in this link'), h('p', {}, 'Part of the link may be missing, or it was made with a newer version. Ask for it again and copy all of it.'), h('button', { class: 'btn go', onclick: () => this.host.close() }, 'OK'));
    this.course(courses().find((x) => x.id === c.id) ?? c);
  }

  private card(c: Course) {
    const best = bestLap(c);
    return h('button', { class: 'course', onclick: () => this.course(c) }, coursePicture(c, 104, 78), h('span', {}, h('b', {}, c.name), medalMark(c, best), h('span', { class: 'goal' }, `${c.gates.length} gates. ${getMap(c.map).name === c.name ? '' : `${getMap(c.map).name}. `}${best ? `Best lap: ${seconds(best)}` : 'No lap yet.'}`)));
  }

  course(c: Course) {
    this.host.place(c);
    const best = bestLap(c), own = this.picked.get(c.id) ?? c.drone ?? store.free.drone, drone = RACERS.some((d) => d.id === own) ? own : 'trainer', mode = store.free.mode, again = () => this.course(c), mine = courses().some((x) => x.id === c.id), sent = !mine && c.id.startsWith('c-');
    const pick = <T extends string>(now: T, list: [T, string][], set: (v: T) => void) => h('div', { class: 'seg' }, list.map(([v, t]) => h('button', { 'aria-pressed': String(v === now), onclick: () => { set(v); save(); again(); } }, t)));
    this.host.shell(h('p', { class: 'muted' }, `${isDaily(c.id) ? `Today's course, ${dateWords(c)}` : sent ? 'A course from a link' : mine ? 'My course' : 'Course'}, ${getMap(c.map).name}, ${c.gates.length} gates`), h('h2', {}, c.name),
      coursePicture(c, 560, 260, 'plan big'),
      h('p', {}, 'The clock starts when you fly through gate 1. Fly the gates in order. The next gate has a green side and a red side: go in from the green. Go through gate 1 again to finish the lap.'),
      h('p', {}, best ? h('strong', {}, `Your best lap: ${seconds(best)}`) : 'No lap yet. The first time, just try to get round.'),
      isDaily(c.id) && h('p', { class: 'small muted' }, 'Everybody gets this course today, but your times stay on this device. To race a friend, compare your times yourselves. Tomorrow there is a new one.'),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.host.fly(c, { drone, mode }, again) }, 'Fly'), sent && h('button', { class: 'btn', onclick: () => { if (saveCourse(c)) again(); else this.host.modal(h('h2', {}, 'No room'), h('p', {}, `You have ${MOST} courses. Delete one first.`), h('button', { class: 'btn go', onclick: () => this.host.close() }, 'OK')); } }, 'Keep it'),
        mine && h('button', { class: 'btn', onclick: () => { const d = draft(); if (!d || d.saved === c.id || confirm(tr('You have a course that is not saved. Throw it away and change this one?'))) this.build(d?.saved === c.id ? d : { map: c.map, name: c.name, gates: structuredClone(c.gates), saved: c.id }); } }, 'Change'),
        (mine || sent) && h('button', { class: 'btn', onclick: () => this.share(c) }, 'Share'),
        mine && h('button', { class: 'btn', onclick: () => { if (confirm(tr(`Delete ${c.name}?`))) { deleteCourse(c.id); this.home(); } } }, 'Delete'),
        h('button', { class: 'btn', onclick: () => this.home() }, 'Back')),
      medalTimes(c, best),
      h('div', { class: 'mt' },
        this.host.field('Drone', c.drone && drone === c.drone ? `Best for this course. ${DRONES[drone].note}` : DRONES[drone].note, pick(drone, RACERS.map((d) => [d.id, d.name]), (v) => this.picked.set(c.id, v))),
        this.host.field('Mode', { angle: 'Levels itself. Easiest for your first laps.', horizon: 'Levels itself, but full stick flips.', acro: 'No levelling at all. The fastest, once you know it.' }[mode], pick<FlightMode>(mode, [['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']], (v) => { store.free.mode = v; })),
        this.host.field('Ghost', 'Your best lap flies with you as a see-through pink drone. You cannot hit it.', pick(store.settings.ghost ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], (v) => { store.settings.ghost = v === 'on'; }))),
      !store.stars.forward && h('p', { class: 'small muted mt' }, 'New to gates? This lesson helps: ', h('button', { class: 'link', onclick: () => this.host.lesson('forward') }, 'Fly out and stop')));
  }
}
