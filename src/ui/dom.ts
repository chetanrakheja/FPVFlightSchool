import { t } from '../lang';

type Child = Node | string | false | null | undefined;
type Attrs = Record<string, unknown>;
/** Attributes that people read or hear. */
const READ = new Set(['title', 'aria-label', 'placeholder', 'alt']);
/** The English line behind what is shown, so that a change of language can change the page as it stands. */
const words = new WeakMap<Node, string>(), marks = new WeakMap<Element, Record<string, string>>(), parts = new WeakMap<Element, () => (Node | string)[]>();
/** A text without an element of its own, for places that take ready-made nodes. */
export const textOf = (s: string) => { const n = document.createTextNode(t(s)); words.set(n, s); return n; };

/** Minimal element builder. `onclick` and friends are attached as properties. Text is always escaped, and shown in the language of the player. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) (el as unknown as Attrs)[k] = v; else if (READ.has(k)) setMark(el, k, String(v)); else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.flat().filter((c): c is Node | string => c !== false && c !== null && c !== undefined).map((c) => (typeof c === 'string' ? textOf(c) : c)));
  return el;
}
/** A text that belongs to somebody, such as the name of a friend. It is never translated. */
export const asIs = (s: string) => document.createTextNode(s);
/** Give an element another text. Nothing happens when it is there already, so this may be called for every picture. */
export function setText(el: Element, s: string) {
  const to = t(s); if (el.textContent !== to) el.textContent = to;
  if (el.firstChild) words.set(el.firstChild, s);
}
export function setMark(el: Element, name: string, s: string) { el.setAttribute(name, t(s)); marks.set(el, { ...marks.get(el), [name]: s }); }
/** An element whose contents are made again after a change of language: for text that `speak` has put together. */
export function remade<E extends Element>(el: E, make: () => (Node | string)[]): E { parts.set(el, make); fill(el, make); return el; }
const fill = (el: Element, make: () => (Node | string)[]) => el.replaceChildren(...make().map((c) => (typeof c === 'string' ? textOf(c) : c)));

/** After a change of language: every text on the page again. Nothing is built anew, so what was typed, chosen or flown stays. */
export function reword(root: Element) {
  const make = parts.get(root); if (make) fill(root, make);
  for (const [k, s] of Object.entries(marks.get(root) ?? {})) root.setAttribute(k, t(s));
  for (const n of root.childNodes) { if (n instanceof Element) reword(n); else { const s = words.get(n); if (s !== undefined) n.nodeValue = t(s); } }
}

/** **bold** only. */
export const rich = (s: string) => t(s).split('**').map((p, i) => (i % 2 ? h('strong', {}, asIs(p)) : asIs(p)));
export const starRow = (n: number) => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, [0, 1, 2].map((i) => h('i', { class: i < n ? 'on' : '' })));
