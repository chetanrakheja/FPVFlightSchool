import type { Input } from '../input/manager';
import { h } from './dom';

/** Two buttons on a touch screen that tilt the camera while they are held. They only show with a drone that has such a camera. */
export function tiltPad(input: Input) {
  input.touchTilt = 0;
  const button = (way: 1 | -1, text: string) => {
    const b = h('button', { 'aria-label': `Camera ${way > 0 ? 'up' : 'down'}` }, text), off = () => { b.classList.remove('held'); if (input.touchTilt === way) input.touchTilt = 0; };
    b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); b.classList.add('held'); input.touchTilt = way; };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = (e) => e.preventDefault(); return b;
  };
  return h('div', { class: 'tilt-pad', role: 'group', 'aria-label': 'Camera tilt' }, button(1, '▲'), h('span', {}, 'camera'), button(-1, '▼'));
}
