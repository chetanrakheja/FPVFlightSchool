import { t } from '../lang';
import { h, setText } from './dom';

/** A text to pass on: shown in a box, with Copy and, where the browser can, Share. */
export function passOn(value: string, o: { label: string; copy: string; share?: { title: string; text: string; url?: string } }) {
  const box = h('input', { type: 'text', class: 'name', readonly: true, value, 'aria-label': o.label, onfocus: () => box.select() });
  const copy = h('button', { class: 'btn go', onclick: async () => {
    try { await navigator.clipboard.writeText(value); setText(copy, 'Copied'); } catch { box.focus(); box.select(); box.setSelectionRange(0, value.length); setText(copy, document.execCommand('copy') ? 'Copied' : 'Select the text and copy it'); }
    window.setTimeout(() => { setText(copy, o.copy); }, 4000);
  } }, o.copy);
  const share = o.share && typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches && h('button', { class: 'btn', onclick: () => void navigator.share({ ...o.share, title: t(o.share!.title), text: t(o.share!.text) }).catch(() => { /* closed without sending */ }) }, 'Share');
  return { box, buttons: [copy, share] };
}
