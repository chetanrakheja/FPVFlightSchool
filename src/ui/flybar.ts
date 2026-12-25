import type { FreeFlight } from '../race/free';
import { bestLap, seconds, versus } from '../race/records';
import { JOIN, trick } from '../race/tricks';
import { store } from '../store';
import { badgeNotice } from './log';
import { h } from './dom';

/** The line at the top of the screen in free flight and races. */
export class FlyBar {
  private readonly gate = h('b'); private readonly best = h('span'); private readonly gap = h('b', { class: 'gap' }); private readonly how = h('div', { class: 'how' });
  private readonly lap = h('div', { class: 'lap' }, this.gate, this.best, this.gap);
  private readonly names = h('b'); private readonly score = h('span'); private readonly left = h('i');
  private readonly combo = h('div', { class: 'combo', 'aria-live': 'polite' }, this.names, this.score, h('div', { class: 'left' }, this.left));
  /** The last score, shown for a moment after it is safe or lost. */
  private end = 0; private lasting = '';
  readonly root = h('div', { class: 'flybar' }, this.lap, this.how, this.combo);
  /** `race` is for a race with friends: which lap this is, and whether it is over. */
  constructor(private readonly fly: FreeFlight, private readonly friends?: () => { lap: number; laps: number; done: boolean }) { if (!fly.laps) this.lap.style.display = this.how.style.display = 'none'; }
  badges() {
    const note = badgeNotice(); if (!note) return;
    this.root.append(note); window.setTimeout(() => note.remove(), 4000);
  }
  result(text: string, now: number) { this.lasting = text; this.end = now + 3; }
  update(now: number) { this.race(); this.trick(now); }
  private trick(now: number) {
    const c = this.fly.tricks?.combo, on = !!c?.tricks.length, set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, show = on || now < this.end;
    this.combo.classList.toggle('on', show); if (!show) return;
    // A long row of tricks shows its last three.
    if (on) { const l = c!.tricks.map((id) => trick(id)!.name); this.end = 0; set(this.names, `${l.length > 3 ? '... + ' : ''}${l.slice(-3).join(' + ')}`); set(this.score, `${c!.score} points`); this.left.style.width = `${Math.max(0, c!.left / JOIN) * 100}%`; }
    else { set(this.names, this.lasting); set(this.score, ''); this.left.style.width = '0'; }
  }
  private race() {
    const { laps, course } = this.fly; if (!laps || !course) return;
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, n = laps.gates.length, going = laps.start !== null, best = bestLap(course);
    const f = this.friends?.(); if (f) { set(this.gate, f.done ? 'Finished' : `Lap ${f.lap} of ${f.laps}`); set(this.best, f.done ? '' : `Gate ${laps.gate + 1} of ${n}`); set(this.how, f.done ? 'Fly on, or wait for the others.' : ''); return; }
    set(this.gate, going && !laps.gate ? 'Finish: gate 1' : `Gate ${laps.gate + 1} of ${n}`); set(this.best, best ? `Best ${seconds(best)}` : '');
    const a = store.settings.ghost ? this.fly.ahead : null; set(this.gap, a === null ? '' : versus(a)); this.gap.classList.toggle('late', a !== null && a < 0);
    set(this.how, going ? '' : 'Fly through gate 1 to start the clock');
  }
}
