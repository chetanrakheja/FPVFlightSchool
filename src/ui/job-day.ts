import { ACTIVITIES } from '../lessons/activities';
import type { Lesson } from '../lessons/types';
import { jobOfDay } from '../progress/day';
import { dayText } from '../race/daily';
import { store } from '../store';
import { h } from './dom';

/** Like the daily course, a job begun before midnight belongs to the day it began. */
export function jobDay(lesson: Lesson) {
  const day = dayText();
  return jobOfDay(day, ACTIVITIES) === lesson ? day : undefined;
}
export function dailyJob(open: (l: Lesson) => void) {
  const day = dayText(), job = jobOfDay(day, ACTIVITIES); if (!job) return;
  const done = store.jobDays.includes(day), n = store.jobDays.length;
  return h('section', { class: 'job-day' }, h('div', {},
    h('small', {}, 'Job of the day'), h('b', {}, job.title),
    done && h('strong', {}, '✓ Done today'), n > 0 && h('span', {}, `${n} ${n === 1 ? 'day' : 'days'} done`)),
    h('button', { class: 'btn', onclick: () => open(job) }, 'Open'));
}
