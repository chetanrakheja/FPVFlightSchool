import { h } from './dom';

/**
 * Noise over the picture when the video signal is weak. The grain is fine and as bright as it is dark, it moves only
 * eight times a second, and its strength changes slowly, so nothing flashes. With reduced motion the grain stands still.
 */
export class Noise {
  readonly root = h('div', { class: 'noise', 'aria-hidden': 'true' });
  private clock = 0; private shown = -1;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');
  constructor() {
    const c = document.createElement('canvas'), n = (c.width = c.height = 256), g = c.getContext('2d')!, d = g.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = 62 + Math.random() * 130; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); this.root.style.backgroundImage = `url(${c.toDataURL()})`;
  }
  /** `amount` is 0 for a clear picture and 1 for none. */
  update(dt: number, amount: number) {
    const a = Math.round(Math.min(0.93, Math.max(0, amount - 0.08) * 1.1) * 50) / 50;
    if (a !== this.shown) { this.shown = a; this.root.style.opacity = String(a); this.root.style.display = a ? '' : 'none'; }
    if (!a || this.still.matches || (this.clock += dt) < 0.125) return;
    this.clock = 0; this.root.style.backgroundPosition = `${(Math.random() * 256) | 0}px ${(Math.random() * 256) | 0}px`;
  }
}
