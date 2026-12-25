import { JOIN, trick, TRICKS } from '../race/tricks';
import { store } from '../store';
import { h } from './dom';

type Kid = Node | string | false | null | undefined;
export interface TrickHost { shell(...kids: Kid[]): void; back(): void; fly(mode: 'horizon' | 'acro'): void; lesson(id: string): void; title(id: string): string }

/** All tricks with how to do them, how often they were done, and what to try next. */
export function tricksPage(host: TrickHost | Pick<TrickHost, 'shell' | 'back'>) {
  const { count, best, of } = store.tricks, mode = store.free.mode === 'acro' ? 'acro' : 'horizon', next = TRICKS.find((t) => !count[t.id]), done = TRICKS.filter((t) => count[t.id]).length;
  host.shell(h('p', { class: 'muted' }, 'Free flight'), h('h2', {}, 'Tricks'),
    h('p', {}, 'Do a trick anywhere in free flight, and its name appears. The drone must be level again and still flying.'),
    h('p', {}, h('strong', {}, done ? `${done} of ${TRICKS.length} tricks done. ` : 'No tricks yet. '), best ? `Best score: ${best} (${of.map((id) => trick(id)?.name).filter(Boolean).join(' + ')}).` : ''),
    h('div', { class: 'row' }, 'fly' in host && h('button', { class: 'btn go', onclick: () => host.fly(mode) }, `Fly in ${mode === 'acro' ? 'Acro' : 'Horizon'} mode`), h('button', { class: 'btn', onclick: () => host.back() }, 'Back')),
    h('p', { class: 'small muted mt' }, 'Self-level mode stops the drone from turning over. Horizon mode levels itself too, but flips when you push the stick all the way. Acro is best once you can fly it.'),
    h('p', { class: 'small muted' }, 'Yaw turns the nose, roll tips sideways, pitch tips forward or back. Keyboard: yaw A and D, roll Left and Right arrow, pitch Up and Down arrow, throttle W and S. Hold Shift for the full stick.'),
    h('h3', {}, 'How points work'),
    h('ul', { class: 'watch' }, h('li', {}, `Start another trick within ${JOIN} seconds and they join together.`), h('li', {}, 'Joined tricks: add up the points, then multiply by the number of different tricks. Roll (100) and back flip (100) make 200 x 2 = 400.'), h('li', {}, `The score is safe after ${JOIN} seconds without a new trick. Crash before that and you lose it.`)),
    h('h3', {}, 'All tricks'),
    h('div', { class: 'tricks' }, TRICKS.map((t) => { const n = Object.hasOwn(count, t.id) ? count[t.id] : 0; return h('div', { class: `trick ${n ? 'done' : ''} ${t === next ? 'try' : ''}` },
      h('b', {}, t.name, t === next && h('em', {}, 'Try this next')), h('span', { class: 'pts' }, `${t.points} points`), h('span', { class: 'how' }, t.how, t.lesson && ' ', t.lesson && 'lesson' in host && h('button', { class: 'link', onclick: () => host.lesson(t.lesson!) }, `Lesson: ${host.title(t.lesson)}`)), h('span', { class: 'n' }, n ? `Done ${n} ${n === 1 ? 'time' : 'times'}` : 'Not yet')); })));
}
