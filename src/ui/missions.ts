import { t as tr } from '../lang';
import { troubles } from '../lessons/own/check';
import type { MissionDraft } from '../lessons/own/edit';
import { cleanMission, cleanTasks, isMap, isOwn, PAR, SPEC, suggest, toLesson, type Mission } from '../lessons/own/mission';
import { missionFrom, missionLink } from '../lessons/own/share';
import type { LessonRunner } from '../lessons/runner';
import type { Lesson } from '../lessons/types';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { save, store } from '../store';
import { passOn } from './copy';
import { h, starRow } from './dom';
import { clock, MissionBuilder, troubleText } from './mission-builder';
import { missionPicture } from './tasks';

type Kid = Node | string | false | null | undefined;
export interface MissionsHost {
  shell(...kids: Kid[]): void; screen(e: HTMLElement): void; modal(...kids: Kid[]): void; close(): void;
  /** Show this map behind the page. */
  place(map: MapId): void;
  fly(l: Lesson): void;
  /** The page these missions belong to. */
  home(): void; /** The same tab, without drawing a page yet. */ land(): void;
}
export const MOST = 30;

/** Saved missions go through the same checks as shared ones, in case the browser's storage was changed. */
let checked = false;
export function missions(): Mission[] {
  if (!checked) { checked = true; store.missions = (Array.isArray(store.missions) ? store.missions : []).map(cleanMission).filter((m): m is Mission => !!m).slice(0, MOST); }
  return store.missions;
}
function draft(): MissionDraft | null {
  const d = store.missionDraft, tasks = d && isMap(d.map) ? cleanTasks(d.map, d.tasks) : null;
  return d && tasks?.length ? { map: d.map, name: typeof d.name === 'string' ? d.name.slice(0, 40) : '', par: Number.isInteger(d.par) && d.par >= PAR[0] && d.par <= PAR[1] ? d.par : 0, tasks, ...(typeof d.saved === 'string' ? { saved: d.saved } : {}) } : null;
}
/** Results of own missions are kept apart: they never count as stars, badges or deliveries. */
const best = (m: Mission) => { const b = store.missionBest[m.id]; return b && Number.isFinite(b.time) && [1, 2, 3].includes(b.stars) ? b : null; };

/** Missions that players make: the list, the builder, links, and the page and the result of one mission. */
export class MissionPages {
  builder: MissionBuilder | null = null;
  /** The mission in the air, and where to go afterwards. */
  private now: { id: string; m: Mission; back: () => void } | null = null;
  constructor(private readonly host: MissionsHost) {}

