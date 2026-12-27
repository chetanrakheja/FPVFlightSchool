import type { ModeFlight } from '../modes/types';
import { h } from './dom';

/** The card at the top of the screen while a mode is being flown. */
export class ModeBar {
  private readonly text = h('div', { class: 'do' }); private readonly data = h('div', { class: 'data' }); private readonly bar = h('i'); private readonly line = h('div', { class: 'progress' }, this.bar);
  readonly root: HTMLElement;
  constructor(private readonly f: ModeFlight, title: string, private readonly speak: (t: string) => string) {
    this.root = h('div', { class: 'task mode' }, h('div', { class: 'step' }, h('span', {}, title)), this.text, this.data, this.line);
  }
  update() {
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
    set(this.text, this.speak(this.f.text)); set(this.data, this.f.status);
    this.line.style.display = this.f.progress === null ? 'none' : ''; this.bar.style.width = `${(this.f.progress ?? 0) * 100}%`;
    document.body.classList.toggle('carry', this.f.canRelease);
  }
}
