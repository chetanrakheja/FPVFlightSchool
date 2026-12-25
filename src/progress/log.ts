import { ACTIVITIES, ACTIVITY_MODULES } from '../lessons/activities';
import { LESSONS, MODULES } from '../lessons/curriculum';
import type { Lesson } from '../lessons/types';
import { builtIns } from '../race/course';
import { LEVELS } from '../race/cup';
import { medal } from '../race/medals';
import { TRICKS } from '../race/tricks';
import type { store } from '../store';

type Progress = Pick<typeof store, 'stars' | 'tricks' | 'laps' | 'courses' | 'streak' | 'cup' | 'medals' | 'deliveries' | 'badges' | 'jobDays'>;
export interface Badge { id: string; name: string; how: string; count: number; goal: number; earned: boolean }
const ranks = ['New pilot', 'Student pilot', 'Solo pilot', 'Skilled pilot', 'Expert pilot', 'Master pilot'];
const delivery = ACTIVITY_MODULES.find((m) => m.id === 'deliver')!.lessons;
export const drops = (lesson: Lesson) => delivery.includes(lesson) ? lesson.steps.filter((s) => s.kind === 'drop').length : 0;

/** Earlier saves tell us which jobs were done at least once, but not how often. */
export function deliveries(s: Pick<Progress, 'stars' | 'deliveries'>) {
  return Math.max(s.deliveries, delivery.reduce((n, l) => n + (s.stars[l.id] ? drops(l) : 0), 0));
}

/** Read only. Earned ids keep their place when a list grows. */
export function pilotLog(s: Progress) {
  const badges: Badge[] = [];
  const add = (id: string, name: string, how: string, count: number, goal = 1) => {
    const earned = count >= goal || s.badges.includes(id);
    badges.push({ id, name, how, earned, count: earned ? goal : count, goal });
  };
  const done = (list: Lesson[]) => list.filter((l) => s.stars[l.id]).length;
  const lessons = done(LESSONS), jobs = done(ACTIVITIES), tricks = TRICKS.filter((t) => s.tricks.count[t.id]).length;
  const medals = { ...s.medals };
  for (const c of [...builtIns(), ...s.courses]) {
    const m = medal(c, s.laps[c.id]); if (m) medals[c.id] = m;
  }
  const wins = Object.values(medals);
  const full = MODULES.map((m) => ({ count: m.lessons.filter((l) => s.stars[l.id] === 3).length, goal: m.lessons.length, title: m.title }))
    .sort((a, b) => b.count / b.goal - a.count / a.goal)[0];
  add('solo', 'Lift off', 'Finish Take off and land on your own.', Number(!!s.stars.takeoff));
  add('module', 'Full marks', `Get three stars in every lesson of one group. Closest: ${full.title}.`, full.count, full.goal);
  add('lessons', 'Flight school', 'Finish every lesson.', lessons, LESSONS.length);
  add('work', 'First job', 'Finish a job or game.', jobs);
  add('delivery', 'Safe hands', 'Deliver 10 loads in Deliveries. You can repeat jobs.', deliveries(s), 10);
  add('jobs', 'All skills', 'Finish every job and game.', jobs, ACTIVITIES.length);
  add('lap', 'Across the line', 'Finish a timed lap.', Number(Object.values(s.laps).some((n) => n > 0) || wins.length > 0));
  add('silver', 'Quick lap', 'Win a silver or gold medal.', wins.filter((m) => m === 'Silver' || m === 'Gold').length);
  add('gold', 'Three golds', 'Win gold on three different courses.', wins.filter((m) => m === 'Gold').length, 3);
  add('streak', 'Three in a row', 'Fly the course of the day three days in a row.', s.streak.best, 3);
  add('trick', 'First trick', 'Do a trick in free flight.', tricks);
  add('five', 'Show time', 'Do five different tricks in free flight.', tricks, 5);
  for (const level of LEVELS) add('cup-' + level, level + ' champion', 'Win the knock-out cup on ' + level + '.', Number(s.cup[level] === 1));
  add('days', 'On duty', 'Finish the job of the day on three different days.', new Set(s.jobDays).size, 3);
  const earned = badges.filter((b) => b.earned).length, thresholds = [0, 1, 4, 8, 12, badges.length];
  const rank = thresholds.filter((n) => n <= earned).length - 1, need = thresholds[rank + 1] - earned;
  const next = ranks[rank + 1] ? `Earn ${need} more ${need === 1 ? 'badge' : 'badges'} to reach ${ranks[rank + 1]}.` : 'You earned every badge!';
  return { rank: ranks[rank], next, earned, badges, medals, lessons, jobs, tricks };
}