  /** For the page Jobs and games. */
  card() {
    const list = missions(), d = draft(), link = h('input', { type: 'text', class: 'name', placeholder: 'Paste the link here', 'aria-label': 'Link to a mission', maxlength: 5000, autocomplete: 'off', onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.open(link.value); } });
    return h('section', { class: 'module own' }, h('h3', {}, 'My missions'), h('p', { class: 'muted' }, 'Put tasks on any map, in your own order. Then fly the mission or send it to a friend.'),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.place() }, 'Build a mission'), d && h('button', { class: 'btn', onclick: () => this.build(d) }, `Go on with ${d.name.trim() || 'your mission'}`)),
      h('div', { class: 'courses mt' }, list.map((m) => h('button', { class: 'course', onclick: () => this.page(m) }, missionPicture(m, 104, 78), h('span', {}, h('b', {}, m.name), best(m) && starRow(best(m)!.stars), h('span', { class: 'goal' }, `${this.count(m)}, ${getMap(m.map).name}.`))))),
      h('details', {}, h('summary', {}, 'Did somebody send you a mission?'), h('div', { class: 'row paste' }, link, h('button', { class: 'btn', onclick: () => this.open(link.value) }, 'Open mission'))));
  }
  private count(m: Mission) { return `${m.tasks.length} ${m.tasks.length === 1 ? 'task' : 'tasks'}`; }

  private place() {
    if (draft() && !confirm(tr('You have a mission that is not saved. Throw it away and start a new one?'))) return;
    let n = missions().length + 1; while (missions().some((m) => m.name === `My mission ${n}`)) n++;
    this.host.shell(h('p', { class: 'muted' }, 'Build a mission'), h('h2', {}, 'Where should it be?'), h('p', {}, 'The school ground is the easiest place to begin.'),
      h('div', { class: 'maps' }, MAP_IDS.map((map) => h('button', { class: 'map', onclick: () => this.build({ map, name: `My mission ${n}`, par: 0, tasks: [] }) }, h('img', { src: `./maps/${map}.jpg?v=2`, alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, getMap(map).name))))),
      h('button', { class: 'btn', onclick: () => this.host.home() }, 'Back'));
  }
  build(d: MissionDraft) {
    const keep = (x: MissionDraft | null) => { store.missionDraft = x; save(); };
    this.host.screen((this.builder = new MissionBuilder(d, {
      keep: (x) => keep(x.tasks.length ? x : null),
      back: () => { const m = missions().find((x) => x.id === d.saved), now = cleanMission({ ...d, par: d.par || suggest(d.map, d.tasks) }); if (m && now && m.id === now.id && m.name === now.name) keep(null); this.host.home(); },
      fly: (m) => this.fly(m, () => this.build(d)), share: (m) => this.share(m),
      save: (m) => { if (!this.store(m, d.saved)) return `You have ${MOST} missions. Delete one first.`; d.saved = m.id; keep(d); return 'Saved in My missions.'; },
    })).root);
  }
  /** Save, in the place of the mission it was before the change. */
  private store(m: Mission, from?: string): boolean {
    const list = missions(), i = list.findIndex((x) => x.id === from), same = list.findIndex((x) => x.id === m.id); if (i < 0 && same < 0 && list.length >= MOST) return false;
    if (same >= 0) { list[same] = m; if (i >= 0 && i !== same) list.splice(i, 1); } else if (i >= 0) list[i] = m; else list.push(m);
    if (from && from !== m.id) delete store.missionBest[from]; save(); return true;
  }
  private share(m: Mission) {
    const url = missionLink(m, location.href), { box, buttons } = passOn(url, { label: 'Link', copy: 'Copy link', share: { title: m.name, text: `Fly my drone mission: ${m.name}`, url } });
    this.host.modal(h('h2', {}, 'Share this mission'), h('p', {}, 'The whole mission is inside this link. Anybody who opens it can fly it. Your results are not in it.'), box, h('div', { class: 'row mt' }, ...buttons, h('button', { class: 'btn', onclick: () => this.host.close() }, 'Close')));
  }
  /** A mission from a link. It is checked first, and shown before anything is saved. */
  open(text: string) {
    const m = missionFrom(text);
    if (!m) return this.host.modal(h('h2', {}, 'No mission in this link'), h('p', {}, 'Part of the link may be missing, or it was made with a newer version. Ask for it again and copy all of it.'), h('button', { class: 'btn go', onclick: () => this.host.close() }, 'OK'));
    this.page(missions().find((x) => x.id === m.id) ?? m);
  }

  page(m: Mission) {
    this.host.place(m.map); const mine = missions().some((x) => x.id === m.id), b = best(m), bad = troubles(m.map, m.tasks), again = () => this.page(m);
    this.host.shell(h('p', { class: 'muted' }, `${mine ? 'My mission' : 'A mission from a link'}, ${getMap(m.map).name}, ${this.count(m)}`), h('h2', {}, m.name), missionPicture(m, 560, 260, 'plan big'),
      bad.length > 0 && h('p', { class: 'warnbox' }, `${troubleText(bad[0])} This mission may be impossible to finish.`),
      h('ol', { class: 'tasks' }, m.tasks.map((t) => h('li', {}, t.kind === 'coins' ? `Collect ${t.n} coins` : SPEC[t.kind].name))),
      h('p', {}, `Three stars: finish, no crash or restart, under ${clock(m.par)}. The drone levels itself.`), b && h('p', {}, starRow(b.stars), ' ', h('strong', {}, `Your best time: ${clock(b.time)}`)),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.fly(m, again) }, 'Fly'),
        !mine && h('button', { class: 'btn', onclick: () => { if (this.store(m)) again(); else this.host.modal(h('h2', {}, 'No room'), h('p', {}, `You have ${MOST} missions. Delete one first.`), h('button', { class: 'btn go', onclick: () => this.host.close() }, 'OK')); } }, 'Keep it'),
        mine && h('button', { class: 'btn', onclick: () => { const d = draft(); if (!d || d.saved === m.id || confirm(tr('You have a mission that is not saved. Throw it away and change this one?'))) this.build(d?.saved === m.id ? d : { map: m.map, name: m.name, par: m.par === suggest(m.map, m.tasks) ? 0 : m.par, tasks: structuredClone(m.tasks), saved: m.id }); } }, 'Change'),
        h('button', { class: 'btn', onclick: () => this.share(m) }, 'Share'),
        mine && h('button', { class: 'btn', onclick: () => { if (!confirm(tr(`Delete ${m.name}?`))) return; store.missions = missions().filter((x) => x.id !== m.id); delete store.missionBest[m.id]; save(); this.host.home(); } }, 'Delete'),
        h('button', { class: 'btn', onclick: () => this.host.home() }, 'Back')));
  }

  private fly(m: Mission, back: () => void) { this.now = { id: m.id, m, back }; this.host.fly(toLesson(m)); }
  /** After a flight, back to the builder or the page it began on. False when the flight was no mission of a player. */
  leave(l: Lesson): boolean { if (!isOwn(l) || this.now?.id !== l.id) return false; const { back } = this.now; this.host.land(); back(); return true; }
  /** Show the result. Only missions that are kept here have a best result. */
  finish(l: Lesson, r: LessonRunner): boolean {
    if (!isOwn(l) || this.now?.id !== l.id) return false;
    const { m } = this.now, was = best(m), line = (ok: boolean, a: string, b: string) => h('li', { class: ok ? '' : 'no' }, h('span', {}, `${ok ? '★' : '☆'} ${a}`), h('span', {}, b));
    if (missions().some((x) => x.id === m.id)) { store.missionBest[m.id] = { stars: Math.max(was?.stars ?? 0, r.stars), time: Math.min(was?.time ?? Infinity, Math.round(r.time * 10) / 10) }; save(); }
    this.host.modal(h('h2', {}, m.name), starRow(r.stars), h('ul', { class: 'checks' }, line(true, 'Finished', ''), line(r.slips === 0, 'No crash or restart', r.slips ? String(r.slips) : ''), line(r.time <= m.par, `Under ${clock(m.par)}`, clock(r.time))),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.host.fly(l) }, 'Fly it again'), h('button', { class: 'btn', onclick: () => this.leave(l) }, 'Back')));
    return true;
  }
}
