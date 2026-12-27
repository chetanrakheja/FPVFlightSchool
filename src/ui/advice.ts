import { ACTIVITIES } from '../lessons/activities';
import { LESSONS } from '../lessons/curriculum';
import type { Lesson } from '../lessons/types';
import { advice, dismiss } from '../progress/coach';
import { save, store } from '../store';
import { h } from './dom';

/** One suggestion at most, with its reason. After a mission each one is shown a single time; the Lessons page keeps it until it is done or dismissed. */
export function adviceCard(open: (l: Lesson) => void, flown?: Lesson) {
  const a = advice(store.coach, flown?.id), l = a && [...LESSONS, ...ACTIVITIES].find((x) => x.id === a.lesson);
  if (!a || !l || (flown && store.coach.told === a.skill)) return null;
  if (flown) { store.coach.told = a.skill; save(); }
  const box = h('section', { class: 'advice' }, h('p', {}, h('b', {}, a.why), ` The lesson “${l.title}” trains this.`),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => open(l) }, 'Open it'), h('button', { class: 'link', onclick: () => { dismiss(store.coach, a.skill); save(); box.remove(); } }, 'Not now')));
  return box;
}
