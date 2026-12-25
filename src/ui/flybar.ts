import type { FreeFlight } from '../race/free';
import { bestLap, seconds } from '../race/records';
import { h } from './dom';

/** The line at the top of the screen in free flight and races. */
export class FlyBar {
  private readonly gate = h('b'); private readonly best = h('span'); private readonly how = h('div', { class: 'how' });
  private readonly lap = h('div', { class: 'lap' }, this.gate, this.best);
  readonly root = h('div', { class: 'flybar' }, this.lap, this.how);
  constructor(private readonly fly: FreeFlight) { this.root.style.display = fly.laps ? '' : 'none'; }
  update() {
    const { laps, course } = this.fly; if (!laps || !course) return;
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, n = laps.gates.length, going = laps.start !== null, best = bestLap(course);
    set(this.gate, going && !laps.gate ? 'Finish: gate 1' : `Gate ${laps.gate + 1} of ${n}`); set(this.best, best ? `Best ${seconds(best)}` : '');
    set(this.how, going ? '' : 'Fly through gate 1 to start the clock');
  }
}
