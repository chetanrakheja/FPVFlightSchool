import { dailyCourse } from '../race/daily';
import { courses } from '../race/records';
import { medal } from '../race/medals';
import { pilotLog } from '../progress/log';
import { save, store } from '../store';
import { h } from './dom';

/** Recover older best times before the Race page clears yesterday's course. */
export function restoreLog() {
  courses();
  const before = Object.keys(store.medals).length;
  for (const [id, time] of Object.entries(store.laps)) {
    if (!/^day-\d{4}-\d\d-\d\d$/.test(id) || store.medals[id]) continue;
    try { const m = medal(dailyCourse(id.slice(4)), time); if (m) store.medals[id] = m; } catch { /* Unknown date in an old save. */ }
  }
  const log = pilotLog(store);
  if (Object.keys(log.medals).length !== before) { store.medals = log.medals; save(); }
  awards();
}

export function awards() {
  const fresh = pilotLog(store).badges.filter((b) => b.earned && !store.badges.includes(b.id));
  if (!fresh.length) return '';
  store.badges.push(...fresh.map((b) => b.id)); save();
  return (fresh.length === 1 ? 'New badge: ' : 'New badges: ') + fresh.map((b) => b.name).join(', ');
}
export function badgeNotice() {
  const text = awards();
  return text && h('p', { class: 'award', role: 'status' }, text);
}

const badge = () => h('i', { class: 'pin', 'aria-hidden': 'true' });
export const logLink = (open: () => void) => h('button', { class: 'link log-link', onclick: open }, 'Pilot log');
export function logCard(open: () => void) {
  const l = pilotLog(store);
  return h('button', { class: 'log-card', onclick: open }, badge(), h('span', {}, h('b', {}, l.rank), h('small', {}, `${l.earned} of ${l.badges.length} badges`)), h('span', { class: 'link' }, 'Pilot log'));
}
export function logPage(back: () => void) {
  const l = pilotLog(store);
  return h('section', { class: 'log' }, h('div', { class: 'row' }, h('h2', {}, 'Pilot log'), h('button', { class: 'link', onclick: back }, 'Back')),
    h('div', { class: 'rank' }, h('strong', {}, l.rank), h('span', {}, `${l.earned} of ${l.badges.length} badges`),
      h('div', { class: 'progress' }, h('i', { style: `width:${100 * l.earned / l.badges.length}%` })), h('span', {}, l.next)),
    h('p', { class: 'small muted' }, `Lessons: ${l.lessons} · Jobs and games: ${l.jobs} · Medals: ${Object.keys(l.medals).length} · Tricks: ${l.tricks}`),
    h('div', { class: 'badges' }, l.badges.map((b) => h('div', { class: 'badge' + (b.earned ? ' earned' : '') },
      badge(), h('b', {}, b.name), h('small', {}, b.earned ? 'Earned' : 'Not yet'),
      h('span', {}, b.how), h('small', {}, `${b.count} of ${b.goal}`)))));
}
