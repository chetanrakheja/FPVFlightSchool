import { offline, takeOver } from '../offline/page';
import { h, setText, textOf } from './dom';

const STATES = {
  none: 'Not available here. It needs an https address and a browser that can keep the game.',
  saving: 'Saving the game on this device...',
  ready: 'Ready. You can fly without internet.',
  failed: 'Not saved on this device yet. You can still play with internet. The game tries again the next time you open it.',
};
const installed = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement);

/** For the Settings page: Install, and whether the game is ready to use without internet. */
export function offlineFields(field: (name: string, help: string, control: Node) => HTMLElement) {
  const get = h('div', {}), state = h('div', { class: 'small', role: 'status' });
  const show = () => {
    get.replaceChildren(offline.install ? h('button', { class: 'btn', onclick: () => { const e = offline.install; offline.install = null; void e?.prompt().catch(() => { /* already used */ }); show(); } }, 'Install')
      : h('span', { class: 'small' }, installed() ? 'You are using the installed game.' : 'On an iPhone: tap Share, then Add to Home Screen, and open it once from there with internet. In other browsers, look for Install in the browser menu.'));
    const said = h('span', {}), now = h('button', { class: 'btn', onclick: async () => { if (!(await takeOver())) setText(said, 'Close the other windows of the game first, then try again.'); } }, 'Use it now');
    state.replaceChildren(textOf(STATES[offline.state]), ...(offline.update ? [h('p', {}, 'A new version is ready. It starts the next time you open the game.'), h('div', { class: 'row' }, now, said)] : []));
  };
  offline.changed = show; show();
  return [field('Install', 'Opens like an app, without the browser around it.', get), field('Without internet', '', state)];
}
/** Seen only while the device has no network. */
export const needsNet = () => h('p', { class: 'warnbox needs-net', role: 'status' }, 'You are offline. Flying with friends needs a network: connect to Wi-Fi or mobile data first.');
