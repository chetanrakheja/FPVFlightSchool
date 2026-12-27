import { lang, langOf, LANGS, setLang, t, type Lang } from '../lang';
import { save, store } from '../store';
import { asIs, h, remade, reword } from './dom';

const TITLE = document.title;
/** Show the page in the language that is loaded. */
function show() { const root = document.documentElement; root.lang = lang(); document.title = t(TITLE); reword(document.body); }

/** Before anything is on the screen. */
export async function startLang() { if (langOf(store.settings.lang) !== 'en' && (await setLang(langOf(store.settings.lang)))) show(); }
/** The page changes where it stands. When the texts cannot be had, everything stays as it is. */
async function choose(l: Lang) { if (!(await setLang(l))) return; store.settings.lang = l; store.settings.langAsked = true; save(); document.querySelector('.offer-lang')?.remove(); show(); }

const button = (l: Lang, attrs: Record<string, unknown> = {}) => h('button', { ...attrs, lang: l, onclick: () => void choose(l) }, asIs(LANGS[l]));
/** At the top of every menu page: the other language, in its own letters. */
export const langButton = () => remade(h('div', { class: 'lang' }), () => (Object.keys(LANGS) as Lang[]).filter((l) => l !== lang()).map((l) => button(l)));
export const langField = (field: (name: string, help: string, control: Node) => Node) =>
  field('Language / भाषा', 'You can change it at any time.', remade(h('div', { class: 'seg' }), () => (Object.keys(LANGS) as Lang[]).map((l) => button(l, { 'aria-pressed': String(l === lang()) }))));

/** Once, on the start page, for a browser that is set to another language we have. */
let offered: Lang | null = null;
export function langOffer() {
  if (!store.settings.langAsked && lang() === 'en') {
    offered = navigator.languages.map((l) => l.slice(0, 2)).find((l): l is Lang => Object.hasOwn(LANGS, l)) ?? null;
    if (offered === 'en') offered = null;
    if (offered) { store.settings.langAsked = true; save(); }
  }
  if (!offered || lang() !== 'en') return null;
  // In both languages: it is for somebody who may read only one of them.
  const l = offered, line = h('p', { class: 'offer-lang small', lang: l }, l === 'hi' ? 'गेम हिन्दी में भी है। ' : '', h('button', { class: 'link', onclick: () => void choose(l) }, LANGS[l]), ' ', h('button', { class: 'link', lang: 'en', onclick: () => { offered = null; line.remove(); } }, 'Stay in English'));
  return line;
}
