import type { Course } from '../race/course';
import { medal, MEDALS, targets } from '../race/medals';
import { seconds } from '../race/records';
import { h } from './dom';

export function medalMark(c: Course, best?: number) {
  const m = medal(c, best);
  return m && h('span', { class: 'medal ' + m }, m);
}

function next(c: Course, time?: number) {
  const m = medal(c, time), want = MEDALS[m ? MEDALS.indexOf(m) + 1 : 0];
  return want ? `Next: ${want} in ${seconds(targets(c)[want])} or less.` : '';
}

export function medalTimes(c: Course, best?: number) {
  const times = targets(c), won = medal(c, best);
  return h('div', { class: 'medals' }, h('div', { class: 'targets' }, MEDALS.map((m) =>
    h('div', { class: m === won ? 'won' : '' }, h('span', { class: 'medal ' + m }, m), h('span', {}, seconds(times[m]))))),
    h('p', { class: 'small muted' }, won && `${won} medal! `, next(c, best)));
}

export function lapMessage(c: Course, time: number, before: number | undefined, days: number | null) {
  const best = !before || time < before, m = medal(c, time);
  const award = best && m && m !== medal(c, before) ? `${m} medal! ` : '';
  const day = days ? (days === 1 ? ' Course of the day done!' : ` ${days} days in a row!`) : '';
  return `${award}${best ? 'Best lap' : 'Lap'}: ${seconds(time)}.${day} ${next(c, best ? time : before)}`.trim();
}
